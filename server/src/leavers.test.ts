// SPDX-License-Identifier: AGPL-3.0-only
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { createDb, migrateToLatest } from './db';
import { markedLeavers } from './leavers';

const TEST_DB = process.env.ROMME_TEST_DATABASE_URL;
const PW = 'ein langer sicherer satz';

describe.skipIf(!TEST_DB)('3.7.1: leave mark (more than 6 left online games in 3 months)', () => {
  const db = createDb(TEST_DB ?? '');
  let app: FastifyInstance;

  beforeAll(async () => {
    await sql`drop schema public cascade; create schema public`.execute(db);
    await migrateToLatest(db);
    app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null, disableRateLimit: true });
  });
  afterAll(async () => {
    await app.close();
    await db.destroy();
  });

  const register = async (displayName: string) => {
    const r = (await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { displayName, password: PW } })).json() as {
      accountId: string;
      session: { token: string };
    };
    return { id: r.accountId, headers: { authorization: `Bearer ${r.session.token}` } };
  };
  const leave = (userId: string, n: number, online: boolean, daysAgo = 1) =>
    db
      .insertInto('leave_events')
      .values(Array.from({ length: n }, (_, i) => ({ user_id: userId, game_id: `${online ? 'on' : 'loc'}-${daysAgo}-${i}`, left_at: new Date(Date.now() - daysAgo * 86_400_000), online })))
      .execute();

  it('counts online games of the last 3 months only', async () => {
    const wolf = await register('Wolf');
    const xenia = await register('Xenia');
    // Wolf: 6 online (not yet marked), many local ones and old ones do not count.
    await leave(wolf.id, 6, true);
    await leave(wolf.id, 10, false);
    await leave(wolf.id, 5, true, 120);
    let me = (await app.inject({ method: 'GET', url: '/api/v1/me', headers: wolf.headers })).json() as { leftGames: number; leaverMark: boolean };
    expect(me).toMatchObject({ leftGames: 6, leaverMark: false });
    expect(await markedLeavers(db, [wolf.id, xenia.id])).toEqual(new Set());

    // The 7th online game sets the mark.
    await leave(wolf.id, 1, true, 2);
    me = (await app.inject({ method: 'GET', url: '/api/v1/me', headers: wolf.headers })).json() as { leftGames: number; leaverMark: boolean };
    expect(me).toMatchObject({ leftGames: 7, leaverMark: true });
    expect(await markedLeavers(db, [wolf.id, xenia.id, 'x@other.example'])).toEqual(new Set([wolf.id]));
  });

  it('marks earlier online games when migrating (stored by the server, not uploaded)', async () => {
    const yara = await register('Yara');
    const summary = JSON.stringify({});
    await db.insertInto('games').values({ user_id: yara.id, client_game_id: 'srv-1', finished_at: new Date(), rule_set: 'x', summary, uploaded_by: null }).execute();
    await db.insertInto('games').values({ user_id: yara.id, client_game_id: 'up-1', finished_at: new Date(), rule_set: 'x', summary, uploaded_by: yara.id }).execute();
    await db.insertInto('leave_events').values([
      { user_id: yara.id, game_id: 'srv-1', left_at: new Date() },
      { user_id: yara.id, game_id: 'up-1', left_at: new Date() },
    ]).execute();
    await sql`update leave_events l set online = true where exists (
      select 1 from games g where g.user_id = l.user_id and g.client_game_id = l.game_id and g.uploaded_by is null)`.execute(db);
    const rows = await db.selectFrom('leave_events').select(['game_id', 'online']).where('user_id', '=', yara.id).orderBy('game_id').execute();
    expect(rows).toEqual([
      { game_id: 'srv-1', online: true },
      { game_id: 'up-1', online: false },
    ]);
  });
});
