/**
 * Update check against the project's GitHub releases.
 *
 * Channels (same rule as the server image):
 * - stable: newest release that is not a pre-release; while there is none
 *   yet, the newest beta.
 * - beta: newest release of any kind.
 * Releases are pre-releases ("Beta") when their tag is not on main.
 */

export interface ReleaseAsset {
  name: string;
  url: string;
  size: number;
}

export interface Release {
  version: string;
  tag: string;
  prerelease: boolean;
  publishedAt: string;
  pageUrl: string;
  assets: ReleaseAsset[];
}

export type Channel = 'stable' | 'beta';

const VERSION_TAG = /^v(\d+)\.(\d+)\.(\d+)$/;

/** Compares "1.2.10" and "1.3.0" numerically: < 0, 0 or > 0. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** Turns the GitHub REST "list releases" answer into releases (ignores drafts and non-version tags). */
export function parseGithubReleases(json: unknown): Release[] {
  if (!Array.isArray(json)) return [];
  const out: Release[] = [];
  for (const r of json as Record<string, unknown>[]) {
    const tag = String(r.tag_name ?? '');
    const m = VERSION_TAG.exec(tag);
    if (!m || r.draft) continue;
    const assets = Array.isArray(r.assets) ? (r.assets as Record<string, unknown>[]) : [];
    out.push({
      version: `${m[1]}.${m[2]}.${m[3]}`,
      tag,
      prerelease: Boolean(r.prerelease),
      publishedAt: String(r.published_at ?? ''),
      pageUrl: String(r.html_url ?? ''),
      assets: assets.map((a) => ({
        name: String(a.name ?? ''),
        url: String(a.browser_download_url ?? ''),
        size: Number(a.size ?? 0),
      })),
    });
  }
  return out.sort((x, y) => compareVersions(y.version, x.version));
}

/** Newest release for the channel (see module comment), or null. */
export function latestFor(releases: Release[], channel: Channel): Release | null {
  const sorted = [...releases].sort((x, y) => compareVersions(y.version, x.version));
  if (channel === 'beta') return sorted[0] ?? null;
  return sorted.find((r) => !r.prerelease) ?? sorted[0] ?? null;
}

export interface AvailableUpdate {
  release: Release;
  /** Download for this platform, if the release has one. */
  asset: ReleaseAsset | null;
}

/** Returns the update for `currentVersion`, or null if it is up to date. */
export function findUpdate(
  releases: Release[],
  currentVersion: string,
  channel: Channel,
  assetPattern: RegExp,
): AvailableUpdate | null {
  const latest = latestFor(releases, channel);
  if (!latest || compareVersions(latest.version, currentVersion) <= 0) return null;
  return { release: latest, asset: latest.assets.find((a) => assetPattern.test(a.name)) ?? null };
}

export const RELEASES_API = 'https://api.github.com/repos/JonasVerzockt/Romme/releases?per_page=30';

/** Fetches releases from the GitHub REST API (allowed from browsers via CORS). */
export async function fetchReleases(fetchFn: typeof fetch = fetch, url = RELEASES_API): Promise<Release[]> {
  const res = await fetchFn(url, { headers: { accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error(`release list: HTTP ${res.status}`);
  return parseGithubReleases(await res.json());
}

/** At most one automatic check per day. */
export const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

export function isCheckDue(lastCheck: string | undefined, now = Date.now()): boolean {
  if (!lastCheck) return true;
  const t = Date.parse(lastCheck);
  return !Number.isFinite(t) || now - t >= CHECK_INTERVAL_MS;
}
