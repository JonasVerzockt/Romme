import { describe, expect, it } from 'vitest';
import { compareVersions, fetchReleases, findUpdate, isCheckDue, latestFor, parseGithubReleases } from './index';

const gh = (tag: string, prerelease: boolean, assets: string[] = [], draft = false) => ({
  tag_name: tag,
  prerelease,
  draft,
  published_at: '2026-11-29T00:00:00Z',
  html_url: `https://github.com/x/y/releases/tag/${tag}`,
  assets: assets.map((n) => ({ name: n, browser_download_url: `https://dl/${tag}/${n}`, size: 1 })),
});

describe('versions', () => {
  it('compares numerically', () => {
    expect(compareVersions('1.2.10', '1.3.0')).toBeLessThan(0);
    expect(compareVersions('1.10.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareVersions('1.2.1', '1.2.1')).toBe(0);
  });
});

describe('channels', () => {
  const betasOnly = parseGithubReleases([gh('v1.2.1', true), gh('v1.3.0', true), gh('v1.2.0', true)]);
  const mixed = parseGithubReleases([gh('v1.4.0', true), gh('v1.3.0', false), gh('v1.2.0', false), gh('updates', true), gh('v9.9.9', false, [], true)]);

  it('ignores drafts and non-version tags, sorts newest first', () => {
    expect(mixed.map((r) => r.version)).toEqual(['1.4.0', '1.3.0', '1.2.0']);
  });

  it('stable falls back to the newest beta while no stable release exists', () => {
    expect(latestFor(betasOnly, 'stable')?.version).toBe('1.3.0');
  });

  it('stable takes the newest non-prerelease once one exists; beta takes the newest of all', () => {
    expect(latestFor(mixed, 'stable')?.version).toBe('1.3.0');
    expect(latestFor(mixed, 'beta')?.version).toBe('1.4.0');
  });
});

describe('findUpdate', () => {
  const releases = parseGithubReleases([gh('v1.3.0', true, ['Romme-1.3.0.apk', 'SHA256SUMS.txt'])]);

  it('finds a newer version with the matching download', () => {
    const u = findUpdate(releases, '1.2.1', 'stable', /\.apk$/);
    expect(u?.release.version).toBe('1.3.0');
    expect(u?.asset?.url).toBe('https://dl/v1.3.0/Romme-1.3.0.apk');
  });

  it('reports nothing when up to date or newer', () => {
    expect(findUpdate(releases, '1.3.0', 'stable', /\.apk$/)).toBeNull();
    expect(findUpdate(releases, '1.4.0', 'beta', /\.apk$/)).toBeNull();
  });
});

describe('fetching and timing', () => {
  it('fetches from the GitHub API', async () => {
    const fake = (async () => new Response(JSON.stringify([gh('v1.3.0', false)]), { status: 200 })) as typeof fetch;
    expect((await fetchReleases(fake)).map((r) => r.version)).toEqual(['1.3.0']);
    const down = (async () => new Response('x', { status: 403 })) as typeof fetch;
    await expect(fetchReleases(down)).rejects.toThrow('403');
  });

  it('gives up when the network hangs', async () => {
    const hang = ((_u: string, init?: RequestInit) =>
      new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))))) as typeof fetch;
    await expect(fetchReleases(hang, 'https://x', 50)).rejects.toThrow('aborted');
  });

  it('checks at most once a day', () => {
    const now = Date.parse('2026-11-29T12:00:00Z');
    expect(isCheckDue(undefined, now)).toBe(true);
    expect(isCheckDue('2026-11-29T00:00:00Z', now)).toBe(false);
    expect(isCheckDue('2026-11-28T11:00:00Z', now)).toBe(true);
  });
});
