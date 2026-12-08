// SPDX-License-Identifier: AGPL-3.0-only
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app';
import { createDb, migrateToLatest } from './db';
import { publicBadgeCounts } from './badges';
import { rateOnlineGame } from './ranking';

const TEST_DB = process.env.ROMME_TEST_DATABASE_URL;
const PW = 'ein langer sicherer satz';

describe.skipIf(!TEST_DB)('public badges (nightly)', () => {
  const db = createDb(TEST_DB ?? '');
  let app: FastifyInstance;
  const users: { id: string; token: string }[] = [];
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });

  beforeAll(async () => {
    await sql`drop schema public cascade; create schema public`.execute(db);
    await migrateToLatest(db);
    app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null, disableRateLimit: true });
    await app.ready();
    for (const name of ['Anna', 'Ben']) {
      const res = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { displayName: name, password: PW } });
      const body = res.json() as { accountId: string; session: { token: string } };
      users.push({ id: body.accountId, token: body.session.token });
    }
  });
  afterAll(async () => {
    await app.close();
    await db.destroy();
  });

  it('are private by default, can be switched public and show up in the rankings', async () => {
    const [a, b] = users;
    const me = (await app.inject({ method: 'GET', url: '/api/v1/me', headers: auth(a!.token) })).json();
    expect(me.badgesPublic).toBe(false);

    // Private: others get 404 (like an unknown account), the owner sees their own.
    const hidden = await app.inject({ method: 'GET', url: `/api/v1/users/${a!.id}/badges`, headers: auth(b!.token) });
    expect(hidden.statusCode).toBe(404);
    const own = await app.inject({ method: 'GET', url: `/api/v1/users/${a!.id}/badges`, headers: auth(a!.token) });
    expect(own.statusCode).toBe(200);
    const unknown = await app.inject({ method: 'GET', url: '/api/v1/users/nobody/badges', headers: auth(b!.token) });
    expect(unknown.statusCode).toBe(404);

    const put = (payload: unknown) => app.inject({ method: 'PUT', url: '/api/v1/me/badges', headers: auth(a!.token), payload: payload as object });
    expect((await put({ public: 'yes' })).statusCode).toBe(400);
    expect((await put({ public: true })).statusCode).toBe(204);
    expect((await app.inject({ method: 'GET', url: '/api/v1/me', headers: auth(a!.token) })).json().badgesPublic).toBe(true);
    const open = await app.inject({ method: 'GET', url: `/api/v1/users/${a!.id}/badges`, headers: auth(b!.token) });
    expect(open.statusCode).toBe(200);
    expect(open.json()).toMatchObject({ accountId: a!.id, displayName: 'Anna' });
    expect(Array.isArray(open.json().badges)).toBe(true);

    // Rankings: private accounts never carry a badge count.
    for (let i = 0; i < 12; i++) {
      await rateOnlineGame(db, {
        gameId: `b${i}`,
        finishedAt: new Date(Date.UTC(2026, 9, 1 + i)),
        options: {},
        players: [
          { userId: a!.id, place: 1 },
          { userId: b!.id, place: 2 },
        ],
      });
    }
    const ranking = (
      await app.inject({ method: 'GET', url: '/api/v1/rankings?list=standard&season=all', headers: auth(b!.token) })
    ).json();
    expect(ranking.entries.length).toBe(2);
    const ben = ranking.entries.find((e: { accountId: string }) => e.accountId === b!.id);
    expect(ben?.badges).toBeUndefined();
    const counts = await publicBadgeCounts(db, [a!.id, b!.id]);
    expect(counts.has(a!.id)).toBe(true);
    expect(counts.has(b!.id)).toBe(false);

    const exp = (await app.inject({ method: 'GET', url: '/api/v1/me/export', headers: auth(a!.token) })).json();
    expect(exp.account.badgesPublic).toBe(true);
  });
});
