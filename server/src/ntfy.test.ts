import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { sql } from 'kysely';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { ConfigError, loadConfig } from './config';
import { createDb, migrateToLatest } from './db';
import { Notifier, ntfyRequest } from './push';

/** Notifications via the ntfy app (4.5.2). */
const TEST_DB = process.env.ROMME_TEST_DATABASE_URL;
const NTFY = 'https://ntfy.example.org';
const TOPIC = 'romme-AbCdEfGhIjKlMnOpQrStUvWx';

describe('ntfy messages', () => {
  it('writes the text in the language of the subscription, with priority and a link to the table', () => {
    const req = ntfyRequest(
      { endpoint: `${NTFY}/${TOPIC}`, lang: 'de', open_url: 'https://romme.example.de:7843/' },
      { kind: 'turn', tableId: 'T1', name: 'Ola' },
    );
    expect(req).toEqual({
      url: `${NTFY}/`,
      body: {
        topic: TOPIC,
        title: 'Rommé',
        message: 'Du bist am Zug (Tisch von Ola)',
        priority: 4,
        click: 'https://romme.example.de:7843/?open=T1',
      },
    });
    const en = ntfyRequest({ endpoint: `${NTFY}/${TOPIC}`, lang: 'en', open_url: null }, { kind: 'invite', tableId: 'invite:T2', name: 'Pia' });
    expect(en?.body).toEqual({ topic: TOPIC, title: 'Rommé', message: 'Pia invites you to their table', priority: 3 });
  });

  it('refuses short or odd topics', () => {
    const payload = { kind: 'turn' as const, tableId: 'T', name: 'X' };
    expect(ntfyRequest({ endpoint: `${NTFY}/short`, lang: 'de', open_url: null }, payload)).toBeNull();
    expect(ntfyRequest({ endpoint: `${NTFY}/${TOPIC}?x=1`, lang: 'de', open_url: null }, payload)).toBeNull();
  });
});

describe('ROMME_NTFY_URL', () => {
  const base = { DATABASE_URL: 'postgres://u:p@localhost/db', ROMME_ALLOW_HTTP: 'true' };
  it('is off by default, accepts an https address and drops a trailing slash', () => {
    expect(loadConfig(base).ntfyUrl).toBeNull();
    expect(loadConfig({ ...base, ROMME_NTFY_URL: 'https://ntfy.example.de/', ROMME_NTFY_TOKEN: 'tk_x' })).toMatchObject({
      ntfyUrl: 'https://ntfy.example.de',
      ntfyToken: 'tk_x',
    });
  });
  it('refuses http and addresses with a query', () => {
    expect(() => loadConfig({ ...base, ROMME_NTFY_URL: 'http://ntfy.example.de' })).toThrow(ConfigError);
    expect(() => loadConfig({ ...base, ROMME_NTFY_URL: 'https://ntfy.example.de/?a=1' })).toThrow(/ROMME_NTFY_URL/);
  });
});

describe.skipIf(!TEST_DB)('ntfy subscriptions', () => {
  const db = createDb(TEST_DB ?? '');
  let app: FastifyInstance;
  let plain: FastifyInstance;

  beforeAll(async () => {
    await sql`drop schema public cascade; create schema public`.execute(db);
    await migrateToLatest(db);
    app = buildApp({ config: { registration: 'open', logLevel: 'silent', ntfyUrl: NTFY }, db, tls: null, disableRateLimit: true });
    plain = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null, disableRateLimit: true });
  });
  afterAll(async () => {
    await app.close();
    await plain.close();
    await db.destroy();
  });

  const register = async (a: FastifyInstance, displayName: string) =>
    (await a.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { displayName, password: 'ein langer sicherer satz' } })).json() as {
      accountId: string;
      session: { token: string };
    };
  const put = (a: FastifyInstance, token: string, payload: Record<string, unknown>) =>
    a.inject({ method: 'PUT', url: '/api/v1/me/push', headers: { authorization: `Bearer ${token}` }, payload });

  it('tells the app about the ntfy server', async () => {
    expect((await app.inject('/api/v1/info')).json().ntfyUrl).toBe(NTFY);
    expect((await plain.inject('/api/v1/info')).json().ntfyUrl).toBeNull();
  });

  it('stores a topic on its own ntfy server, with language and app address', async () => {
    const u = await register(app, 'Nina');
    const ok = await put(app, u.session.token, { kind: 'ntfy', endpoint: `${NTFY}/${TOPIC}`, lang: 'de', openUrl: 'https://romme.example.de:7843/' });
    expect(ok.statusCode).toBe(204);
    const row = await db.selectFrom('push_subscriptions').selectAll().where('endpoint', '=', `${NTFY}/${TOPIC}`).executeTakeFirstOrThrow();
    expect(row).toMatchObject({ user_id: u.accountId, kind: 'ntfy', keys: null, lang: 'de', open_url: 'https://romme.example.de:7843/' });
  });

  it('refuses other servers, short topics and servers without ntfy', async () => {
    const u = await register(app, 'Nico');
    const bad = [
      { kind: 'ntfy', endpoint: `https://ntfy.sh/${TOPIC}`, lang: 'de' },
      { kind: 'ntfy', endpoint: `${NTFY}/short`, lang: 'de' },
      { kind: 'ntfy', endpoint: `${NTFY}/${TOPIC}`, lang: 'fr' },
      { kind: 'ntfy', endpoint: `${NTFY}/${TOPIC}`, lang: 'de', openUrl: 'http://romme.example.de/' },
    ];
    for (const b of bad) expect((await put(app, u.session.token, b)).statusCode, JSON.stringify(b)).toBe(400);
    const v = await register(plain, 'Nora');
    expect((await put(plain, v.session.token, { kind: 'ntfy', endpoint: `${NTFY}/${TOPIC}x`, lang: 'en' })).statusCode).toBe(400);
  });

  it('publishes as JSON to the ntfy server, with the access token', async () => {
    const seen: { url?: string; headers: IncomingHttpHeaders; body: unknown }[] = [];
    const ntfy = createServer((req, res) => {
      let data = '';
      req.on('data', (c) => (data += c));
      req.on('end', () => {
        seen.push({ url: req.url, headers: req.headers, body: JSON.parse(data) });
        res.writeHead(200).end('{}');
      });
    });
    await new Promise<void>((r) => ntfy.listen(0, '127.0.0.1', () => r()));
    try {
      const port = (ntfy.address() as AddressInfo).port;
      const u = await register(app, 'Noah');
      // Stored directly: the route only accepts https on the configured server.
      await db
        .insertInto('push_subscriptions')
        .values({ endpoint: `http://127.0.0.1:${port}/${TOPIC}`, user_id: u.accountId, kind: 'ntfy', keys: null, lang: 'en', open_url: null, session_hash: null })
        .execute();
      const notifier = new Notifier(db, console as never, undefined, undefined, 'tk_secret');
      expect(await notifier.sendTestPush(u.accountId)).toBe(1);
      expect(seen).toHaveLength(1);
      expect(seen[0]!.url).toBe('/');
      expect(seen[0]!.headers.authorization).toBe('Bearer tk_secret');
      expect(seen[0]!.body).toEqual({ topic: TOPIC, title: 'Rommé', message: "The game has started (Push-Test's table)", priority: 3 });
    } finally {
      ntfy.close();
    }
  });
});
