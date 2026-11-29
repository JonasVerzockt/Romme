// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The online socket (phase 3.1) at /api/v1/live. The first message must be
 * {t:'auth', token} – never a token in the address (addresses end up in logs).
 * After that the app sends moves; the server answers every change with each
 * player's own view of the table.
 */
import { LIVE_PATH, LIVE_PING_INTERVAL_MS, LiveClientMessage } from '@romme/api';
import { play } from '@romme/core';
import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import type { WebSocket } from 'ws';
import { isAppTooOld, VERSION_WITHOUT_HEADER } from '../compat';
import type { Database } from '../db';
import { storeGame } from '../games';
import { rateOnlineGame } from '../ranking';
import { resolveSession } from '../sessions';
import { LiveFailure, TableManager, type Table } from './tables';

interface Client {
  socket: WebSocket;
  userId: string | null;
  name: string;
  tables: Set<string>;
  /** Message timestamps of the last second (flood protection). */
  recent: number[];
  /** Outstanding ping from the server. */
  probe: { id: number; at: number } | null;
  /** Last measured round-trip time in ms. */
  rtt: number | null;
}

export interface LiveOptions {
  db: Kysely<Database>;
  minAppVersion: string;
  /** Tests: run timers by hand. */
  manualTick?: boolean;
  /** Tests: a shorter ping interval. */
  pingIntervalMs?: number;
}

export async function liveRoutes(
  app: FastifyInstance,
  { db, minAppVersion, manualTick = false, pingIntervalMs = LIVE_PING_INTERVAL_MS }: LiveOptions,
) {
  const clients = new Set<Client>();
  const send = (c: Client, msg: unknown) => {
    if (c.socket.readyState === c.socket.OPEN) c.socket.send(JSON.stringify(msg));
  };
  const broadcast = (table: Table) => {
    for (const c of clients) {
      if (c.userId && c.tables.has(table.id)) send(c, { t: 'table', table: manager.view(table, c.userId) });
    }
  };
  const manager: TableManager = new TableManager({
    changed: broadcast,
    finished: (table, game) => {
      const summary = play.summarizeGame(game);
      if (!summary) return;
      const accounts = table.seats.map((s) => s.userId);
      storeGame(db, summary, accounts, null)
        // Rankings (3.2): only the placing counts; whoever left is last (playStandings puts them there).
        .then(() =>
          rateOnlineGame(db, {
            gameId: summary.gameId,
            finishedAt: new Date(summary.finishedAt),
            options: game.options,
            players: summary.players.filter((p) => p.accountId).map((p) => ({ userId: p.accountId!, place: p.place })),
          }),
        )
        .catch((err) => app.log.warn({ err }, 'Storing or rating an online game failed'));
    },
    quick: (table, from, key) => {
      for (const c of clients) if (c.tables.has(table.id)) send(c, { t: 'quick', tableId: table.id, from, key });
    },
  });
  app.decorate('liveTables', manager);

  const timer = manualTick ? null : setInterval(() => manager.tick(Date.now()), 1000);
  timer?.unref();

  // Ping: the server measures every connection and shows each table everyone's ping.
  let probeId = 0;
  const measure = () => {
    const now = Date.now();
    const tables = new Set<string>();
    for (const c of clients) {
      if (!c.userId) continue;
      c.probe = { id: ++probeId, at: now };
      send(c, { t: 'ping', id: c.probe.id });
      send(c, { t: 'latency', ms: c.rtt });
      for (const id of c.tables) tables.add(id);
    }
    for (const id of tables) {
      const table = manager.get(id);
      if (!table) continue;
      const pings: Record<string, number | null> = {};
      for (const s of table.seats) {
        const own = [...clients].filter((c) => c.userId === s.userId && c.rtt !== null).map((c) => c.rtt!);
        pings[s.userId] = own.length ? Math.min(...own) : null;
      }
      for (const c of clients) if (c.tables.has(id)) send(c, { t: 'pings', tableId: id, pings });
    }
  };
  const pinger = setInterval(measure, pingIntervalMs);
  pinger.unref();

  app.addHook('onClose', async () => {
    clearInterval(pinger);
    if (timer) clearInterval(timer);
    for (const c of clients) c.socket.close(1001, 'server shutting down');
  });

  const subscribe = (c: Client, table: Table) => {
    if (!c.tables.has(table.id)) {
      c.tables.add(table.id);
      manager.connection(table.id, c.userId!, true, Date.now());
    }
    send(c, { t: 'table', table: manager.view(table, c.userId!) });
  };

  app.get(LIVE_PATH, { websocket: true }, (socket: WebSocket) => {
    const c: Client = { socket, userId: null, name: '', tables: new Set(), recent: [], probe: null, rtt: null };
    clients.add(c);
    // Without sign-in within 10 seconds the socket is closed.
    const authTimeout = setTimeout(() => !c.userId && socket.close(4401, 'unauthorized'), 10_000);

    socket.on('message', async (raw: Buffer) => {
      const now = Date.now();
      c.recent = c.recent.filter((t) => now - t < 1000);
      if (c.recent.length >= 20) return send(c, { t: 'error', code: 'rate_limited' });
      c.recent.push(now);
      let msg: LiveClientMessage;
      try {
        const parsed = LiveClientMessage.safeParse(JSON.parse(String(raw)));
        if (!parsed.success) return send(c, { t: 'error', code: 'invalid_message' });
        msg = parsed.data;
      } catch {
        return send(c, { t: 'error', code: 'invalid_message' });
      }
      try {
        if (msg.t === 'auth') {
          if (isAppTooOld(msg.appVersion ?? VERSION_WITHOUT_HEADER, minAppVersion)) {
            send(c, { t: 'error', code: 'app_outdated', minAppVersion });
            return socket.close(4426, 'app_outdated');
          }
          const userId = await resolveSession(db, msg.token);
          if (!userId) {
            send(c, { t: 'error', code: 'unauthorized' });
            return socket.close(4401, 'unauthorized');
          }
          const user = await db.selectFrom('users').select(['display_name']).where('id', '=', userId).executeTakeFirst();
          c.userId = userId;
          c.name = user?.display_name ?? userId;
          clearTimeout(authTimeout);
          send(c, { t: 'hello', userId, displayName: c.name, tables: manager.tablesOf(userId).map((t) => t.id) });
          return;
        }
        if (msg.t === 'ping') return send(c, { t: 'pong' });
        if (msg.t === 'pong') {
          if (c.probe?.id === msg.id) c.rtt = now - c.probe.at;
          c.probe = null;
          return;
        }
        if (!c.userId) return send(c, { t: 'error', code: 'unauthorized' });
        const uid = c.userId;
        switch (msg.t) {
          case 'create':
            return subscribe(c, manager.create(uid, c.name, now, msg.options as never, msg.timerSeconds));
          case 'join':
            return subscribe(c, manager.join(msg.code, uid, c.name));
          case 'open': {
            const table = manager.get(msg.tableId);
            if (!table || !table.seats.some((s) => s.userId === uid)) return send(c, { t: 'error', code: 'not_found' });
            return subscribe(c, table);
          }
          case 'start':
            manager.start(msg.tableId, uid, now);
            return;
          case 'leave':
            manager.leave(msg.tableId, uid, now);
            c.tables.delete(msg.tableId);
            return;
          case 'draw':
            manager.draw(msg.tableId, uid, msg.source, now);
            return;
          case 'turn':
            manager.turn(msg.tableId, uid, msg.turn as play.TurnInput, now);
            return;
          case 'quick':
            manager.quick(msg.tableId, uid, msg.key, now);
            return;
        }
      } catch (e) {
        if (e instanceof LiveFailure) return send(c, { t: 'error', code: e.code, detail: e.detail });
        app.log.error({ err: e }, 'Online message failed');
        send(c, { t: 'error', code: 'internal_error' });
      }
    });

    socket.on('close', () => {
      clearTimeout(authTimeout);
      clients.delete(c);
      if (c.userId) for (const id of c.tables) manager.connection(id, c.userId, false, Date.now());
    });
  });
}

declare module 'fastify' {
  interface FastifyInstance {
    liveTables: TableManager;
  }
}
