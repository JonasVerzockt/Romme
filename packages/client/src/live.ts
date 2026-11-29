/**
 * Online play (phase 3.1): the WebSocket connection to /api/v1/live.
 * Signs in with the first message (never a token in the address), reconnects
 * by itself after a dropout and reopens the tables the user sits at.
 */
import { LIVE_PATH, type LiveClientMessage } from '@romme/api';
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
  | { t: 'pings'; tableId: string; pings: Record<string, number | null> };

export interface LiveOptions {
  serverUrl: string;
  token: string;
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
      ws.send(JSON.stringify({ t: 'auth', token: this.opts.token, appVersion: this.opts.appVersion }));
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
      }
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

  send(m: LiveClientMessage): boolean {
    if (m.t === 'open' || m.t === 'join') {
      if (m.t === 'open') this.openTables.add(m.tableId);
    }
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
