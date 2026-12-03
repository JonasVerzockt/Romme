/**
 * The public server list (servers.json in the repository), fetched by the app itself only on the
 * start screen while no server is chosen yet (3.6.0). Each entry's key is checked against the
 * server's /.well-known/romme before it is offered as verified.
 */
export const PUBLIC_LIST_URL = 'https://raw.githubusercontent.com/JonasVerzockt/Romme/main/servers.json';

export interface PublicServer {
  name: string;
  url: string;
  fingerprint: string;
  language?: string;
  region?: string;
  contact?: string;
  privacy?: string;
}

const text = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : undefined);

/** Well-formed https entries of the list (empty when GitHub cannot be reached). */
export async function fetchPublicServers(fetchFn: typeof fetch = fetch): Promise<PublicServer[]> {
  try {
    const res = await fetchFn(PUBLIC_LIST_URL, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    return parsePublicServers(await res.json());
  } catch {
    return [];
  }
}

export function parsePublicServers(data: unknown): PublicServer[] {
  const list = (data as { servers?: unknown })?.servers;
  if (!Array.isArray(list)) return [];
  const out: PublicServer[] = [];
  for (const e of list.slice(0, 200) as Record<string, unknown>[]) {
    const url = text(e?.url, 300);
    const name = text(e?.name, 80);
    const fingerprint = text(e?.fingerprint, 100);
    if (!url || !name || !fingerprint) continue;
    try {
      if (new URL(url).protocol !== 'https:') continue;
    } catch {
      continue;
    }
    out.push({
      name,
      url: url.replace(/\/$/, ''),
      fingerprint,
      language: text(e.language, 20),
      region: text(e.region, 40),
      contact: text(e.contact),
      privacy: text(e.privacy, 300),
    });
  }
  return out;
}

/** Whether the server publishes the key the list names. */
export async function verifyServer(s: PublicServer, fetchFn: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await fetchFn(`${s.url}/.well-known/romme`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return false;
    const info = (await res.json()) as { fingerprint?: unknown };
    return info.fingerprint === s.fingerprint;
  } catch {
    return false;
  }
}
