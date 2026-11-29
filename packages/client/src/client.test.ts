import { describe, expect, it } from 'vitest';
import { ApiError, normalizeServerUrl, RommeClient } from './index';

describe('normalizeServerUrl', () => {
  it('adds https and keeps the port', () => {
    expect(normalizeServerUrl(' romme.example.de:7843 ')).toBe('https://romme.example.de:7843');
    expect(normalizeServerUrl('https://romme.example.de:7843/')).toBe('https://romme.example.de:7843');
  });

  it('allows plain http only for localhost', () => {
    expect(normalizeServerUrl('http://localhost:7843')).toBe('http://localhost:7843');
    expect(() => normalizeServerUrl('http://romme.example.de')).toThrow(ApiError);
  });

  it('rejects nonsense', () => {
    expect(() => normalizeServerUrl('')).toThrow(ApiError);
    expect(() => normalizeServerUrl('https://user:pw@host')).toThrow(ApiError);
  });
});

function fakeFetch(status: number, body: unknown, seen: Request[] = []): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.push(new Request(input, init));
    return new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
}

describe('RommeClient', () => {
  it('sends JSON and validates responses', async () => {
    const seen: Request[] = [];
    const c = new RommeClient({
      baseUrl: 'romme.example.de:7843',
      fetch: fakeFetch(200, { session: { token: 't', expiresAt: '2027-01-01T00:00:00.000Z' } }, seen),
    });
    const r = await c.login({ accountId: 'bako-tiru-57', password: 'x' });
    expect(r.session.token).toBe('t');
    expect(seen[0]!.url).toBe('https://romme.example.de:7843/api/v1/auth/login');
    expect(seen[0]!.method).toBe('POST');
  });

  it('sends the bearer token for account calls', async () => {
    const seen: Request[] = [];
    const c = new RommeClient({
      baseUrl: 'https://s.example',
      token: 'abc',
      fetch: fakeFetch(200, { accountId: 'bako-tiru-57', displayName: 'Anna', createdAt: 'x' }, seen),
    });
    await c.me();
    expect(seen[0]!.headers.get('authorization')).toBe('Bearer abc');
  });

  it('sends the app version when given', async () => {
    const seen: Request[] = [];
    const info = { name: 'romme-server', version: '1.6.0', apiVersion: 1, registration: 'open' };
    await new RommeClient({ baseUrl: 'https://s.example', appVersion: '1.6.0', fetch: fakeFetch(200, info, seen) }).info();
    await new RommeClient({ baseUrl: 'https://s.example', fetch: fakeFetch(200, info, seen) }).info();
    expect(seen[0]!.headers.get('x-romme-app-version')).toBe('1.6.0');
    expect(seen[1]!.headers.get('x-romme-app-version')).toBeNull();
  });

  it('turns server errors into ApiError with code', async () => {
    const c = new RommeClient({ baseUrl: 'https://s.example', fetch: fakeFetch(401, { error: 'invalid_credentials' }) });
    await expect(c.login({ accountId: 'bako-tiru-57', password: 'x' })).rejects.toMatchObject({
      code: 'invalid_credentials',
      status: 401,
    });
  });

  it('reports network failures and unexpected answers', async () => {
    const down = new RommeClient({
      baseUrl: 'https://s.example',
      fetch: (async () => {
        throw new TypeError('failed');
      }) as typeof fetch,
    });
    await expect(down.info()).rejects.toMatchObject({ code: 'network' });
    const odd = new RommeClient({ baseUrl: 'https://s.example', fetch: fakeFetch(200, { hello: 1 }) });
    await expect(odd.info()).rejects.toMatchObject({ code: 'unexpected_response' });
  });

  it('sends DELETE with a JSON body for account deletion', async () => {
    const seen: Request[] = [];
    const c = new RommeClient({ baseUrl: 'https://s.example', token: 't', fetch: fakeFetch(204, null, seen) });
    await c.deleteAccount({ password: 'x' });
    expect(seen[0]!.method).toBe('DELETE');
    expect(await seen[0]!.json()).toEqual({ password: 'x' });
  });

  it('needs a token for account calls', async () => {
    const c = new RommeClient({ baseUrl: 'https://s.example', fetch: fakeFetch(200, {}) });
    await expect(c.me()).rejects.toMatchObject({ code: 'unauthorized' });
  });
});
