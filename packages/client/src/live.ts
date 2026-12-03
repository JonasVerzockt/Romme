/**
 * Online play (phase 3.1): the WebSocket connection to /api/v1/live.
 * Signs in with the first message (never a token in the address), reconnects
 * by itself after a dropout and reopens the tables the user sits at.
 */
import { LIVE_PATH, type FriendStatus, type LiveClientMessage, type LobbyTable, type PartyState, type SearchState } from '@romme/api';
import { normalizeServerUrl } from './index';

export type LiveServerMessage =
  | { t: 'hello'; userId: string; displayName: string; tables: string[] }
  | { t: 'table'; table: Record<string, unknown> & { id: string } }
  | { t: 'quick'; tableId: string; from: string; key: string }
  | { t: 'error'; code: string; detail?: unknown; minAppVersion?: string }
  | { t: 'pong' }
  /** The server measures the round-trip time; the app answers with pong. */
  | { t: 'ping'; id: number }
  /** Own ping in ms (null until measured). */
  | { t: 'latency'; ms: number | null }
  /** Everyone's ping at a table (null: not measured / not connected). */
  | { t: 'pings'; tableId: string; pings: Record<string, number | null> }
  /** Public lobby (3.3): the open tables this user may join. */
  | { t: 'lobby'; tables: LobbyTable[] }
  /** The table is gone for this user (expired, or kicked from the waiting room). */
  | { t: 'closed'; tableId: string; reason: 'expired' | 'kicked' }
  /** Mutual friends' status (3.4). */
  | { t: 'friends'; list: FriendStatus[] }
  /** A friend invites this user to a table. */
  | { t: 'invited'; tableId: string; from: string; server?: string }
  /** Automatic search (3.5). */
  | { t: 'search'; state: SearchState }
  | { t: 'matched'; tableId: string; server?: string }
  | { t: 'party'; party: PartyState | null }
  | { t: 'partyInvited'; partyId: string; from: string };

export interface LiveOptions {
  serverUrl: string;
  /** Own account on this server … */
  token?: string;
  /** … or, for another server (crossplay, 3.6), a fresh pass from the home server for each (re)connect. */
  getPass?: () => Promise<string>;
  appVersion: string;
  onMessage: (m: LiveServerMessage) => void;
  onStatus?: (s: 'connecting' | 'online' | 'offline') => void;
  /** Tests: another WebSocket implementation. */
  WebSocketImpl?: typeof WebSocket;
}

export function liveUrl(serverUrl: string): string {
  const base = normalizeServerUrl(serverUrl);
  return base.replace(/^http/, 'ws') + LIVE_PATH;
}

export class LiveConnection {
  private ws: WebSocket | null = null;
  private closed = false;
  private retry = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private ping: ReturnType<typeof setInterval> | null = null;
  /** Tables to reopen after a reconnect. */
  readonly openTables = new Set<string>();

  constructor(private readonly opts: LiveOptions) {
    this.connect();
  }

  private connect() {
    const Impl = this.opts.WebSocketImpl ?? WebSocket;
    this.opts.onStatus?.('connecting');
    const ws = new Impl(liveUrl(this.opts.serverUrl));
    this.ws = ws;
    ws.addEventListener('open', () => {
      this.retry = 0;
      const auth = (credentials: { token?: string; pass?: string }) =>
        ws.send(
          JSON.stringify({
            t: 'auth',
            ...credentials,
            appVersion: this.opts.appVersion,
            // Night rest of leisurely games (3.4) in the player's own time zone.
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
        );
      if (this.opts.getPass) {
        // Passes are single-use: a new one for every connection.
        this.opts.getPass().then(
          (pass) => auth({ pass }),
          () => ws.close(),
        );
      } else {
        auth({ token: this.opts.token });
      }
      this.ping = setInterval(() => this.send({ t: 'ping' }), 25_000);
    });
    ws.addEventListener('message', (e) => {
      let m: LiveServerMessage;
      try {
        m = JSON.parse(String(e.data)) as LiveServerMessage;
      } catch {
        return;
      }
      if (m.t === 'ping') {
        this.send({ t: 'pong', id: m.id });
        return;
      }
      if (m.t === 'hello') {
        this.opts.onStatus?.('online');
        for (const id of new Set([...this.openTables, ...m.tables])) this.send({ t: 'open', tableId: id });
        if (this.lobby) this.send({ t: 'lobby', on: true });
        if (this.friends) this.send({ t: 'friends', on: true });
      }
      if (m.t === 'closed') this.openTables.delete(m.tableId);
      if (m.t === 'error' && (m.code === 'unauthorized' || m.code === 'app_outdated')) this.closed = true;
      this.opts.onMessage(m);
    });
    ws.addEventListener('close', () => {
      if (this.ping) clearInterval(this.ping);
      this.opts.onStatus?.('offline');
      if (this.closed) return;
      // Reconnect: 1 s, 2 s, 4 s … up to 15 s.
      const delay = Math.min(15_000, 1000 * 2 ** this.retry++);
      this.timer = setTimeout(() => this.connect(), delay);
    });
  }

  /** Lobby wanted (resent after a reconnect). */
  private lobby = false;
  /** Friends' status wanted (resent after a reconnect). */
  private friends = false;

  send(m: LiveClientMessage): boolean {
    if (m.t === 'open') this.openTables.add(m.tableId);
    if (m.t === 'leave') this.openTables.delete(m.tableId);
    if (m.t === 'lobby') this.lobby = m.on;
    if (m.t === 'friends') this.friends = m.on;
    if (this.ws?.readyState !== 1) return false;
    this.ws.send(JSON.stringify(m));
    return true;
  }

  close() {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.ping) clearInterval(this.ping);
    this.ws?.close();
  }
}
