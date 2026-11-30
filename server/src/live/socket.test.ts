// SPDX-License-Identifier: AGPL-3.0-only
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app';
import { createDb, migrateToLatest } from '../db';

const TEST_DB = process.env.ROMME_TEST_DATABASE_URL;
const PW = 'ein langer sicherer satz';

type Msg = { t: string; [k: string]: unknown };

/** A test client on the real socket, collecting messages. */
function connect(port: number) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/api/v1/live`);
  const inbox: Msg[] = [];
  const waiters: [(m: Msg) => boolean, (m: Msg) => void][] = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(String(e.data)) as Msg;
    inbox.push(m);
    for (const w of [...waiters]) if (w[0](m)) {
      waiters.splice(waiters.indexOf(w), 1);
      w[1](m);
    }
  });
  const opened = new Promise<void>((r) => ws.addEventListener('open', () => r()));
  return {
    ws,
    inbox,
    opened,
    send: (m: unknown) => ws.send(JSON.stringify(m)),
    next: (pred: (m: Msg) => boolean, ms = 3000) =>
      new Promise<Msg>((resolve, reject) => {
        const hit = inbox.find(pred);
        if (hit) return resolve(hit);
        const timer = setTimeout(() => reject(new Error('timeout')), ms);
        waiters.push([pred, (m) => (clearTimeout(timer), resolve(m))]);
      }),
  };
}

describe.skipIf(!TEST_DB)('online socket (3.1)', () => {
  const db = createDb(TEST_DB ?? '');
  let app: FastifyInstance;
  let port = 0;

  beforeAll(async () => {
    await sql`drop schema public cascade; create schema public`.execute(db);
    await migrateToLatest(db);
    app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null, disableRateLimit: true, livePingIntervalMs: 150 });
    await app.listen({ host: '127.0.0.1', port: 0 });
    port = (app.server.address() as { port: number }).port;
  });
  afterAll(async () => {
    await app.close();
    await db.destroy();
  });

  const register = async (displayName: string) => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { displayName, password: PW } });
    return res.json() as { accountId: string; session: { token: string } };
  };

  it('needs sign-in by message; plays a private table with own views only; stores the finished game', async () => {
    const anna = await register('Anna');
    const ben = await register('Ben');
    const a = connect(port);
    const b = connect(port);
    await Promise.all([a.opened, b.opened]);

    a.send({ t: 'create' });
    expect((await a.next((m) => m.t === 'error')).code).toBe('unauthorized');
    b.send({ t: 'auth', token: 'falsch', appVersion: '3.3.0' });
    expect((await b.next((m) => m.t === 'error')).code).toBe('unauthorized');

    const a2 = connect(port);
    const b2 = connect(port);
    await Promise.all([a2.opened, b2.opened]);
    a2.send({ t: 'auth', token: anna.session.token, appVersion: '3.3.0' });
    b2.send({ t: 'auth', token: ben.session.token, appVersion: '3.3.0' });
    expect((await a2.next((m) => m.t === 'hello')).displayName).toBe('Anna');
    await b2.next((m) => m.t === 'hello');

    a2.send({ t: 'create', timerSeconds: 60, options: { robberRummy: true } });
    const created = (await a2.next((m) => m.t === 'table')).table as { id: string; code: string; status: string };
    expect(created.status).toBe('waiting');
    b2.send({ t: 'join', code: created.code.toLowerCase() });
    await b2.next((m) => m.t === 'table');
    a2.send({ t: 'start', tableId: created.id });
    expect((await a2.next((m) => m.t === 'error')).code).toBe('not_ready');
    b2.send({ t: 'ready', tableId: created.id, ready: true });
    await a2.next((m) => m.t === 'table' && (m.table as { seats: { ready: boolean }[] }).seats.some((s) => s.ready));
    a2.send({ t: 'start', tableId: created.id });
    const view = (await a2.next((m) => m.t === 'table' && (m.table as { status: string }).status === 'playing')).table as {
      game: { hand: number[]; handSizes: Record<string, number>; current: string };
    };
    const benView = (await b2.next((m) => m.t === 'table' && (m.table as { status: string }).status === 'playing')).table as {
      game: { hand: number[] };
    };
    expect(view.game.hand.length + benView.game.hand.length).toBe(25);
    expect(view.game.handSizes[ben.accountId]).toBe(benView.game.hand.length);
    // Anna's view never contains Ben's cards as a hand.
    expect(JSON.stringify(view)).not.toContain(JSON.stringify(benView.game.hand));

    // Ping: the server measures, the app answers; everyone at the table sees everyone's ping.
    const probe = (await a2.next((m) => m.t === 'ping')) as unknown as { id: number };
    a2.send({ t: 'pong', id: probe.id });
    b2.send({ t: 'pong', id: ((await b2.next((m) => m.t === 'ping')) as unknown as { id: number }).id });
    const pings = (await b2.next(
      (m) => m.t === 'pings' && Object.values(m.pings as Record<string, number | null>).every((v) => v !== null),
    )) as unknown as { pings: Record<string, number> };
    expect(Object.keys(pings.pings).sort()).toEqual([anna.accountId, ben.accountId].sort());
    expect(pings.pings[anna.accountId]).toBeGreaterThanOrEqual(0);
    expect(((await a2.next((m) => m.t === 'latency' && m.ms !== null)) as unknown as { ms: number }).ms).toBeLessThan(1000);

    // Quick message reaches both.
    a2.send({ t: 'quick', tableId: created.id, key: 'goodLuck' });
    expect((await b2.next((m) => m.t === 'quick')).key).toBe('goodLuck');

    // A wrong move is refused by the server.
    const first = view.game.current === anna.accountId ? a2 : b2;
    const firstHand = view.game.current === anna.accountId ? view.game.hand : benView.game.hand;
    first.send({ t: 'turn', tableId: created.id, turn: { actions: [], discard: 109 - (firstHand.includes(109) ? 1 : 0) - 200 } });
    expect((await first.next((m) => m.t === 'error' && m.code !== 'not_ready')).code).toBe('invalid_message');

    // Ben leaves: with one player left the game ends and counts for both.
    b2.send({ t: 'leave', tableId: created.id });
    await a2.next((m) => m.t === 'table' && (m.table as { status: string }).status === 'finished');
    for (let i = 0; i < 20 && (await db.selectFrom('games').selectAll().execute()).length < 2; i++) await new Promise((r) => setTimeout(r, 50));
    const rows = await db.selectFrom('games').select(['user_id', 'uploaded_by']).execute();
    expect(rows.map((r) => r.user_id).sort()).toEqual([anna.accountId, ben.accountId].sort());
    expect(rows.every((r) => r.uploaded_by === null)).toBe(true);
    const leaves = await db.selectFrom('leave_events').select(['user_id']).execute();
    expect(leaves.map((l) => l.user_id)).toEqual([ben.accountId]);
    // Rated (3.2): Ben left, so Anna is first.
    for (let i = 0; i < 20 && (await db.selectFrom('ratings').selectAll().execute()).length < 4; i++) await new Promise((r) => setTimeout(r, 50));
    const ratings = await db.selectFrom('ratings').selectAll().where('season', '=', 'all').execute();
    expect(ratings.map((r) => r.list)).toEqual(['robber', 'robber']);
    expect(ratings.find((r) => r.user_id === anna.accountId)!.mu).toBeGreaterThan(ratings.find((r) => r.user_id === ben.accountId)!.mu);

    for (const c of [a, b, a2, b2]) c.ws.close();
  });

  it('public lobby: live list, sit down from it; blocked players never meet there', async () => {
    const eva = await register('Eva');
    const finn = await register('Finn');
    const gil = await register('Gil');
    const [e, f, g] = [connect(port), connect(port), connect(port)];
    await Promise.all([e.opened, f.opened, g.opened]);
    for (const [c, u] of [[e, eva], [f, finn], [g, gil]] as const) {
      c.send({ t: 'auth', token: u.session.token, appVersion: '3.3.0' });
      await c.next((m) => m.t === 'hello');
    }
    // Gil blocks Eva.
    const put = await app.inject({
      method: 'PUT',
      url: `/api/v1/me/blocks/${eva.accountId}`,
      headers: { authorization: `Bearer ${gil.session.token}` },
    });
    expect(put.statusCode).toBe(204);
    f.send({ t: 'lobby', on: true });
    g.send({ t: 'lobby', on: true });
    await f.next((m) => m.t === 'lobby');
    e.send({ t: 'create', public: true, options: { round8DoublePoints: true } });
    const table = (await e.next((m) => m.t === 'table')).table as { id: string };
    type L = { tables: { id: string; hostName: string; list: string; players: number }[] };
    const seen = (await f.next((m) => m.t === 'lobby' && (m as unknown as L).tables.length > 0)) as unknown as L;
    expect(seen.tables[0]).toMatchObject({ id: table.id, hostName: 'Eva', list: 'house', players: 1 });
    // Gil does not see Eva's table and cannot sit there.
    await new Promise((r) => setTimeout(r, 400));
    const gilLobby = g.inbox.filter((m) => m.t === 'lobby').at(-1) as unknown as L;
    expect(gilLobby.tables).toEqual([]);
    g.send({ t: 'sit', tableId: table.id });
    expect((await g.next((m) => m.t === 'error')).code).toBe('blocked');
    // Finn sits down; the lobby shows 2 players.
    f.send({ t: 'sit', tableId: table.id });
    await f.next((m) => m.t === 'table');
    await f.next((m) => m.t === 'lobby' && (m as unknown as L).tables[0]?.players === 2);
    const blocks = await app.inject({ method: 'GET', url: '/api/v1/me/blocks', headers: { authorization: `Bearer ${gil.session.token}` } });
    expect(blocks.json()).toMatchObject([{ accountId: eva.accountId, displayName: 'Eva' }]);
    for (const c of [e, f, g]) c.ws.close();
  });

  it('refuses too old apps', async () => {
    const u = await register('Cem');
    const c = connect(port);
    await c.opened;
    c.send({ t: 'auth', token: u.session.token, appVersion: '0.9.0' });
    expect((await c.next((m) => m.t === 'error')).code).toBe('app_outdated');
    // Online play needs app 3.3.0; the same account keeps working over HTTP with older apps.
    const d = connect(port);
    await d.opened;
    d.send({ t: 'auth', token: u.session.token, appVersion: '3.2.0' });
    expect(await d.next((m) => m.t === 'error')).toMatchObject({ code: 'app_outdated', minAppVersion: '3.3.0' });
    const me = await app.inject({ method: 'GET', url: '/api/v1/me', headers: { authorization: `Bearer ${u.session.token}`, 'x-romme-app-version': '3.2.0' } });
    expect(me.statusCode).toBe(200);
    d.ws.close();
    c.ws.close();
  });
});
