// SPDX-License-Identifier: AGPL-3.0-only
import { sql, type Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { runAdmin } from './admin';
import { buildApp } from './app';
import { createDb, migrateToLatest, type Database } from './db';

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
    next: (pred: (m: Msg) => boolean, ms = 4000) =>
      new Promise<Msg>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timeout')), ms);
        waiters.push([pred, (m) => (clearTimeout(timer), resolve(m))]);
      }),
  };
}

/** Second database next to the test database (created if missing). */
async function secondDb(url: string): Promise<string> {
  const u = new URL(url);
  const name = `${u.pathname.slice(1)}_b`;
  const admin = createDb(url);
  await sql.raw(`create database ${name}`).execute(admin).catch(() => {});
  await admin.destroy();
  u.pathname = `/${name}`;
  return u.toString();
}

describe.skipIf(!TEST_DB)('crossplay between two servers (3.6)', () => {
  let dbA: Kysely<Database>;
  let dbB: Kysely<Database>;
  let appA: FastifyInstance;
  let appB: FastifyInstance;
  let portA = 0;
  const A = 'a.test:7843';
  const B = 'b.test:7843';

  /** Server-to-server requests stay in this process: https://a.test… → appA.inject. */
  const fetchVia = async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    const target = u.host === A ? appA : u.host === B ? appB : null;
    if (!target) return new Response('unknown', { status: 404 });
    const res = await target.inject({
      method: (init?.method ?? 'GET') as 'GET',
      url: u.pathname + u.search,
      headers: Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>)),
      ...(init?.body ? { payload: String(init.body) } : {}),
    });
    return new Response(res.statusCode === 204 ? null : res.body, { status: res.statusCode, headers: { 'content-type': 'application/json' } });
  };

  beforeAll(async () => {
    dbA = createDb(TEST_DB ?? '');
    dbB = createDb(await secondDb(TEST_DB ?? ''));
    for (const db of [dbA, dbB]) {
      await sql`drop schema public cascade; create schema public`.execute(db);
      await migrateToLatest(db);
    }
    await dbA.insertInto('trusted_servers').values({ server: B }).execute();
    await dbB.insertInto('trusted_servers').values({ server: A }).execute();
    const base = { registration: 'open' as const, logLevel: 'silent' as const };
    appA = buildApp({ config: { ...base, publicUrl: `https://${A}` }, db: dbA, tls: null, disableRateLimit: true, federationFetch: fetchVia });
    appB = buildApp({ config: { ...base, publicUrl: `https://${B}` }, db: dbB, tls: null, disableRateLimit: true, federationFetch: fetchVia });
    await appA.listen({ host: '127.0.0.1', port: 0 });
    await appB.ready();
    portA = (appA.server.address() as { port: number }).port;
  });
  afterAll(async () => {
    await appA.close();
    await appB.close();
    await dbA.destroy();
    await dbB.destroy();
  });

  const register = async (app: FastifyInstance, displayName: string) =>
    (await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { displayName, password: PW } })).json() as {
      accountId: string;
      session: { token: string };
    };

  it('publishes its key; a player of B plays at a table on A with a pass; B gets the result for the statistics', async () => {
    const wk = (await appA.inject({ method: 'GET', url: '/.well-known/romme' })).json();
    expect(wk).toMatchObject({ software: 'romme-server', protocol: 1, server: A });
    expect(wk.fingerprint).toMatch(/^([0-9a-f]{4}:){15}[0-9a-f]{4}$/);

    const anna = await register(appA, 'Anna');
    const ben = await register(appB, 'Ben');
    // Ben's home server B issues a pass for A (a trusted partner) – not for unknown servers.
    const passRes = await appB.inject({
      method: 'GET',
      url: `/api/v1/crossplay/pass?server=${encodeURIComponent(A)}`,
      headers: { authorization: `Bearer ${ben.session.token}` },
    });
    expect(passRes.statusCode).toBe(200);
    const { pass } = passRes.json() as { pass: string };
    const refused = await appB.inject({
      method: 'GET',
      url: '/api/v1/crossplay/pass?server=evil.test',
      headers: { authorization: `Bearer ${ben.session.token}` },
    });
    expect(refused.json()).toEqual({ error: 'not_trusted' });

    const a = connect(portA);
    const b = connect(portA);
    await Promise.all([a.opened, b.opened]);
    a.send({ t: 'auth', token: anna.session.token, appVersion: '3.5.0' });
    await a.next((m) => m.t === 'hello');
    b.send({ t: 'auth', pass, appVersion: '3.5.0' });
    const hello = await b.next((m) => m.t === 'hello');
    expect(hello.userId).toBe(`${ben.accountId}@${B}`);
    // Tables, searches and friends live at home.
    b.send({ t: 'create' });
    expect((await b.next((m) => m.t === 'error')).code).toBe('remote_not_allowed');

    a.send({ t: 'create' });
    const table = (await a.next((m) => m.t === 'table')).table as { id: string; code: string };
    b.send({ t: 'join', code: table.code });
    const seated = (await b.next((m) => m.t === 'table')).table as { seats: { userId: string; name: string }[] };
    expect(seated.seats.map((s) => s.userId)).toEqual([anna.accountId, `${ben.accountId}@${B}`]);
    b.send({ t: 'ready', tableId: table.id, ready: true });
    await a.next((m) => m.t === 'table' && (m.table as { seats: { ready: boolean }[] }).seats[1]?.ready === true);
    a.send({ t: 'start', tableId: table.id });
    await a.next((m) => m.t === 'table' && (m.table as { status: string }).status === 'playing');
    b.send({ t: 'leave', tableId: table.id });
    await a.next((m) => m.t === 'table' && (m.table as { status: string }).status === 'finished');

    // A stores Anna's game; no rating for cross-server games.
    const waitFor = async (check: () => Promise<boolean>) => {
      for (let i = 0; i < 40 && !(await check()); i++) await new Promise((r) => setTimeout(r, 50));
    };
    await waitFor(async () => (await dbB.selectFrom('games').selectAll().execute()).length > 0);
    expect((await dbA.selectFrom('games').select('user_id').execute()).map((g) => g.user_id)).toEqual([anna.accountId]);
    expect(await dbA.selectFrom('ratings').selectAll().execute()).toEqual([]);
    // B got the signed result: Ben's game, with Anna as "anna@A", and his leaving.
    const atB = await dbB.selectFrom('games').selectAll().execute();
    expect(atB.map((g) => g.user_id)).toEqual([ben.accountId]);
    const summary = (typeof atB[0]!.summary === 'string' ? JSON.parse(atB[0]!.summary) : atB[0]!.summary) as {
      gameId: string;
      players: { accountId: string; left: boolean }[];
    };
    expect(summary.gameId.startsWith(`${A}/`)).toBe(true);
    expect(summary.players.map((p) => p.accountId).sort()).toEqual([`${anna.accountId}@${A}`, ben.accountId].sort());
    expect((await dbB.selectFrom('leave_events').select('user_id').execute()).map((l) => l.user_id)).toEqual([ben.accountId]);

    // An unsigned (or forged) result is refused.
    const forged = await appB.inject({
      method: 'POST',
      url: '/federation/v1/game-result',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ summary }),
    });
    expect(forged.statusCode).toBe(401);
    a.ws.close();
    b.ws.close();
  });

  it('players of other servers can be blocked by their full id', async () => {
    const cem = await register(appA, 'Cem');
    const put = await appA.inject({
      method: 'PUT',
      url: `/api/v1/me/blocks/${encodeURIComponent(`bako-tiru-57@${B}`)}`,
      headers: { authorization: `Bearer ${cem.session.token}` },
    });
    expect(put.statusCode).toBe(204);
    const list = (await appA.inject({ method: 'GET', url: '/api/v1/me/blocks', headers: { authorization: `Bearer ${cem.session.token}` } })).json();
    expect(list.map((b: { accountId: string }) => b.accountId)).toEqual([`bako-tiru-57@${B}`]);
  });

  it('romme-admin manages partner servers and shows the partner key', async () => {
    const res = await runAdmin(dbA, ['trust-add', 'https://C.test:9000/'], async () =>
      new Response(JSON.stringify({ server: 'c.test:9000', fingerprint: 'abcd:ef01', protocol: 1 })),
    );
    expect(res.exitCode).toBe(0);
    expect(res.output).toContain('Trusting c.test:9000.');
    expect(res.output).toContain('abcd:ef01');
    expect((await runAdmin(dbA, ['trust-list'])).output).toMatch(/b\.test:7843[\s\S]*c\.test:9000/);
    expect((await runAdmin(dbA, ['trust-remove', 'c.test:9000'])).exitCode).toBe(0);
    expect((await runAdmin(dbA, ['trust-add', 'not a server'])).exitCode).toBe(2);
  });
});
