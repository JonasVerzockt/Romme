// SPDX-License-Identifier: AGPL-3.0-only
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { createDb, migrateToLatest } from './db';

const TEST_DB = process.env.ROMME_TEST_DATABASE_URL;
const PW = 'ein langer sicherer satz';

describe.skipIf(!TEST_DB)('3.7: device sync (end-to-end encrypted items)', () => {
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
      session: { token: string };
    };
    return { authorization: `Bearer ${r.session.token}` };
  };
  const key = { salt: 'c2FsdHNhbHRzYWx0c2FsdA', iterations: 600000, check: 'Y2hlY2tjaGVja2NoZWNrY2hlY2s' };
  const item = (id: string, modified: number, data = 'AAAA', deleted = false) => ({ id: id.padEnd(22, 'x'), modified, deleted, data });

  it('starts once, exchanges items and keeps the newest change', async () => {
    const headers = await register('Sina');
    expect((await app.inject({ method: 'GET', url: '/api/v1/me/sync', headers })).statusCode).toBe(404);
    expect((await app.inject({ method: 'PUT', url: '/api/v1/me/sync', headers, payload: key })).statusCode).toBe(204);
    // A second device must use the same passphrase instead of starting again.
    const again = await app.inject({ method: 'PUT', url: '/api/v1/me/sync', headers, payload: { ...key, salt: 'YW5kZXJlc2FsemFuZGVyZXM' } });
    expect(again.statusCode).toBe(409);
    expect(again.json()).toEqual({ error: 'sync_exists' });
    expect((await app.inject({ method: 'GET', url: '/api/v1/me/sync', headers })).json()).toEqual(key);

    const push = (items: unknown[], salt = key.salt) => app.inject({ method: 'PUT', url: '/api/v1/me/sync/items', headers, payload: { salt, items } });
    const pull = (since: number, salt = key.salt) => app.inject({ method: 'GET', url: `/api/v1/me/sync/items?since=${since}&salt=${salt}`, headers });

    let res = await push([item('a', 100, 'AAAA'), item('b', 100, 'BBBB')]);
    expect(res.json()).toEqual({ accepted: ['a'.padEnd(22, 'x'), 'b'.padEnd(22, 'x')], newer: [] });
    const all = (await pull(0)).json() as { items: { id: string; seq: number; data: string }[]; next: number; more: boolean };
    expect(all.items.map((i) => i.data)).toEqual(['AAAA', 'BBBB']);
    expect(all.more).toBe(false);

    // An older change loses: the server answers with its newer one.
    res = await push([item('a', 50, 'OLD0')]);
    expect(res.json()).toMatchObject({ accepted: [], newer: [{ id: 'a'.padEnd(22, 'x'), modified: 100, data: 'AAAA' }] });
    // A newer one wins and comes after everything seen so far; deleting is a change too.
    res = await push([item('a', 200, 'NEW0'), item('b', 300, 'GONE', true)]);
    expect((res.json() as { accepted: string[] }).accepted).toHaveLength(2);
    const later = (await pull(all.next)).json() as { items: { data: string; deleted: boolean }[] };
    expect(later.items.map((i) => [i.data, i.deleted])).toEqual([
      ['NEW0', false],
      ['GONE', true],
    ]);

    // Another account sees nothing of it.
    const other = await register('Timo');
    expect((await app.inject({ method: 'GET', url: `/api/v1/me/sync/items?since=0&salt=${key.salt}`, headers: other })).statusCode).toBe(404);

    // The export holds the encrypted items.
    const exp = (await app.inject({ method: 'GET', url: '/api/v1/me/export', headers })).json() as { sync: { items: unknown[] } };
    expect(exp.sync.items).toHaveLength(2);
  });

  it('starting anew removes everything and stops devices with the old passphrase', async () => {
    const headers = await register('Uwe');
    await app.inject({ method: 'PUT', url: '/api/v1/me/sync', headers, payload: key });
    await app.inject({ method: 'PUT', url: '/api/v1/me/sync/items', headers, payload: { salt: key.salt, items: [item('c', 1)] } });
    expect((await app.inject({ method: 'DELETE', url: '/api/v1/me/sync', headers })).statusCode).toBe(204);
    const fresh = { ...key, salt: 'bmV1ZXNzYWx6bmV1ZXNzYWx6' };
    expect((await app.inject({ method: 'PUT', url: '/api/v1/me/sync', headers, payload: fresh })).statusCode).toBe(204);
    const old = await app.inject({ method: 'PUT', url: '/api/v1/me/sync/items', headers, payload: { salt: key.salt, items: [item('c', 2)] } });
    expect(old.statusCode).toBe(409);
    expect(old.json()).toEqual({ error: 'sync_reset' });
    const items = (await app.inject({ method: 'GET', url: `/api/v1/me/sync/items?since=0&salt=${fresh.salt}`, headers })).json() as { items: unknown[] };
    expect(items.items).toEqual([]);
  });

  it('needs a sign-in and checks the input', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v1/me/sync' })).statusCode).toBe(401);
    const headers = await register('Vera');
    await app.inject({ method: 'PUT', url: '/api/v1/me/sync', headers, payload: key });
    const bad = await app.inject({ method: 'PUT', url: '/api/v1/me/sync/items', headers, payload: { salt: key.salt, items: [{ id: 'kurz', modified: 1, deleted: false, data: 'x' }] } });
    expect(bad.statusCode).toBe(400);
  });
});
