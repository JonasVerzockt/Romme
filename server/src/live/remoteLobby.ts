// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Lobby across servers (crossplay stage 2, 3.6.0): while someone looks at the lobby, this server
 * asks its partner servers (trusted, protocol 2) for their public tables every 15 seconds
 * (POST /federation/v1/lobby, signed). The app only ever talks to its home server for the list.
 */
import type { LobbyTable } from '@romme/api';
import type { Federation } from '../federation';

export const REMOTE_LOBBY_MS = 15_000;
/** Tables of a partner that stopped answering are dropped after this long. */
const STALE_MS = 60_000;
/** At most this many tables per partner (protects the lobby from a misbehaving server). */
const MAX_PER_SERVER = 100;

/** A public table of a partner server, with the players seated (their ids on that server). */
export interface RemoteLobbyTable {
  server: string;
  entry: LobbyTable;
  seats: string[];
}

/** What a server answers on /federation/v1/lobby. */
export interface LobbyAnswer {
  tables: { entry: LobbyTable; seats: string[] }[];
}

export class RemoteLobby {
  private readonly data = new Map<string, { tables: RemoteLobbyTable[]; at: number }>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private busy = false;

  constructor(
    private readonly federation: () => Promise<Federation | null>,
    /** True while someone looks at the lobby. */
    private readonly wanted: () => boolean,
    /** The remote part of the lobby changed. */
    private readonly changed: () => void,
  ) {}

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.refresh(), REMOTE_LOBBY_MS);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Someone opened the lobby: fetch now if the data is old. */
  poke(): void {
    const newest = Math.max(0, ...[...this.data.values()].map((d) => d.at));
    if (Date.now() - newest > REMOTE_LOBBY_MS) void this.refresh();
  }

  tables(): RemoteLobbyTable[] {
    const now = Date.now();
    return [...this.data.values()].filter((d) => now - d.at < STALE_MS).flatMap((d) => d.tables);
  }

  async refresh(): Promise<void> {
    if (this.busy || !this.wanted()) return;
    this.busy = true;
    try {
      const fed = await this.federation();
      if (!fed) return;
      const partners = await fed.crossPartners();
      let changed = false;
      for (const server of [...this.data.keys()]) {
        if (!partners.includes(server)) {
          this.data.delete(server);
          changed = true;
        }
      }
      await Promise.all(
        partners.map(async (server) => {
          try {
            const answer = await fed.call<LobbyAnswer>(server, '/federation/v1/lobby', {});
            const tables = sanitize(server, answer);
            const before = JSON.stringify(this.data.get(server)?.tables ?? []);
            this.data.set(server, { tables, at: Date.now() });
            if (JSON.stringify(tables) !== before) changed = true;
          } catch {
            // Unreachable for now: keep the last list until it is stale.
          }
        }),
      );
      if (changed) this.changed();
    } finally {
      this.busy = false;
    }
  }
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Only well-formed entries, with the fields the app shows; the server tag is set here. */
export function sanitize(server: string, answer: LobbyAnswer | null): RemoteLobbyTable[] {
  if (!answer || !Array.isArray(answer.tables)) return [];
  const out: RemoteLobbyTable[] = [];
  for (const t of answer.tables.slice(0, MAX_PER_SERVER)) {
    const e = t?.entry as Partial<LobbyTable> | undefined;
    if (!e || typeof e.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(e.id)) continue;
    const seats = Array.isArray(t.seats) ? t.seats.filter((s): s is string => typeof s === 'string').slice(0, 6) : [];
    const options: Record<string, boolean | number> = {};
    for (const [k, v] of Object.entries(e.options ?? {}).slice(0, 40)) {
      if (typeof v === 'boolean' || typeof v === 'number') options[k.slice(0, 40)] = v;
    }
    out.push({
      server,
      seats,
      entry: {
        id: e.id,
        hostName: str(e.hostName, 40),
        hostRole: 'user', // a partner's owner is no owner here
        players: Math.max(0, Math.min(6, num(e.players) ?? 0)),
        maxPlayers: Math.max(2, Math.min(6, num(e.maxPlayers) ?? 6)),
        list: e.list === 'robber' ? 'robber' : 'standard',
        timerSeconds: num(e.timerSeconds) ?? 60,
        options,
        autoStart: num(e.autoStart),
        mode: e.mode === 'slow' ? 'slow' : 'live',
        turnHours: num(e.turnHours),
        // Value limits do not apply to guests from other servers ("not rated").
        minValue: null,
        maxValue: null,
        avgValue: num(e.avgValue),
        createdAt: str(e.createdAt, 40) || new Date(0).toISOString(),
        server,
        ...(e.hostLeaver === true ? { hostLeaver: true } : {}),
      },
    });
  }
  return out;
}
