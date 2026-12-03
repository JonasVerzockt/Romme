import { describe, expect, it } from 'vitest';
import { parsePublicServers, verifyServer } from './publicServers';

describe('public server list on the start screen (3.6.0)', () => {
  it('keeps only complete https entries', () => {
    const list = parsePublicServers({
      servers: [
        { name: 'A', url: 'https://a.example/', fingerprint: 'ab:cd', region: 'DE' },
        { name: 'B', url: 'http://b.example', fingerprint: 'x' },
        { name: 'C', url: 'https://c.example' },
        'nonsense',
      ],
    });
    expect(list).toEqual([{ name: 'A', url: 'https://a.example', fingerprint: 'ab:cd', region: 'DE', language: undefined, contact: undefined, privacy: undefined }]);
    expect(parsePublicServers(null)).toEqual([]);
  });

  it('checks the key of a listed server', async () => {
    const s = { name: 'A', url: 'https://a.example', fingerprint: 'ab:cd' };
    const answer = (fp: string) => (async () => new Response(JSON.stringify({ fingerprint: fp }))) as unknown as typeof fetch;
    expect(await verifyServer(s, answer('ab:cd'))).toBe(true);
    expect(await verifyServer(s, answer('ff:ff'))).toBe(false);
  });
});
