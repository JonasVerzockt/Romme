// SPDX-License-Identifier: AGPL-3.0-only
import { createPrivateKey, generateKeyPairSync } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, migrateToLatest } from './db';
import { Federation, FEDERATION_PROTOCOL, fingerprintOf, issuePass, loadIdentity, splitAccount, type Identity } from './federation';

const TEST_DB = process.env.ROMME_TEST_DATABASE_URL;

function identity(server: string): Identity {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const raw = publicKey.export({ format: 'jwk' }).x!;
  return { server, publicKey: raw, fingerprint: fingerprintOf(raw), privateKey: createPrivateKey(privateKey.export({ format: 'pem', type: 'pkcs8' })) };
}

describe.skipIf(!TEST_DB)('crossplay: keys, passes, signed requests, trust (3.6)', () => {
  const db = createDb(TEST_DB ?? '');
  const A = identity('a.test:7843');
  const B = identity('b.test:7843');
  const C = identity('c.test');
  const wellKnown = (id: Identity) => ({
    software: 'romme-server',
    version: '3.5.0',
    protocol: FEDERATION_PROTOCOL,
    server: id.server,
    publicKey: id.publicKey,
    fingerprint: id.fingerprint,
  });
  const list = { servers: [{ name: 'C', url: 'https://c.test', fingerprint: C.fingerprint }] };
  const fakeFetch = async (url: string) => {
    const host = new URL(url).host;
    if (url.endsWith('servers.json')) return new Response(JSON.stringify(list));
    const id = [A, B, C].find((i) => i.server === host);
    return id ? new Response(JSON.stringify(wellKnown(id))) : new Response('no', { status: 404 });
  };
  const listUrl = 'https://list.test/servers.json';

  beforeAll(async () => {
    await sql`drop schema public cascade; create schema public`.execute(db);
    await migrateToLatest(db);
    // A and B are partners of each other (one shared test database: both rows are seen by both).
    await db.insertInto('trusted_servers').values([{ server: A.server }, { server: B.server }]).execute();
  });
  afterAll(async () => {
    await db.destroy();
  });

  it('a server keeps its key pair; the fingerprint is stable', async () => {
    const first = await loadIdentity(db, 'https://romme.example.de:7843');
    const again = await loadIdentity(db, 'https://romme.example.de:7843');
    expect(first.server).toBe('romme.example.de:7843');
    expect(again.publicKey).toBe(first.publicKey);
    expect(first.fingerprint).toMatch(/^([0-9a-f]{4}:){15}[0-9a-f]{4}$/);
  });

  it('a pass from a partner works once; wrong audience, expiry and strangers are refused', async () => {
    const atB = new Federation(db, B, { trustPublicList: false, fetch: fakeFetch, listUrl });
    const pass = issuePass(A, B.server, 'anna-konto-11', 'Anna');
    const ok = await atB.verifyPass(pass);
    expect(ok).toMatchObject({ iss: A.server, sub: 'anna-konto-11', name: 'Anna' });
    await expect(atB.verifyPass(pass)).rejects.toThrow('pass_invalid'); // used twice
    await expect(atB.verifyPass(issuePass(A, 'other.test', 'x', 'X'))).rejects.toThrow('pass_invalid');
    await expect(atB.verifyPass(issuePass(A, B.server, 'x', 'X', Date.now() - 6 * 60_000))).rejects.toThrow('pass_invalid');
    // Signed with another key than A publishes.
    const fake = { ...identity(A.server) };
    await expect(atB.verifyPass(issuePass(fake, B.server, 'x', 'X'))).rejects.toThrow('pass_invalid');
    // C is not a partner, and the public list is not trusted.
    await expect(atB.verifyPass(issuePass(C, B.server, 'x', 'X'))).rejects.toThrow('not_trusted');
  });

  it('with "trust the public list", listed servers with a matching key are trusted', async () => {
    const atB = new Federation(db, B, { trustPublicList: true, fetch: fakeFetch, listUrl });
    expect(await atB.isTrusted(C.server)).toBe(true);
    expect((await atB.verifyPass(issuePass(C, B.server, 'cem', 'Cem'))).iss).toBe('c.test');
    // A listed server whose key does not match the list is not trusted.
    const C2 = identity('c.test');
    const swapped = new Federation(db, B, {
      trustPublicList: true,
      listUrl,
      fetch: async (url) => (url.endsWith('servers.json') ? new Response(JSON.stringify(list)) : new Response(JSON.stringify(wellKnown(C2)))),
    });
    expect(await swapped.isTrusted('c.test')).toBe(false);
  });

  it('signed requests (RFC 9421 + Content-Digest) verify; any change breaks them', async () => {
    const atA = new Federation(db, A, { trustPublicList: false, fetch: fakeFetch, listUrl });
    const atB = new Federation(db, B, { trustPublicList: false, fetch: fakeFetch, listUrl });
    const url = `https://${B.server}/federation/v1/game-result`;
    const body = JSON.stringify({ hello: 'world' });
    const headers = atA.signRequest('POST', url, body);
    expect(await atB.verifyRequest('POST', url, headers, body)).toBe(A.server);
    await expect(atB.verifyRequest('POST', url, headers, body.replace('world', 'welt'))).rejects.toThrow('signature_invalid');
    await expect(atB.verifyRequest('POST', url.replace('result', 'other'), headers, body)).rejects.toThrow('signature_invalid');
    const old = atA.signRequest('POST', url, body, Date.now() - 10 * 60_000);
    await expect(atB.verifyRequest('POST', url, old, body)).rejects.toThrow('signature_invalid');
  });

  it('remote accounts are "id@server"', () => {
    expect(splitAccount('anna-konto-11@a.test:7843')).toEqual(['anna-konto-11', 'a.test:7843']);
    expect(splitAccount('anna-konto-11')).toEqual(['anna-konto-11', null]);
  });
});
