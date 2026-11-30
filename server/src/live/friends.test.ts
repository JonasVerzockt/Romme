// SPDX-License-Identifier: AGPL-3.0-only
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { isNight, nextMorning } from '@romme/core';
import { buildApp } from '../app';
import { createDb, migrateToLatest } from '../db';
import { Notifier, type PushPayload } from '../push';

const TEST_DB = process.env.ROMME_TEST_DATABASE_URL;
const PW = 'ein langer sicherer satz';
type Msg = { t: string; [k: string]: unknown };

function connect(port: number) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/api/v1/live`);
  const inbox: Msg[] = [];
  const waiters: [(m: Msg) => boolean, (m: Msg) => void][] = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(String(e.data)) as Msg;
    inbox.push(m);
    for (const w of [...waiters]) if (w[0](m)) (waiters.splice(waiters.indexOf(w), 1), w[1](m));
  });
  const opened = new Promise<void>((r) => ws.addEventListener('open', () => r()));
  return {
    ws,
    opened,
    send: (m: unknown) => ws.send(JSON.stringify(m)),
    /** Waits for a new message (not one already received). */
    next: (pred: (m: Msg) => boolean, ms = 4000) =>
      new Promise<Msg>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timeout')), ms);
        waiters.push([pred, (m) => (clearTimeout(timer), resolve(m))]);
      }),
    last: (pred: (m: Msg) => boolean) => inbox.filter(pred).at(-1),
  };
}

describe.skipIf(!TEST_DB)('3.4: stored tables, following, invitations, notifications', () => {
  const db = createDb(TEST_DB ?? '');
  const pushed: [string, PushPayload][] = [];
  const notifier = () => new Notifier(db, console as never, 'https://example.org', (endpoint, p) => pushed.push([endpoint, p]));
  let app: FastifyInstance;
  let port = 0;
  const start = async () => {
    app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null, disableRateLimit: true, liveNotifier: notifier() });
    await app.listen({ host: '127.0.0.1', port: 0 });
    port = (app.server.address() as { port: number }).port;
  };

  beforeAll(async () => {
    await sql`drop schema public cascade; create schema public`.execute(db);
    await migrateToLatest(db);
    await start();
  });
  afterAll(async () => {
    await app.close();
    await db.destroy();
  });

  const register = async (displayName: string) =>
    (await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { displayName, password: PW } })).json() as {
      accountId: string;
      session: { token: string };
    };
  const api = (token: string, method: 'GET' | 'PUT' | 'DELETE', url: string, payload?: unknown) =>
    app.inject({ method, url: `/api/v1${url}`, headers: { authorization: `Bearer ${token}` }, ...(payload ? { payload } : {}) });
  const signIn = async (u: { session: { token: string } }) => {
    const c = connect(port);
    await c.opened;
    c.send({ t: 'auth', token: u.session.token, appVersion: '3.3.0', timeZone: 'Europe/Berlin' });
    await c.next((m) => m.t === 'hello');
    return c;
  };

  it('mutual followers see each other online and in a waiting room; invite to a private table with a push', async () => {
    const ola = await register('Ola');
    const pia = await register('Pia');
    // A push subscription for Pia (collected by the test notifier).
    expect(
      (await api(pia.session.token, 'PUT', '/me/push', { kind: 'unifiedpush', endpoint: 'https://push.example.org/up/abc', keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) } }))
        .statusCode,
    ).toBe(204);
    expect((await api(ola.session.token, 'PUT', `/me/follows/${pia.accountId}`)).statusCode).toBe(204);
    const follows = (await api(pia.session.token, 'GET', '/me/follows')).json();
    expect(follows.followers).toMatchObject([{ accountId: ola.accountId, mutual: false }]);

    const o = await signIn(ola);
    o.send({ t: 'friends', on: true });
    // Only one-sided: no friends yet.
    expect((await o.next((m) => m.t === 'friends')).list).toEqual([]);
    await api(pia.session.token, 'PUT', `/me/follows/${ola.accountId}`);
    const p = await signIn(pia);
    const seen = await o.next((m) => m.t === 'friends' && (m.list as { status: string }[])[0]?.status === 'online');
    expect(seen.list).toMatchObject([{ accountId: pia.accountId, displayName: 'Pia', status: 'online', tableId: null }]);

    // Ola opens a private leisurely table and invites Pia, who is not at the table (push) but online (message).
    o.send({ t: 'create', mode: 'slow', turnHours: 24 });
    const table = (await o.next((m) => m.t === 'table')).table as { id: string; mode: string; turnHours: number };
    expect(table).toMatchObject({ mode: 'slow', turnHours: 24 });
    o.send({ t: 'invite', tableId: table.id, userId: pia.accountId });
    expect((await p.next((m) => m.t === 'invited')).from).toBe('Ola');
    // Sent right away, or – during the night rest in Berlin – held back until 08:00.
    const queued = () => db.selectFrom('push_queue').selectAll().execute();
    for (let i = 0; i < 40 && !pushed.length && !(await queued()).length; i++) await new Promise((r) => setTimeout(r, 25));
    const held = await queued();
    if (isNight(Date.now(), 'Europe/Berlin')) {
      expect(pushed).toEqual([]);
      expect(held.map((q) => q.payload)).toEqual([{ kind: 'invite', tableId: table.id, name: 'Ola' }]);
      expect(new Date(held[0]!.due_at).getTime()).toBe(nextMorning(Date.now(), 'Europe/Berlin'));
    } else {
      expect(pushed).toEqual([['https://push.example.org/up/abc', { kind: 'invite', tableId: table.id, name: 'Ola' }]]);
    }
    p.send({ t: 'friends', on: true });
    const pf = await p.next((m) => m.t === 'friends');
    expect(pf.list).toMatchObject([{ accountId: ola.accountId, status: 'waiting', tableId: table.id }]);
    p.send({ t: 'sit', tableId: table.id });
    await p.next((m) => m.t === 'table');

    // Pia hides her online status: Ola sees her offline.
    await api(pia.session.token, 'PUT', '/me/presence', { hideOnline: true });
    await o.next((m) => m.t === 'friends' && (m.list as { status: string }[])[0]?.status === 'offline');
    expect((await api(pia.session.token, 'GET', '/me')).json().hideOnline).toBe(true);

    // Blocking ends following both ways.
    await api(ola.session.token, 'PUT', `/me/blocks/${pia.accountId}`);
    expect((await api(pia.session.token, 'GET', '/me/follows')).json()).toEqual({ following: [], followers: [] });
    await api(ola.session.token, 'DELETE', `/me/blocks/${pia.accountId}`);
    o.ws.close();
    p.ws.close();
  });

  it('a server restart keeps the tables; the game goes on; notifications respect the settings', async () => {
    const rea = await register('Rea');
    const sam = await register('Sam');
    await api(sam.session.token, 'PUT', '/me/push', { kind: 'webpush', endpoint: 'https://push.example.org/wp/sam', keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) } });
    await api(sam.session.token, 'PUT', '/me/notify', { started: false });
    const r = await signIn(rea);
    const s = await signIn(sam);
    r.send({ t: 'create' });
    const t = (await r.next((m) => m.t === 'table')).table as { id: string; code: string };
    s.send({ t: 'join', code: t.code });
    await s.next((m) => m.t === 'table');
    s.send({ t: 'ready', tableId: t.id, ready: true });
    await r.next((m) => m.t === 'table' && (m.table as { seats: { ready: boolean }[] }).seats.some((x) => x.ready));
    s.ws.close(); // Sam away: the start and the turn reach him by push (if wanted)
    await new Promise((res) => setTimeout(res, 100));
    pushed.length = 0;
    r.send({ t: 'start', tableId: t.id });
    const view = (await r.next((m) => m.t === 'table' && (m.table as { status: string }).status === 'playing')).table as {
      game: { current: string; hand: number[] };
    };
    await new Promise((res) => setTimeout(res, 200));
    // "started" is switched off for Sam; "your turn" only if it is his turn.
    expect(pushed.filter(([, p]) => p.kind === 'started')).toEqual([]);
    expect(pushed.every(([e]) => e === 'https://push.example.org/wp/sam')).toBe(true);

    // Restart.
    r.ws.close();
    await new Promise((res) => setTimeout(res, 500));
    await app.close();
    await start();
    const r2 = await signIn(rea);
    r2.send({ t: 'open', tableId: t.id });
    const back = (await r2.next((m) => m.t === 'table')).table as { status: string; game: { hand: number[] } };
    expect(back.status).toBe('playing');
    expect(back.game.hand).toEqual(view.game.hand);
    r2.ws.close();
  });
});
