// SPDX-License-Identifier: AGPL-3.0-only
import { rankingListOf, ratingValue, seasonOf } from '@romme/core';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app';
import { createDb, migrateToLatest } from './db';
import { closeSeasons, rateOnlineGame, seasonBadgeCounts } from './ranking';

describe('ranking basics (3.2)', () => {
  it('seasons are calendar quarters in Europe/Berlin', () => {
    expect(seasonOf(new Date('2026-03-31T21:59:00Z'))).toBe('2026-Q1'); // 23:59 CEST
    expect(seasonOf(new Date('2026-03-31T22:00:00Z'))).toBe('2026-Q2'); // 00:00 CEST
    expect(seasonOf(new Date('2026-12-31T22:59:00Z'))).toBe('2026-Q4'); // 23:59 CET
    expect(seasonOf(new Date('2026-12-31T23:00:00Z'))).toBe('2027-Q1'); // 00:00 CET
  });
  it('lists: standard, robber rummy (whatever else), house rules', () => {
    expect(rankingListOf({})).toBe('standard');
    expect(rankingListOf({ robberRummy: true, instantHandBonus: true })).toBe('robber');
    expect(rankingListOf({ round8DoublePoints: true })).toBe('house');
    expect(rankingListOf({ turnTimerSeconds: 90 } as never)).toBe('standard');
  });
  it('a new player starts at 0', () => {
    expect(ratingValue(25, 25 / 3)).toBe(0);
  });
});

const TEST_DB = process.env.ROMME_TEST_DATABASE_URL;
const PW = 'ein langer sicherer satz';

describe.skipIf(!TEST_DB)('ranking on the server (3.2)', () => {
  const db = createDb(TEST_DB ?? '');
  let app: FastifyInstance;
  const users: { id: string; token: string }[] = [];

  beforeAll(async () => {
    await sql`drop schema public cascade; create schema public`.execute(db);
    await migrateToLatest(db);
    app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null, disableRateLimit: true });
    await app.ready();
    for (const name of ['Anna', 'Ben', 'Cem', 'Dora']) {
      const res = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { displayName: name, password: PW } });
      const body = res.json() as { accountId: string; session: { token: string } };
      users.push({ id: body.accountId, token: body.session.token });
    }
  });
  afterAll(async () => {
    await app.close();
    await db.destroy();
  });

  let n = 0;
  const game = (at: string, order: string[], options = {}) =>
    rateOnlineGame(db, {
      gameId: `g${++n}`,
      finishedAt: new Date(at),
      options,
      players: order.map((userId, i) => ({ userId, place: i + 1 })),
    });
  const get = (token: string, query: string) =>
    app.inject({ method: 'GET', url: `/api/v1/rankings?${query}`, headers: { authorization: `Bearer ${token}` } });

  it('rates by placing, once per game; at most 5 per day with the same line-up', async () => {
    const [a, b] = users;
    expect(await game('2026-10-05T10:00:00Z', [a!.id, b!.id])).toBe('rated');
    const rows = await db.selectFrom('ratings').selectAll().where('season', '=', 'all').execute();
    const ra = rows.find((r) => r.user_id === a!.id)!;
    const rb = rows.find((r) => r.user_id === b!.id)!;
    expect(ra.mu).toBeGreaterThan(25);
    expect(rb.mu).toBeLessThan(25);
    expect(await db.selectFrom('ratings').select('season').where('season', '!=', 'all').execute()).toHaveLength(2);
    expect(
      await rateOnlineGame(db, { gameId: 'g1', finishedAt: new Date('2026-10-05T10:00:00Z'), options: {}, players: [{ userId: a!.id, place: 1 }, { userId: b!.id, place: 2 }] }),
    ).toBe('already');
    for (let i = 0; i < 4; i++) expect(await game('2026-10-05T11:00:00Z', [b!.id, a!.id])).toBe('rated');
    expect(await game('2026-10-05T12:00:00Z', [a!.id, b!.id])).toBe('over_limit');
    // Another line-up the same day still counts; the next day too.
    expect(await game('2026-10-05T12:00:00Z', [a!.id, b!.id, users[2]!.id])).toBe('rated');
    expect(await game('2026-10-05T22:30:00Z', [a!.id, b!.id])).toBe('rated'); // 00:30 in Berlin = next day
  });

  it('lists only non-provisional players; opt-out hides; own value with "provisional"', async () => {
    const [a, b, c, d] = users;
    // Cem and Dora: 10 games each in the house list.
    for (let i = 0; i < 10; i++) {
      await game(`2026-10-${String(10 + i).padStart(2, '0')}T10:00:00Z`, [c!.id, d!.id], { round8DoublePoints: true });
    }
    const res = (await get(a!.token, 'list=house&season=all')).json();
    expect(res.entries.map((e: { displayName: string }) => e.displayName)).toEqual(['Cem', 'Dora']);
    expect(res.entries[0].place).toBe(1);
    expect(res.me).toBeNull();
    expect(res.rankedAfter).toBe(10);
    // Season: 3 games are enough.
    const season = (await get(a!.token, 'list=standard&season=2026-Q4')).json();
    expect(season.entries.map((e: { displayName: string }) => e.displayName).sort()).toEqual(['Anna', 'Ben']);
    expect(season.seasons).toContain('2026-Q4');
    const allTime = (await get(b!.token, 'list=standard&season=all')).json();
    expect(allTime.entries).toHaveLength(0);
    expect(allTime.me).toMatchObject({ games: 7, provisional: true, place: null, optedOut: false });

    const put = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/ranking',
      headers: { authorization: `Bearer ${d!.token}` },
      payload: { optOut: true },
    });
    expect(put.statusCode).toBe(204);
    const hidden = (await get(d!.token, 'list=house&season=all')).json();
    expect(hidden.entries.map((e: { displayName: string }) => e.displayName)).toEqual(['Cem']);
    expect(hidden.me).toMatchObject({ optedOut: true, place: null, games: 10 });
    const me = (await app.inject({ method: 'GET', url: '/api/v1/me', headers: { authorization: `Bearer ${d!.token}` } })).json();
    expect(me.rankingOptOut).toBe(true);
    const exp = (await app.inject({ method: 'GET', url: '/api/v1/me/export', headers: { authorization: `Bearer ${d!.token}` } })).json();
    expect(exp.ranking.optOut).toBe(true);
    expect(exp.ranking.ratings.length).toBeGreaterThan(0);
    expect(exp.ranking.ratedGames).toHaveLength(10);
  });

  it('closes past seasons once: places 1–3 become season badges', async () => {
    const [a, b, c] = users;
    expect(await closeSeasons(db, new Date('2026-12-15T12:00:00Z'))).toBe(0); // Q4 still running
    expect(await closeSeasons(db, new Date('2027-01-02T12:00:00Z'))).toBeGreaterThan(0);
    expect(await closeSeasons(db, new Date('2027-01-03T12:00:00Z'))).toBe(0);
    const standard = await db.selectFrom('season_places').selectAll().where('list', '=', 'standard').orderBy('place').execute();
    expect(standard.map((p) => p.place)).toEqual([1, 2]);
    // Cem played 1 standard game (provisional in the season) → no place.
    expect(standard.map((p) => p.user_id)).not.toContain(c!.id);
    const badges = await seasonBadgeCounts(db, standard[0]!.user_id);
    expect(badges).toEqual({ winner: 1, podium: 1 });
    // Dora opted out → only Cem placed in the house list.
    const house = await db.selectFrom('season_places').selectAll().where('list', '=', 'house').execute();
    expect(house.map((p) => p.user_id)).toEqual([c!.id]);
    const stats = (
      await app.inject({ method: 'GET', url: '/api/v1/me/stats', headers: { authorization: `Bearer ${users[2]!.token}` } })
    ).json();
    const winner = stats.badges.find((x: { id: string }) => x.id === 'seasonWinner');
    expect(winner).toMatchObject({ value: 1, reached: 1 });
    expect(winner.later).toBeUndefined();
    void a;
    void b;
  });

  it('deleting an account removes it from the line-ups of rated games', async () => {
    const d = users[3]!;
    const del = await app.inject({ method: 'DELETE', url: '/api/v1/me', headers: { authorization: `Bearer ${d.token}` }, payload: { password: PW } });
    expect(del.statusCode).toBe(204);
    const left = await db.selectFrom('rated_games').select('lineup').execute();
    expect(left.some((g) => g.lineup.split(',').includes(d.id))).toBe(false);
    expect(await db.selectFrom('ratings').selectAll().where('user_id', '=', d.id).execute()).toHaveLength(0);
  });
});
