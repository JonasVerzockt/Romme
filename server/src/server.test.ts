// SPDX-License-Identifier: AGPL-3.0-only
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { Server as HttpsServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect } from 'node:tls';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InfoResponse } from '@romme/api';
import { buildApp } from './app';
import { MIN_APP_VERSION, RECOMMENDED_APP_VERSION } from './compat';
import { ConfigError, loadConfig } from './config';
import { createDb, migrateToLatest } from './db';
import { readTls, watchTls } from './tls';

const TEST_DB = process.env.ROMME_TEST_DATABASE_URL;
const base = { DATABASE_URL: 'postgres://u:p@localhost/db' };

describe('config', () => {
  it('uses port 7843 and open registration by default', () => {
    const c = loadConfig({ ...base, ROMME_TLS_CERT_FILE: '/c', ROMME_TLS_KEY_FILE: '/k' });
    expect(c.port).toBe(7843);
    expect(c.registration).toBe('open');
    expect(c.tls).toMatchObject({ certFile: '/c', keyFile: '/k' });
  });

  it('requires TLS unless plain HTTP is explicitly allowed', () => {
    expect(() => loadConfig(base)).toThrow(ConfigError);
    expect(loadConfig({ ...base, ROMME_ALLOW_HTTP: 'true' }).tls).toBeNull();
    expect(() => loadConfig({ ...base, ROMME_TLS_CERT_FILE: '/c' })).toThrow(/both/);
  });

  it('accepts only https links as privacy URL', () => {
    const ok = { ...base, ROMME_ALLOW_HTTP: 'true' };
    expect(loadConfig(ok).privacyUrl).toBeNull();
    expect(loadConfig({ ...ok, ROMME_PRIVACY_URL: 'https://example.de/datenschutz' }).privacyUrl).toBe(
      'https://example.de/datenschutz',
    );
    expect(() => loadConfig({ ...ok, ROMME_PRIVACY_URL: 'http://example.de' })).toThrow(ConfigError);
    // Contact for push services (3.3.0): mailto: or https:.
    expect(loadConfig({ ...ok, ROMME_PUSH_CONTACT: 'mailto:betrieb@example.de' }).pushContact).toBe('mailto:betrieb@example.de');
    expect(loadConfig({ ...ok, ROMME_PUSH_CONTACT: 'https://example.de' }).pushContact).toBe('https://example.de');
    expect(loadConfig(ok).pushContact).toBeNull();
    expect(() => loadConfig({ ...ok, ROMME_PUSH_CONTACT: 'betrieb@example.de' })).toThrow(ConfigError);
  });

  it('reports all problems at once', () => {
    try {
      loadConfig({ ROMME_LISTEN_PORT: '70000', ROMME_REGISTRATION: 'public' });
      expect.unreachable();
    } catch (e) {
      expect((e as ConfigError).problems.length).toBeGreaterThanOrEqual(4);
    }
  });
});

describe('without database', () => {
  it('reports degraded health and still serves info', async () => {
    const db = createDb('postgres://nobody:none@127.0.0.1:1/none');
    const app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null });
    const health = await app.inject('/health');
    expect(health.statusCode).toBe(503);
    expect(health.json()).toEqual({ status: 'degraded', database: 'unavailable' });
    const info = await app.inject('/api/v1/info');
    expect(InfoResponse.parse(info.json()).registration).toBe('open');
    const missing = await app.inject('/nope');
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ error: 'not_found' });
    await app.close();
    await db.destroy();
  });
});

describe('app version compatibility', () => {
  const db = createDb('postgres://nobody:none@127.0.0.1:1/none');
  afterAll(() => db.destroy());

  it('reports the required and recommended app versions', async () => {
    const app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null });
    const info = InfoResponse.parse((await app.inject('/api/v1/info')).json());
    expect(info.minAppVersion).toBe(MIN_APP_VERSION);
    expect(info.recommendedAppVersion).toBe(RECOMMENDED_APP_VERSION);
    // The network ships with the server: online tables offer the expert level.
    expect(info.botLevels).toEqual(['easy', 'medium', 'hard', 'expert']);
    await app.close();
    const off = buildApp({ config: { registration: 'open', logLevel: 'silent', expertWeights: 'off' }, db, tls: null });
    expect(InfoResponse.parse((await off.inject('/api/v1/info')).json()).botLevels).toEqual(['easy', 'medium', 'hard']);
    await off.close();
  });

  it('refuses too old apps on everything but /info; apps without header count as 1.5.0', async () => {
    const app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null, minAppVersion: '1.6.0' });
    const me = (v?: string) => app.inject({ url: '/api/v1/me', headers: v ? { 'x-romme-app-version': v } : {} });
    for (const v of [undefined, '1.5.0', '1.5.9', 'kaputt']) {
      const res = await me(v);
      expect(res.statusCode, String(v)).toBe(426);
      expect(res.json()).toEqual({ error: 'app_outdated', minAppVersion: '1.6.0' });
    }
    expect((await me('1.6.0')).statusCode).toBe(401); // passes the check, then needs a session
    expect((await me('2.0.0')).statusCode).toBe(401);
    expect((await app.inject('/api/v1/info')).statusCode).toBe(200);
    expect((await app.inject('/health')).statusCode).toBe(503); // no database here, but not blocked
    await app.close();
  });

  it('lets apps without header through while the minimum is at most 1.5.0', async () => {
    const app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null });
    expect((await app.inject('/api/v1/me')).statusCode).toBe(401);
    await app.close();
  });

  it('allows the version header in CORS preflights', async () => {
    const app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null });
    const res = await app.inject({
      method: 'OPTIONS',
      url: '/api/v1/me',
      headers: {
        origin: 'https://localhost',
        'access-control-request-method': 'GET',
        'access-control-request-headers': 'authorization,x-romme-app-version',
      },
    });
    expect(String(res.headers['access-control-allow-headers'])).toContain('x-romme-app-version');
    await app.close();
  });

  it('allows every method the apps use in CORS preflights (PUT since 3.1.0)', async () => {
    const app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null });
    for (const [method, url] of [
      ['PUT', '/api/v1/me/push'],
      ['PUT', '/api/v1/me/follows/x'],
      ['PATCH', '/api/v1/me'],
      ['DELETE', '/api/v1/me/blocks/x'],
      ['POST', '/api/v1/games'],
    ] as const) {
      const res = await app.inject({
        method: 'OPTIONS',
        url,
        headers: {
          origin: 'https://localhost',
          'access-control-request-method': method,
          'access-control-request-headers': 'authorization,content-type',
        },
      });
      expect(res.statusCode).toBeLessThan(300);
      expect(String(res.headers['access-control-allow-methods'])).toContain(method);
    }
    await app.close();
  });
});

describe.skipIf(!TEST_DB)('with database (ROMME_TEST_DATABASE_URL)', () => {
  const db = createDb(TEST_DB ?? '');

  beforeAll(async () => {
    await sql`drop schema public cascade; create schema public`.execute(db);
  });
  afterAll(async () => {
    await db.destroy();
  });

  it('applies migrations once and is idempotent', async () => {
    expect(await migrateToLatest(db)).toEqual(['0001_initial', '0002_owner_role', '0003_game_summaries', '0004_join_codes', '0005_ranking', '0006_blocks', '0007_slow_and_push', '0008_push_session', '0009_crossplay', '0010_remote_follows', '0011_device_sync', '0012_leave_online', '0013_badges_public', '0014_push_ntfy']);
    expect(await migrateToLatest(db)).toEqual([]);
    const tables = await sql<{ table_name: string }>`
      select table_name from information_schema.tables where table_schema = 'public' order by table_name`.execute(db);
    expect(tables.rows.map((r) => r.table_name)).toEqual(
      expect.arrayContaining(['games', 'leave_events', 'sessions', 'users']),
    );
  });

  it('enforces display name length 3–16', async () => {
    const insert = (id: string, name: string) =>
      db.insertInto('users').values({ id, display_name: name, password_hash: 'x', recovery_hash: 'y' }).execute();
    await expect(insert('ab', 'Jo')).rejects.toThrow();
    await expect(insert('cd', 'Siebzehnzeichen!!')).rejects.toThrow();
    await insert('ef', 'Jonas');
    await insert('gh', 'JonasVerzockt'); // 13 characters, allowed since 1.5.0
    await db.deleteFrom('users').execute();
  });

  it('deletes sessions together with the user', async () => {
    await db.insertInto('users').values({ id: 'u1', display_name: 'Anna', password_hash: 'x', recovery_hash: 'y' }).execute();
    await db.insertInto('sessions').values({ token_hash: 't1', user_id: 'u1', expires_at: new Date(Date.now() + 1000) }).execute();
    await db.deleteFrom('users').where('id', '=', 'u1').execute();
    expect(await db.selectFrom('sessions').selectAll().execute()).toEqual([]);
  });

  it('reports healthy', async () => {
    const app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null });
    const res = await app.inject('/health');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', database: 'ok' });
    await app.close();
  });
});

function hasOpenssl(): boolean {
  try {
    execFileSync('openssl', ['version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function makeCert(dir: string, name: string): { cert: string; key: string } {
  const cert = join(dir, `${name}.crt`);
  const key = join(dir, `${name}.key`);
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1',
    '-nodes', '-days', '1', '-subj', `/CN=${name}`, '-keyout', key, '-out', cert,
  ], { stdio: 'ignore' });
  return { cert, key };
}

function peerCn(port: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const s = connect({ host: '127.0.0.1', port, rejectUnauthorized: false }, () => {
      const cn = s.getPeerCertificate().subject?.CN;
      s.end();
      resolve(String(cn));
    });
    s.on('error', reject);
  });
}

describe.skipIf(!hasOpenssl())('TLS', () => {
  it('serves HTTPS and reloads a renewed certificate without restart', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'romme-tls-'));
    try {
      const a = makeCert(dir, 'first');
      const b = makeCert(dir, 'second');
      const live = { certFile: join(dir, 'live.crt'), keyFile: join(dir, 'live.key'), pollIntervalMs: 50 };
      const { readFileSync } = await import('node:fs');
      writeFileSync(live.certFile, readFileSync(a.cert));
      writeFileSync(live.keyFile, readFileSync(a.key));

      const creds = readTls(live);
      const db = createDb('postgres://nobody:none@127.0.0.1:1/none');
      const app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: creds });
      await app.listen({ host: '127.0.0.1', port: 0 });
      const port = (app.server.address() as { port: number }).port;
      expect(await peerCn(port)).toBe('first');

      let reloaded = 0;
      const stop = watchTls(live, creds, (next) => {
        (app.server as HttpsServer).setSecureContext(next);
        reloaded++;
      }, () => {});
      // fs.watchFile takes its first snapshot asynchronously: let it settle, otherwise a slow
      // machine may record the renewed files as the starting point and never see a change.
      await new Promise((r) => setTimeout(r, 300));
      // Renewal: write the new pair (key first, like many ACME tools do).
      writeFileSync(live.keyFile, readFileSync(b.key));
      writeFileSync(live.certFile, readFileSync(b.cert));
      for (let i = 0; i < 60 && reloaded === 0; i++) await new Promise((r) => setTimeout(r, 50));
      stop();
      expect(reloaded).toBeGreaterThanOrEqual(1);
      expect(await peerCn(port)).toBe('second');

      await app.close();
      await db.destroy();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('redirects plain HTTP on the HTTPS port to https:// (308) and sends HSTS', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'romme-tls-'));
    const db = createDb('postgres://nobody:none@127.0.0.1:1/none');
    const app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: readTls({ certFile: makeCert(dir, 'r').cert, keyFile: join(dir, 'r.key'), pollIntervalMs: 50 }) });
    try {
      await app.listen({ host: '127.0.0.1', port: 0 });
      const port = (app.server.address() as { port: number }).port;
      const { request } = await import('node:http');
      const plain = (path: string, host?: string) =>
        new Promise<{ status: number; location?: string; body: string }>((resolve, reject) => {
          const req = request({ host: '127.0.0.1', port, path, headers: host === undefined ? {} : { host } }, (res) => {
            let body = '';
            res.on('data', (c) => (body += c));
            res.on('end', () => resolve({ status: res.statusCode!, location: res.headers.location, body }));
          });
          req.on('error', reject);
          req.end();
        });
      const r = await plain('/api/v1/info?x=1', `romme.example.de:${port}`);
      expect(r.status).toBe(308);
      expect(r.location).toBe(`https://romme.example.de:${port}/api/v1/info?x=1`);
      expect(r.body).not.toContain('romme-server'); // no API answer without TLS
      expect((await plain('/', 'evil.example/x')).status).toBe(400);

      // HTTPS still works on the same port and sends HSTS.
      const { request: httpsRequest } = await import('node:https');
      const res = await new Promise<{ status: number; hsts?: string; body: string }>((resolve, reject) => {
        const req = httpsRequest({ host: '127.0.0.1', port, path: '/api/v1/info', rejectUnauthorized: false }, (r2) => {
          let body = '';
          r2.on('data', (c) => (body += c));
          r2.on('end', () => resolve({ status: r2.statusCode!, hsts: r2.headers['strict-transport-security'] as string, body }));
        });
        req.on('error', reject);
        req.end();
      });
      expect(res.status).toBe(200);
      expect(res.body).toContain('romme-server');
      expect(res.hsts).toBe('max-age=15552000');
    } finally {
      await app.close();
      await db.destroy();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('can switch HSTS off', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'romme-tls-'));
    makeCert(dir, 'h');
    const db = createDb('postgres://nobody:none@127.0.0.1:1/none');
    const app = buildApp({
      config: { registration: 'open', logLevel: 'silent', hsts: false },
      db,
      tls: readTls({ certFile: join(dir, 'h.crt'), keyFile: join(dir, 'h.key'), pollIntervalMs: 50 }),
    });
    try {
      const res = await app.inject('/api/v1/info');
      expect(res.headers['strict-transport-security']).toBeUndefined();
      expect(loadConfig({ ...base, ROMME_TLS_CERT_FILE: '/c', ROMME_TLS_KEY_FILE: '/k' }).hsts).toBe(true);
      expect(loadConfig({ ...base, ROMME_TLS_CERT_FILE: '/c', ROMME_TLS_KEY_FILE: '/k', ROMME_HSTS: 'false' }).hsts).toBe(false);
    } finally {
      await app.close();
      await db.destroy();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('rejects a key that does not match the certificate', () => {
    const dir = mkdtempSync(join(tmpdir(), 'romme-tls-'));
    try {
      const a = makeCert(dir, 'one');
      const b = makeCert(dir, 'two');
      expect(() => readTls({ certFile: a.cert, keyFile: b.key, pollIntervalMs: 50 })).toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('CORS', () => {
  it('lets the app call the API from its own origin (bearer token, no cookies)', async () => {
    const db = createDb('postgres://nobody:none@127.0.0.1:1/none');
    const app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null });
    const pre = await app.inject({
      method: 'OPTIONS',
      url: '/api/v1/me',
      headers: {
        origin: 'https://localhost',
        'access-control-request-method': 'GET',
        'access-control-request-headers': 'authorization',
      },
    });
    expect(pre.statusCode).toBe(204);
    expect(pre.headers['access-control-allow-origin']).toBe('*');
    expect(String(pre.headers['access-control-allow-headers'])).toContain('authorization');
    expect(pre.headers['access-control-allow-credentials']).toBeUndefined();
    await app.close();
    await db.destroy();
  });
});

describe('web app (PWA) at /', () => {
  it('serves the built app with cache and security headers, API stays JSON', async () => {
    const { mkdtempSync, mkdirSync, writeFileSync: w, rmSync: rm } = await import('node:fs');
    const dir = mkdtempSync(join(tmpdir(), 'romme-web-'));
    mkdirSync(join(dir, 'assets'));
    w(join(dir, 'index.html'), '<!doctype html><title>Rommé</title>');
    w(join(dir, 'sw.js'), '// sw');
    w(join(dir, 'assets', 'app-abc.js'), 'console.log(1)');
    const db = createDb('postgres://nobody:none@127.0.0.1:1/none');
    const app = buildApp({ config: { registration: 'open', logLevel: 'silent', webDir: dir }, db, tls: null });
    const index = await app.inject('/');
    expect(index.statusCode).toBe(200);
    expect(index.body).toContain('Rommé');
    expect(index.headers['cache-control']).toBe('no-cache');
    expect(String(index.headers['content-security-policy'])).toContain("frame-ancestors 'none'");
    expect((await app.inject('/sw.js')).headers['cache-control']).toBe('no-cache');
    expect((await app.inject('/assets/app-abc.js')).headers['cache-control']).toContain('immutable');
    expect((await app.inject('/../package.json')).statusCode).toBe(404);
    const info = await app.inject('/api/v1/info');
    expect(info.json().name).toBe('romme-server');
    expect((await app.inject('/api/v1/nope')).json()).toEqual({ error: 'not_found' });
    await app.close();
    await db.destroy();
    rm(dir, { recursive: true, force: true });
  });

  it('serves the background music with CORS, together with the web app', async () => {
    const { mkdtempSync, writeFileSync: w, rmSync: rm } = await import('node:fs');
    const web = mkdtempSync(join(tmpdir(), 'romme-web-'));
    w(join(web, 'index.html'), '<!doctype html><title>Rommé</title>');
    const dir = mkdtempSync(join(tmpdir(), 'romme-music-'));
    w(join(dir, 'manifest.json'), JSON.stringify({ license: 'CC BY 4.0', tracks: [] }));
    w(join(dir, 'a--b.mp3'), 'ID3');
    const db = createDb('postgres://nobody:none@127.0.0.1:1/none');
    const app = buildApp({ config: { registration: 'open', logLevel: 'silent', webDir: web, musicDir: dir }, db, tls: null });
    const m = await app.inject({ url: '/music/manifest.json', headers: { origin: 'https://localhost' } });
    expect(m.statusCode).toBe(200);
    expect(m.json().license).toBe('CC BY 4.0');
    expect(m.headers['access-control-allow-origin']).toBe('*');
    expect((await app.inject('/music/a--b.mp3')).statusCode).toBe(200);
    expect((await app.inject('/music/../index.html')).body).not.toContain('ID3');
    expect(String((await app.inject('/')).headers['content-security-policy'])).toContain("media-src 'self' blob:");
    await app.close();
    await db.destroy();
    rm(web, { recursive: true, force: true });
    rm(dir, { recursive: true, force: true });
  });

  it('serves only the API when no web build is configured', async () => {
    const db = createDb('postgres://nobody:none@127.0.0.1:1/none');
    const app = buildApp({ config: { registration: 'open', logLevel: 'silent' }, db, tls: null });
    expect((await app.inject('/')).statusCode).toBe(404);
    await app.close();
    await db.destroy();
  });
});
