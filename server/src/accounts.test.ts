// SPDX-License-Identifier: AGPL-3.0-only
import { ACCOUNT_ID_PATTERN, ExportResponse, RECOVERY_CODE_PATTERN, RegisterResponse } from '@romme/api';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runAdmin } from './admin';
import { buildApp } from './app';
import { createDb, migrateToLatest } from './db';
import {
  generateAccountId,
  generateRecoveryCode,
  hashSecret,
  needsRehash,
  verifySecret,
} from './secrets';
import { generateTemporaryPassword } from './temporary-password';

const TEST_DB = process.env.ROMME_TEST_DATABASE_URL;
const PW = 'korrekt-pferd-batterie';
const PW2 = 'ein-ganz-neues-passwort';

describe('secrets', () => {
  it('generates memorable account IDs', () => {
    for (let i = 0; i < 200; i++) expect(generateAccountId()).toMatch(ACCOUNT_ID_PATTERN);
  });

  it('generates recovery codes without ambiguous characters', () => {
    for (let i = 0; i < 200; i++) expect(generateRecoveryCode()).toMatch(RECOVERY_CODE_PATTERN);
  });

  it('hashes with Argon2id (OWASP parameters) and verifies', async () => {
    const h = await hashSecret('geheim');
    expect(h).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(await verifySecret(h, 'geheim')).toBe(true);
    expect(await verifySecret(h, 'Geheim')).toBe(false);
    expect(await verifySecret('kaputt', 'geheim')).toBe(false);
    expect(needsRehash(h)).toBe(false);
    expect(needsRehash(h.replace('m=19456', 'm=4096'))).toBe(true);
    // Unicode normalisation: composed and decomposed "ü" are the same password.
    const u = await hashSecret('Grüße');
    expect(await verifySecret(u, 'Grüße')).toBe(true);
  });

  it('makes temporary passwords that satisfy the password rule', () => {
    expect(generateTemporaryPassword().replace(/-/g, '').length).toBeGreaterThanOrEqual(15);
  });
});

describe('registration modes (no database needed)', () => {
  const db = createDb('postgres://nobody:none@127.0.0.1:1/none');
  afterAll(() => db.destroy());

  it('rejects registration when closed or invite-only', async () => {
    for (const [mode, error] of [['closed', 'registration_closed'], ['invite', 'registration_invite_only']] as const) {
      const app = buildApp({ config: { registration: mode, logLevel: 'silent' }, db, tls: null });
      const res = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { displayName: 'Anna', password: PW } });
      expect(res.statusCode).toBe(403);
      expect(res.json()).toEqual({ error });
      await app.close();
    }
  });

  it('validates the request body', async () => {
    const app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null });
    const res = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { displayName: 'Jo', password: 'kurz' } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('validation_failed');
    expect(res.json().issues.length).toBe(2);
    await app.close();
  });

  it('requires a session for /me', async () => {
    const app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null });
    expect((await app.inject('/api/v1/me')).statusCode).toBe(401);
    await app.close();
  });
});

describe.skipIf(!TEST_DB)('accounts with database', () => {
  const db = createDb(TEST_DB ?? '');
  let app: FastifyInstance;

  const post = (url: string, payload: unknown, token?: string) =>
    app.inject({
      method: 'POST',
      url: `/api/v1${url}`,
      payload: payload as object,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  const get = (url: string, token?: string) =>
    app.inject({ method: 'GET', url: `/api/v1${url}`, headers: token ? { authorization: `Bearer ${token}` } : {} });
  const register = async (displayName = 'Anna', password = PW) => {
    const res = await post('/auth/register', { displayName, password });
    expect(res.statusCode).toBe(201);
    return RegisterResponse.parse(res.json());
  };

  beforeAll(async () => {
    await sql`drop schema public cascade; create schema public`.execute(db);
    await migrateToLatest(db);
  });
  beforeEach(async () => {
    await db.deleteFrom('users').execute();
    app?.close();
    app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null, disableRateLimit: true });
  });
  afterAll(async () => {
    await app?.close();
    await db.destroy();
  });

  it('registers with a random ID and a recovery code; stores only hashes', async () => {
    const r = await register('  Anna  ');
    expect(r.accountId).toMatch(ACCOUNT_ID_PATTERN);
    expect(r.recoveryCode).toMatch(RECOVERY_CODE_PATTERN);
    expect(r.displayName).toBe('Anna');
    const row = await db.selectFrom('users').selectAll().where('id', '=', r.accountId).executeTakeFirstOrThrow();
    expect(row.password_hash).not.toContain(PW);
    expect(row.recovery_hash).not.toContain(r.recoveryCode);
    const sess = await db.selectFrom('sessions').selectAll().execute();
    expect(sess).toHaveLength(1);
    expect(sess[0]!.token_hash).not.toBe(r.session.token);
  });

  it('allows the same display name twice, with different IDs', async () => {
    const a = await register('Anna');
    const b = await register('Anna');
    expect(a.accountId).not.toBe(b.accountId);
  });

  it('signs in with ID (case-insensitive) and password', async () => {
    const r = await register();
    const ok = await post('/auth/login', { accountId: r.accountId.toUpperCase(), password: PW });
    expect(ok.statusCode).toBe(200);
    const me = await get('/me', ok.json().session.token);
    expect(me.json()).toMatchObject({ accountId: r.accountId, displayName: 'Anna' });
  });

  it('answers the same for a wrong password and an unknown ID', async () => {
    const r = await register();
    const wrong = await post('/auth/login', { accountId: r.accountId, password: 'falsch-falsch-falsch' });
    const unknown = await post('/auth/login', { accountId: 'zzzz-zzzz-00', password: PW });
    expect(wrong.statusCode).toBe(401);
    expect(unknown.statusCode).toBe(401);
    expect(wrong.json()).toEqual(unknown.json());
  });

  it('logs out one session or all sessions', async () => {
    const r = await register();
    const second = (await post('/auth/login', { accountId: r.accountId, password: PW })).json().session.token;
    expect((await post('/auth/logout', {}, r.session.token)).statusCode).toBe(204);
    expect((await get('/me', r.session.token)).statusCode).toBe(401);
    expect((await get('/me', second)).statusCode).toBe(200);
    const third = (await post('/auth/login', { accountId: r.accountId, password: PW })).json().session.token;
    expect((await post('/auth/logout-all', {}, third)).statusCode).toBe(204);
    expect((await get('/me', second)).statusCode).toBe(401);
    expect((await get('/me', third)).statusCode).toBe(401);
  });

  it('rejects expired sessions', async () => {
    const r = await register();
    await db.updateTable('sessions').set({ expires_at: new Date(Date.now() - 1000) }).execute();
    expect((await get('/me', r.session.token)).statusCode).toBe(401);
    expect(await db.selectFrom('sessions').selectAll().execute()).toHaveLength(0);
  });

  it('changes the display name (3–16 characters)', async () => {
    const r = await register();
    const ok = await app.inject({
      method: 'PATCH', url: '/api/v1/me', payload: { displayName: 'Anna-Lena' },
      headers: { authorization: `Bearer ${r.session.token}` },
    });
    expect(ok.json().displayName).toBe('Anna-Lena');
    const bad = await app.inject({
      method: 'PATCH', url: '/api/v1/me', payload: { displayName: 'A' },
      headers: { authorization: `Bearer ${r.session.token}` },
    });
    expect(bad.statusCode).toBe(400);
  });

  it('recovers with the recovery code, which is then replaced; other sessions end', async () => {
    const r = await register();
    const rec = await post('/auth/recover', {
      accountId: r.accountId,
      recoveryCode: r.recoveryCode.toLowerCase().replace(/-/g, ' '),
      newPassword: PW2,
    });
    expect(rec.statusCode).toBe(200);
    const next = rec.json();
    expect(next.recoveryCode).toMatch(RECOVERY_CODE_PATTERN);
    expect(next.recoveryCode).not.toBe(r.recoveryCode);
    expect((await get('/me', r.session.token)).statusCode).toBe(401);
    expect((await get('/me', next.session.token)).statusCode).toBe(200);
    expect((await post('/auth/login', { accountId: r.accountId, password: PW })).statusCode).toBe(401);
    expect((await post('/auth/login', { accountId: r.accountId, password: PW2 })).statusCode).toBe(200);
    // The old code no longer works.
    const again = await post('/auth/recover', { accountId: r.accountId, recoveryCode: r.recoveryCode, newPassword: PW });
    expect(again.statusCode).toBe(401);
  });

  it('changes the password and signs out other devices', async () => {
    const r = await register();
    const other = (await post('/auth/login', { accountId: r.accountId, password: PW })).json().session.token;
    expect((await post('/me/password', { currentPassword: 'falsch-falsch-falsch', newPassword: PW2 }, r.session.token)).statusCode).toBe(401);
    expect((await post('/me/password', { currentPassword: PW, newPassword: PW2 }, r.session.token)).statusCode).toBe(204);
    expect((await get('/me', r.session.token)).statusCode).toBe(200);
    expect((await get('/me', other)).statusCode).toBe(401);
  });

  it('romme-admin resets a password and signs out everywhere', async () => {
    const r = await register();
    const res = await runAdmin(db, ['reset-password', r.accountId.toUpperCase()]);
    expect(res.exitCode).toBe(0);
    const temp = res.output.split('\n').find((l) => l.startsWith('  '))!.trim();
    expect((await get('/me', r.session.token)).statusCode).toBe(401);
    expect((await post('/auth/login', { accountId: r.accountId, password: temp })).statusCode).toBe(200);
    expect((await runAdmin(db, ['reset-password', 'zzzz-zzzz-00'])).exitCode).toBe(1);
    expect((await runAdmin(db, ['reset-password', 'kaputt'])).exitCode).toBe(2);
    expect((await runAdmin(db, ['unbekannt'])).exitCode).toBe(2);
  });

  it('marks the owner only via romme-admin and reserves the owner name', async () => {
    const owner = await register('Jonas');
    const other = await register('Anna');
    const patch = (displayName: string, token: string) =>
      app.inject({
        method: 'PATCH',
        url: '/api/v1/me',
        payload: { displayName },
        headers: { authorization: `Bearer ${token}` },
      });
    expect((await get('/me', owner.session.token)).json().role).toBe('user');
    expect((await get('/info')).json().owner).toBeNull();
    // The API cannot set the role.
    const sneaky = await app.inject({
      method: 'PATCH',
      url: '/api/v1/me',
      payload: { displayName: 'Anna', role: 'owner' },
      headers: { authorization: `Bearer ${other.session.token}` },
    });
    expect(sneaky.statusCode).toBe(200);
    expect(sneaky.json().role).toBe('user');

    const set = await runAdmin(db, ['set-owner', owner.accountId]);
    expect(set.exitCode).toBe(0);
    expect((await get('/me', owner.session.token)).json().role).toBe('owner');
    expect((await get('/info')).json().owner).toEqual({ displayName: 'Jonas' });

    // Name and look-alikes are reserved for the owner.
    for (const name of ['Jonas', 'jonas', 'J0nas', 'JONAS!', 'Јonas', 'Jönas']) {
      const res = await post('/auth/register', { displayName: name, password: PW });
      expect(res.statusCode, name).toBe(409);
      expect(res.json().error).toBe('name_reserved');
      expect((await patch(name, other.session.token)).statusCode, name).toBe(409);
    }
    // Names that imitate the badge are refused for everyone.
    for (const name of ['Betreiber', 'Anna ✓', 'B3treiber', 'Owner']) {
      expect((await post('/auth/register', { displayName: name, password: PW })).statusCode, name).toBe(409);
    }
    // The owner may keep and change its own name; the new name is then reserved.
    expect((await patch('Jonas', owner.session.token)).statusCode).toBe(200);
    expect((await patch('Jonny', owner.session.token)).statusCode).toBe(200);
    expect((await patch('Jonas', other.session.token)).statusCode).toBe(200);
    expect((await patch('Jonny', other.session.token)).statusCode).toBe(409);

    // Only one owner; replacing needs --replace.
    expect((await runAdmin(db, ['set-owner', other.accountId])).exitCode).toBe(1);
    expect((await runAdmin(db, ['set-owner', other.accountId, '--replace'])).exitCode).toBe(0);
    expect((await get('/me', owner.session.token)).json().role).toBe('user');
    expect((await runAdmin(db, ['show-owner'])).output).toContain(other.accountId);
    await expect(db.updateTable('users').set({ role: 'owner' }).where('id', '=', owner.accountId).execute()).rejects.toThrow();
    expect((await runAdmin(db, ['remove-owner'])).exitCode).toBe(0);
    expect((await get('/info')).json().owner).toBeNull();
    expect((await runAdmin(db, ['set-owner', 'zzzz-zzzz-00'])).exitCode).toBe(1);
  });

  it('stores game summaries once per account and computes statistics and badges', async () => {
    const r = await register('Anna');
    const other = await register('Ben');
    const summary = (gameId: string, place: number, finishedAt = '2026-11-01T10:00:00Z') => ({
      formatVersion: 1,
      gameId,
      startedAt: '2026-11-01T09:00:00Z',
      finishedAt,
      ruleSet: 'standard',
      players: [
        { accountId: r.accountId, guest: null, place, total: place === 1 ? 0 : 40, left: false },
        { accountId: null, guest: 1, place: place === 1 ? 2 : 1, total: 20, left: false },
      ],
      rounds: [
        {
          contract: 'run3',
          isHand: false,
          winner: place === 1 ? 0 : 1,
          instantHand: false,
          players: [
            { points: place === 1 ? 0 : 40, cardsLeft: [], turns: 4, drawPile: 3, drawDiscard: 1, jokersLaid: 1, jokersSwapped: 0, jokersDiscarded: 0, melds: [{ kind: 'run', length: 3 }] },
            { points: 20, cardsLeft: [12], turns: 4, drawPile: 4, drawDiscard: 0, jokersLaid: 0, jokersSwapped: 0, jokersDiscarded: 0, melds: [] },
          ],
        },
      ],
      falseChallenges: [0, 0],
    });
    const up = (body: unknown, token = r.session.token) => post('/games', body, token);
    const first = await up(summary('g1', 1));
    expect(first.statusCode).toBe(201);
    expect(first.json().newBadges.map((b: { id: string }) => b.id)).toEqual(['firstGame', 'firstWin', 'cleanGame']);
    const again = await up(summary('g1', 1));
    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual({ stored: false, newBadges: [] });
    expect((await up(summary('g2', 2, '2026-11-02T10:00:00Z'))).statusCode).toBe(201);
    expect((await up(summary('g3', 1), other.session.token)).statusCode).toBe(403); // not in that game
    expect((await up({ ...summary('g4', 1), players: [] })).statusCode).toBe(400);
    expect((await post('/games', summary('g5', 1))).statusCode).toBe(401); // not signed in

    const stats = await get('/me/stats?period=all&ruleSet=all', r.session.token);
    expect(stats.statusCode).toBe(200);
    const s = stats.json();
    expect(s.stats).toMatchObject({ games: 2, wins: 1, runsLaid: 2, jokersLaid: 2 });
    expect(s.ruleSets).toEqual(['standard']);
    expect(s.badges.find((b: { id: string }) => b.id === 'firstWin').reached).toBe(1);

    // 3.8.0: a game against a computer opponent is marked and can be filtered.
    const vsBot = summary('g6', 1, '2026-11-03T10:00:00Z');
    vsBot.players[1] = { accountId: null, guest: null, place: 2, total: 20, left: false, bot: 'hard' } as unknown as (typeof vsBot.players)[number];
    expect((await up(vsBot)).statusCode).toBe(201);
    expect((await up({ ...summary('g7', 1), players: [vsBot.players[0], { ...vsBot.players[1], bot: 'genius' }] })).statusCode).toBe(400);
    const games = async (o: string) => (await get(`/me/stats?opponents=${o}`, r.session.token)).json().stats.games;
    expect([await games('all'), await games('bots'), await games('humans')]).toEqual([3, 1, 2]);

    const exp = ExportResponse.parse((await get('/me/export', r.session.token)).json());
    expect(exp.games).toHaveLength(3);
    // Deleting the account removes its games too.
    expect((await app.inject({ method: 'DELETE', url: '/api/v1/me', payload: { password: PW }, headers: { authorization: `Bearer ${r.session.token}` } })).statusCode).toBe(204);
    expect(await db.selectFrom('games').selectAll().execute()).toHaveLength(0);
  });

  it('lets a player with an account join a game; it then counts for them too', async () => {
    const host = await register('Anna');
    const guest = await register('Ben');
    const stranger = await register('Cem');
    const create = await post('/joins', {}, host.session.token);
    expect(create.statusCode).toBe(201);
    const { code } = create.json();
    expect(code).toMatch(/^[2-9A-HJ-NP-Z]{6}$/);
    expect((await get(`/joins/${code}`, host.session.token)).json()).toEqual({ status: 'waiting' });
    expect((await get(`/joins/${code}`, guest.session.token)).statusCode).toBe(404); // only the host may ask
    expect((await post(`/joins/${code}/accept`, {}, host.session.token)).json().error).toBe('join_own_game');
    const typed = `${code.slice(0, 3).toLowerCase()}-${code.slice(3)}`;
    const accept = await post(`/joins/${typed}/accept`, {}, guest.session.token);
    expect(accept.statusCode).toBe(200);
    expect(accept.json()).toEqual({ hostName: 'Anna' });
    expect((await post(`/joins/${code}/accept`, {}, stranger.session.token)).json().error).toBe('join_invalid'); // once only
    expect((await get(`/joins/${code}`, host.session.token)).json()).toEqual({ status: 'joined', accountId: guest.accountId, displayName: 'Ben' });

    const now = new Date();
    const summary = {
      formatVersion: 1,
      gameId: 'joined-1',
      startedAt: new Date(now.getTime() - 60_000).toISOString(),
      finishedAt: new Date(now.getTime() + 60_000).toISOString(),
      ruleSet: 'standard',
      players: [
        { accountId: host.accountId, guest: null, place: 1, total: 0, left: false },
        { accountId: guest.accountId, guest: null, place: 2, total: 30, left: false },
        { accountId: stranger.accountId, guest: null, place: 3, total: 530, left: true }, // never joined
      ],
      rounds: [],
      falseChallenges: [0, 0, 0],
    };
    expect((await post('/games', summary, host.session.token)).statusCode).toBe(201);
    const benStats = (await get('/me/stats', guest.session.token)).json();
    expect(benStats.stats.games).toBe(1);
    expect(benStats.stats.opponents).toEqual([{ accountId: host.accountId, games: 1, ahead: 0, behind: 1 }]);
    expect(benStats.names).toEqual({ [host.accountId]: 'Anna' });
    // The stranger did not join: no game, no leave event for them; stored as a guest.
    expect((await get('/me/stats', stranger.session.token)).json().stats.games).toBe(0);
    expect(await db.selectFrom('leave_events').selectAll().execute()).toHaveLength(0);
    const annaStats = (await get('/me/stats', host.session.token)).json();
    expect(annaStats.stats.opponents.map((o: { accountId: string }) => o.accountId)).toEqual([guest.accountId]);

    // "Not my game"
    const games = (await get('/me/games', guest.session.token)).json();
    expect(games).toEqual([{ gameId: 'joined-1', finishedAt: summary.finishedAt, uploadedBy: 'Anna' }]);
    expect((await app.inject({ method: 'DELETE', url: '/api/v1/me/games/joined-1', headers: { authorization: `Bearer ${guest.session.token}` } })).statusCode).toBe(204);
    expect((await get('/me/stats', guest.session.token)).json().stats.games).toBe(0);
    expect((await get('/me/stats', host.session.token)).json().stats.games).toBe(1);
  });

  it('expired codes cannot be used; leaving counts for the account that left', async () => {
    const host = await register('Anna');
    const guest = await register('Ben');
    const { code } = (await post('/joins', {}, host.session.token)).json();
    await db.updateTable('join_codes').set({ expires_at: new Date(Date.now() - 1000) }).where('code', '=', code).execute();
    expect((await get(`/joins/${code}`, host.session.token)).json()).toEqual({ status: 'expired' });
    expect((await post(`/joins/${code}/accept`, {}, guest.session.token)).json().error).toBe('join_invalid');
    const second = (await post('/joins', {}, host.session.token)).json().code;
    await post(`/joins/${second}/accept`, {}, guest.session.token);
    const now = Date.now();
    await post('/games', {
      formatVersion: 1, gameId: 'left-1', startedAt: new Date(now - 60_000).toISOString(), finishedAt: new Date(now + 60_000).toISOString(), ruleSet: 'standard',
      players: [
        { accountId: host.accountId, guest: null, place: 1, total: 0, left: false },
        { accountId: guest.accountId, guest: null, place: 2, total: 500, left: true },
      ],
      rounds: [], falseChallenges: [0, 0],
    }, host.session.token);
    const leaves = await db.selectFrom('leave_events').selectAll().execute();
    expect(leaves.map((l) => [l.user_id, l.game_id])).toEqual([[guest.accountId, 'left-1']]);
  });

  it('exports all stored data without secrets', async () => {
    const r = await register('Anna');
    await post('/auth/login', { accountId: r.accountId, password: PW });
    await db.insertInto('leave_events').values({ user_id: r.accountId, game_id: 'g1' }).execute();
    const res = await get('/me/export', r.session.token);
    expect(res.statusCode).toBe(200);
    const data = ExportResponse.parse(res.json());
    expect(data.account).toMatchObject({ accountId: r.accountId, displayName: 'Anna' });
    expect(data.sessions).toHaveLength(2);
    expect(data.sessions.filter((s) => s.current)).toHaveLength(1);
    expect(data.leaveEvents).toEqual([expect.objectContaining({ gameId: 'g1' })]);
    const raw = res.body;
    expect(raw).not.toContain('argon2');
    expect(raw).not.toContain(r.session.token);
    expect(raw).not.toContain(r.recoveryCode);
  });

  it('deletes the account with all its data only with the right password', async () => {
    const r = await register();
    await db.insertInto('leave_events').values({ user_id: r.accountId, game_id: 'g1' }).execute();
    const del = (password: string) =>
      app.inject({
        method: 'DELETE', url: '/api/v1/me', payload: { password },
        headers: { authorization: `Bearer ${r.session.token}` },
      });
    expect((await del('falsch-falsch-falsch')).statusCode).toBe(401);
    expect((await get('/me', r.session.token)).statusCode).toBe(200);
    expect((await del(PW)).statusCode).toBe(204);
    expect((await get('/me', r.session.token)).statusCode).toBe(401);
    expect(await db.selectFrom('users').selectAll().execute()).toHaveLength(0);
    expect(await db.selectFrom('sessions').selectAll().execute()).toHaveLength(0);
    expect(await db.selectFrom('leave_events').selectAll().execute()).toHaveLength(0);
    expect((await post('/auth/login', { accountId: r.accountId, password: PW })).statusCode).toBe(401);
  });

  it('limits sign-in attempts per IP address', async () => {
    const limited = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null });
    const codes: number[] = [];
    for (let i = 0; i < 11; i++) {
      const res = await limited.inject({
        method: 'POST', url: '/api/v1/auth/login',
        payload: { accountId: 'zzzz-zzzz-00', password: 'x' },
      });
      codes.push(res.statusCode);
    }
    expect(codes.slice(0, 10).every((c) => c === 401)).toBe(true);
    expect(codes[10]).toBe(429);
    await limited.close();
  });
});
