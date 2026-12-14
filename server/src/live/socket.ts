// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The online socket (phase 3.1) at /api/v1/live. The first message must be
 * {t:'auth', token} – never a token in the address (addresses end up in logs).
 * After that the app sends moves; the server answers every change with each
 * player's own view of the table.
 */
import {
  compareVersions,
  LIVE_PATH,
  LIVE_PING_INTERVAL_MS,
  LiveClientMessage,
  ONLINE_MAX_PLAYERS,
  type FriendStatus,
  type LobbyTable,
  type PartyState,
  type SearchState,
} from '@romme/api';
import { rankingListOf, ratingValue, safeTimeZone } from '@romme/core';
import { play } from '@romme/core';
import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import type { WebSocket } from 'ws';
import { isAppTooOld, VERSION_WITHOUT_HEADER } from '../compat';
import type { Database } from '../db';
import { storeGame } from '../games';
import { markedLeavers } from '../leavers';
import { blockedAmong } from '../blocks';
import { isRemoteMutual, mutualFriends, remoteMutuals } from '../follows';
import { splitAccount } from '../federation';
import { Notifier, type PushPayload } from '../push';
import { rateOnlineGame } from '../ranking';
import { resolveSession } from '../sessions';
import { MATCH, MatchFailure, Matchmaker } from './matchmaking';
import { LiveFailure, TableManager, type Table, type TableSnapshot } from './tables';
import { RemoteLobby, type LobbyAnswer } from './remoteLobby';
import { federationPost } from '../crossplay';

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
  /** Receives the public lobby (3.3). */
  lobby: boolean;
  /** Receives the mutual friends' status (3.4). */
  friends: boolean;
  /** A player of another server ("id@server"), signed in with a pass (3.6). */
  remote: boolean;
}

export interface LiveOptions {
  db: Kysely<Database>;
  minAppVersion: string;
  /** Tests: run timers by hand. */
  manualTick?: boolean;
  /** Tests: a shorter ping interval. */
  pingIntervalMs?: number;
  /** Notifications (3.4); tests pass one that collects instead of sending. */
  notifier?: Notifier;
  /** Online play needs at least this app (MIN_LIVE_APP_VERSION); never below minAppVersion. */
  minLiveAppVersion?: string;
  /** Contact for push services (VAPID). */
  pushContact?: string;
  /** Access token for the operator's ntfy server (4.5.2). */
  ntfyToken?: string | null;
  /** Crossplay (3.6); null when off. */
  federation?: () => Promise<import('../federation').Federation | null>;
  /** Bot levels this server offers (expert only with a network); others become "hard". */
  botLevels?: readonly play.BotLevel[];
}

export async function liveRoutes(
  app: FastifyInstance,
  {
    db,
    minAppVersion: minGeneral,
    minLiveAppVersion,
    manualTick = false,
    pingIntervalMs = LIVE_PING_INTERVAL_MS,
    notifier: given,
    pushContact,
    ntfyToken = null,
    federation = async () => null,
    botLevels = play.BOT_LEVELS,
  }: LiveOptions,
) {
  /** A level this server does not offer (expert without a network) is played as "hard". */
  const offered = (level: play.BotLevel): play.BotLevel => (botLevels.includes(level) ? level : 'hard');
  const minAppVersion =
    minLiveAppVersion && compareVersions(minLiveAppVersion, minGeneral) > 0 ? minLiveAppVersion : minGeneral;
  const clients = new Set<Client>();
  const notifier = given ?? new Notifier(db, app.log, pushContact, undefined, ntfyToken);
  /** Time zones of players (night rest of leisurely games). */
  const timeZones = new Map<string, string>();
  /** A player sees this table live right now (no push needed). */
  const watching = (table: Table, userId: string) => [...clients].some((c) => c.userId === userId && c.tables.has(table.id));
  const hostName = (table: Table) => table.seats.find((s) => s.userId === table.hostId)?.name ?? '';
  const push = (table: Table, userId: string, kind: PushPayload['kind'], name = hostName(table)) => {
    if (watching(table, userId)) return;
    // An invitation opens the invitation (to take a seat), not the table (3.6.1).
    const tableId = kind === 'invite' ? `invite:${table.id}` : table.id;
    notifier
      .notify(userId, { kind, tableId, name }, table.mode === 'slow')
      .catch((err) => app.log.warn({ err }, 'Notification failed'));
  };

  // ---- storage (3.4): every table is kept in the database ----
  const dirty = new Set<string>();
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  const flushSaves = async () => {
    saveTimer = null;
    for (const id of [...dirty]) {
      dirty.delete(id);
      const table = manager.get(id);
      if (!table) continue;
      const state = JSON.stringify(manager.snapshot(table));
      await db
        .insertInto('online_tables')
        .values({ id, state, updated_at: new Date() })
        .onConflict((oc) => oc.column('id').doUpdateSet({ state, updated_at: new Date() }))
        .execute()
        .catch((err) => app.log.warn({ err }, 'Saving a table failed'));
    }
  };
  const save = (table: Table) => {
    dirty.add(table.id);
    saveTimer ??= setTimeout(() => void flushSaves(), 300);
  };
  const send = (c: Client, msg: unknown) => {
    if (c.socket.readyState === c.socket.OPEN) c.socket.send(JSON.stringify(msg));
  };
  const seatedAt = (table: Table, userId: string | null) => !!userId && table.seats.some((s) => s.userId === userId);
  const broadcast = (table: Table) => {
    for (const c of clients) {
      if (c.tables.has(table.id) && seatedAt(table, c.userId)) send(c, { t: 'table', table: manager.view(table, c.userId!) });
    }
  };

  // ---- public lobby (3.3) ----
  /** The lobby as one viewer sees it: without tables where someone blocked them or they blocked someone. */
  /** Own public tables as lobby entries (also what partner servers get, 3.6). */
  const lobbyEntries = async (viewerIds: string[]) => {
    const tables = manager.publicTables();
    const seated = [...new Set(tables.flatMap((t) => t.seats.map((s) => s.userId)))];
    const rated = [...new Set([...seated, ...viewerIds])];
    const [roles, ratings, blocks] = await Promise.all([
      seated.length ? db.selectFrom('users').select(['id', 'role']).where('id', 'in', seated).execute() : [],
      rated.length
        ? db.selectFrom('ratings').select(['user_id', 'list', 'mu', 'sigma']).where('season', '=', 'all').where('user_id', 'in', rated).execute()
        : [],
      blockedAmong(db, [...seated, ...viewerIds]),
    ]);
    const entries = tables
      .map((t) => {
        const list = rankingListOf(t.options);
        const values = t.seats
          .map((s) => ratings.find((r) => r.user_id === s.userId && r.list === list))
          .filter((r) => r !== undefined)
          .map((r) => ratingValue(r.mu, r.sigma));
        const view = manager.view(t, t.hostId);
        const entry: LobbyTable = {
          id: t.id,
          hostName: t.seats.find((s) => s.userId === t.hostId)?.name ?? '',
          hostRole: roles.find((r) => r.id === t.hostId)?.role ?? 'user',
          ...(leavers.has(t.hostId) ? { hostLeaver: true } : {}),
          players: t.seats.length,
          maxPlayers: ONLINE_MAX_PLAYERS,
          list,
          timerSeconds: t.timerSeconds,
          options: view.options as Record<string, boolean | number>,
          autoStart: t.autoStart,
          mode: t.mode,
          turnHours: t.turnHours,
          minValue: t.minValue,
          maxValue: t.maxValue,
          avgValue: values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null,
          createdAt: new Date(t.createdAt).toISOString(),
        };
        return { entry, table: t, list, seats: t.seats.map((s) => s.userId), kicked: t.kicked };
      })
      // Nearly full tables first, then the oldest.
      .sort((a, b) => b.entry.players - a.entry.players || a.entry.createdAt.localeCompare(b.entry.createdAt));
    return { entries, ratings, blocks, seated };
  };
  const buildLobby = async (viewers: Client[]) => {
    const viewerIds = [...new Set(viewers.map((c) => c.userId!))];
    // Tables of partner servers (3.6) for viewers of this server; their players as this server knows them.
    const fed = await federation();
    const self = fed?.identity.server ?? '';
    const fullId = (seat: string, server: string) => {
      const [sub, at] = splitAccount(seat);
      if (at === self) return sub;
      return at ? seat : `${seat}@${server}`;
    };
    const remoteTables = remoteLobby.tables().map((r) => ({ ...r, full: r.seats.map((u) => fullId(u, r.server)) }));
    const { entries, ratings, blocks: localBlocks } = await lobbyEntries(viewerIds);
    const blocks = remoteTables.length
      ? new Set([...localBlocks, ...(await blockedAmong(db, [...viewerIds, ...remoteTables.flatMap((r) => r.full)]))])
      : localBlocks;
    for (const c of viewers) {
      const me = c.userId!;
      const valueIn = (list: string) => {
        const r = ratings.find((x) => x.user_id === me && x.list === list);
        return r ? ratingValue(r.mu, r.sigma) : 0;
      };
      const visible = entries.filter(
        (e) =>
          !e.kicked.has(me) &&
          !e.seats.some((u) => blocks.has(`${me}|${u}`) || blocks.has(`${u}|${me}`)) &&
          (e.seats.includes(me) || manager.valueFits(e.table, valueIn(e.list))),
      );
      const remote = c.remote
        ? []
        : remoteTables.filter((r) => !r.full.some((u) => u === me || blocks.has(`${me}|${u}`) || blocks.has(`${u}|${me}`))).map((r) => r.entry);
      send(c, { t: 'lobby', tables: [...visible.map((e) => e.entry), ...remote] });
    }
  };
  const remoteLobby = new RemoteLobby(
    federation,
    () => [...clients].some((c) => c.lobby && c.userId && !c.remote),
    () => lobbyChanged(),
  );
  remoteLobby.start();
  // Partner servers ask for the public tables of this server (signed, 3.6).
  await federationPost(app, federation, '/federation/v1/lobby', async () => {
    const { entries } = await lobbyEntries([]);
    const answer: LobbyAnswer = { tables: entries.map((e) => ({ entry: e.entry, seats: e.seats })) };
    return answer;
  });
  let lobbyTimer: ReturnType<typeof setTimeout> | null = null;
  const lobbyChanged = () => {
    if (lobbyTimer) return;
    lobbyTimer = setTimeout(() => {
      lobbyTimer = null;
      const viewers = [...clients].filter((c) => c.lobby && c.userId);
      if (viewers.length) buildLobby(viewers).catch((err) => app.log.warn({ err }, 'Lobby update failed'));
    }, 200);
  };
  /** Joining a public table: nobody there may have blocked the player or be blocked by them. */
  const checkBlocks = async (table: Table | undefined, userId: string) => {
    if (!table?.public) return;
    const others = table.seats.map((s) => s.userId).filter((u) => u !== userId);
    const blocks = await blockedAmong(db, [userId, ...others]);
    if (others.some((u) => blocks.has(`${userId}|${u}`) || blocks.has(`${u}|${userId}`))) throw new LiveFailure('blocked');
  };
  /** Accounts with the leave mark (3.7.1). */
  const leavers = new Set<string>();
  const manager: TableManager = new TableManager({
    changed: (table) => {
      broadcast(table);
      save(table);
      friendsChanged();
    },
    removed: (table) => {
      dirty.delete(table.id);
      db.deleteFrom('online_tables')
        .where('id', '=', table.id)
        .execute()
        .catch((err) => app.log.warn({ err }, 'Removing a stored table failed'));
      friendsChanged();
    },
    timeZoneOf: (userId) => timeZones.get(userId) ?? 'Europe/Berlin',
    turnStarted: (table, userId) => push(table, userId, 'turn'),
    started: (table) => {
      for (const s of table.seats) if (!s.bot) push(table, s.userId, 'started');
    },
    warn: (table, userId) => push(table, userId, 'warn'),
    finished: (table, game) => {
      for (const s of table.seats) if (!s.bot) push(table, s.userId, 'finished');
      const summary = play.summarizeGame(game);
      if (!summary) return;
      // Computer opponents (3.9.0) have no account: nothing is stored for them.
      const local = table.seats.filter((s) => !s.bot).map((s) => s.userId).filter((u) => !u.includes('@'));
      const homes = [...new Set(table.seats.map((s) => splitAccount(s.userId)[1]).filter((h): h is string => !!h))];
      storeGame(db, summary, local, null)
        .then(() => refreshLeavers(local))
        // Rankings (3.2): only the placing counts; whoever left is last (playStandings puts them there).
        // Games with players of other servers count in the statistics only (3.6), not in the rankings.
        .then(() =>
          homes.length
            ? undefined
            : rateOnlineGame(db, {
                gameId: summary.gameId,
                finishedAt: new Date(summary.finishedAt),
                options: game.options,
                // Only the people's placing among each other counts (3.9.0: bots are left out).
                players: humanPlaces(summary.players),
              }),
        )
        .catch((err) => app.log.warn({ err }, 'Storing or rating an online game failed'));
      // Crossplay: every other home server gets the result for its players' statistics (signed).
      if (homes.length) {
        void federation().then(async (fed) => {
          if (!fed) return;
          for (const home of homes) {
            await fed
              .post(home, '/federation/v1/game-result', { summary })
              .then((res) => {
                if (!res.ok) app.log.warn({ home, status: res.status }, 'Sending a game result failed');
              })
              .catch((err) => app.log.warn({ err, home }, 'Sending a game result failed'));
          }
        });
      }
    },
    closed: (table, userIds, reason) => {
      for (const c of clients) {
        if (c.userId && userIds.includes(c.userId) && c.tables.has(table.id)) {
          c.tables.delete(table.id);
          send(c, { t: 'closed', tableId: table.id, reason });
        }
      }
    },
    lobbyChanged,
    leaver: (userId) => leavers.has(userId),
    quick: (table, from, key) => {
      for (const c of clients) if (c.tables.has(table.id)) send(c, { t: 'quick', tableId: table.id, from, key });
    },
  });
  app.decorate('liveTables', manager);

  // ---- leave mark (3.7.1): checked when someone signs in and after each finished game ----
  const refreshLeavers = async (userIds: string[]) => {
    const ids = [...new Set(userIds.filter((u) => !u.includes('@')))];
    if (!ids.length) return;
    const marked = await markedLeavers(db, ids);
    let changed = false;
    for (const u of ids) {
      if (marked.has(u) === leavers.has(u)) continue;
      if (marked.has(u)) leavers.add(u);
      else leavers.delete(u);
      changed = true;
    }
    if (!changed) return;
    for (const t of manager.all()) if (t.seats.some((x) => ids.includes(x.userId))) broadcast(t);
    lobbyChanged();
    friendsChanged();
  };
  const checkLeavers = (userIds: string[]) => void refreshLeavers(userIds).catch((err) => app.log.warn({ err }, 'Leave mark check failed'));
  app.decorate('liveFriendsChanged', () => friendsChanged());

  // Bring back the stored tables (a restart no longer ends games).
  {
    const now = Date.now();
    const rows = await db.selectFrom('online_tables').select(['state']).execute().catch(() => []);
    for (const r of rows) {
      try {
        manager.restore((typeof r.state === 'string' ? JSON.parse(r.state) : r.state) as TableSnapshot, now);
      } catch (err) {
        app.log.warn({ err }, 'A stored table could not be restored');
      }
    }
    const seated = [...new Set(manager.all().flatMap((t) => t.seats.map((s) => s.userId)))];
    if (seated.length) {
      for (const u of await db.selectFrom('users').select(['id', 'time_zone']).where('id', 'in', seated).execute()) {
        if (u.time_zone) timeZones.set(u.id, safeTimeZone(u.time_zone));
      }
    }
    if (seated.length) checkLeavers(seated);
    if (rows.length) app.log.info({ tables: rows.length }, 'Online tables restored');
  }
  if (!manualTick) notifier.start();

  // ---- friends (3.4): mutual followers see each other's status ----
  let friendsTimer: ReturnType<typeof setTimeout> | null = null;
  function friendsChanged() {
    if (friendsTimer) return;
    friendsTimer = setTimeout(() => {
      friendsTimer = null;
      sendFriends([...clients].filter((c) => c.friends && c.userId)).catch((err) => app.log.warn({ err }, 'Friends update failed'));
    }, 500);
  }
  /** Status of one of our players as a friend sees it (viewerId: the friend's id here). */
  const friendStatus = (fid: string, viewerId: string, hidden: boolean): Pick<FriendStatus, 'status' | 'tableId'> => {
    if (hidden) return { status: 'offline', tableId: null };
    const online = [...clients].some((c) => c.userId === fid && !c.remote);
    const tables = manager.activeSeats(fid);
    const playing = tables.find((t) => t.status === 'playing');
    const waiting = tables.find((t) => t.status === 'waiting');
    const sit = tables.find((t) => manager.canSit(t, viewerId));
    return { status: !online ? 'offline' : playing ? 'playing' : waiting ? 'waiting' : 'online', tableId: sit?.id ?? null };
  };

  // ---- friends on partner servers (3.6.0): their status comes from their home server ----
  /** "viewer|remoteId" → status told by the friend's server. */
  let remotePresence = new Map<string, Pick<FriendStatus, 'status' | 'tableId'>>();
  let presenceBusy = false;
  async function refreshPresence() {
    const viewers = [...clients].filter((c) => c.friends && c.userId && !c.remote);
    if (presenceBusy || !viewers.length) return;
    presenceBusy = true;
    try {
      const fed = await federation();
      if (!fed) return;
      const mutual = await remoteMutuals(db, [...new Set(viewers.map((c) => c.userId!))]);
      const byServer = new Map<string, { viewer: string; friend: string }[]>();
      for (const [viewer, list] of mutual) {
        for (const f of list) {
          const [sub, server] = splitAccount(f.remoteId);
          if (server) byServer.set(server, [...(byServer.get(server) ?? []), { viewer, friend: sub }]);
        }
      }
      const next = new Map<string, Pick<FriendStatus, 'status' | 'tableId'>>();
      await Promise.all(
        [...byServer].map(async ([server, pairs]) => {
          const answer = await fed
            .call<{ list?: { viewer: string; friend: string; status: string; tableId: string | null }[] }>(server, '/federation/v1/presence', { pairs })
            .catch(() => null);
          for (const r of answer?.list ?? []) {
            if (!pairs.some((p) => p.viewer === r.viewer && p.friend === r.friend)) continue;
            const status = (['online', 'waiting', 'playing'] as const).find((x) => x === r.status) ?? 'offline';
            const tableId = typeof r.tableId === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(r.tableId) ? r.tableId : null;
            next.set(`${r.viewer}|${r.friend}@${server}`, { status, tableId });
          }
        }),
      );
      const changed = JSON.stringify([...next]) !== JSON.stringify([...remotePresence]);
      remotePresence = next;
      if (changed) friendsChanged();
    } finally {
      presenceBusy = false;
    }
  }
  const presenceTimer = setInterval(() => void refreshPresence().catch(() => undefined), 15_000);
  presenceTimer.unref();

  // A partner server asks for the status of our players its players are mutual friends with.
  await federationPost(app, federation, '/federation/v1/presence', async (host, body) => {
    const pairs = (Array.isArray(body.pairs) ? body.pairs : [])
      .slice(0, 500)
      .filter((p): p is { viewer: string; friend: string } => !!p && typeof p.viewer === 'string' && typeof p.friend === 'string' && /^[a-z0-9-]{3,40}$/.test(p.viewer));
    if (!pairs.length) return { list: [] };
    const remoteIds = [...new Set(pairs.map((p) => `${p.viewer}@${host}`))];
    const friends = [...new Set(pairs.map((p) => p.friend))];
    const [rows, users] = await Promise.all([
      db.selectFrom('remote_follows').select(['user_id', 'remote_id', 'outgoing']).where('remote_id', 'in', remoteIds).where('user_id', 'in', friends).execute(),
      db.selectFrom('users').select(['id', 'hide_online']).where('id', 'in', friends).execute(),
    ]);
    const list = pairs.flatMap((p) => {
      const rid = `${p.viewer}@${host}`;
      const both = rows.filter((r) => r.user_id === p.friend && r.remote_id === rid);
      const u = users.find((x) => x.id === p.friend);
      if (!u || !both.some((r) => r.outgoing) || !both.some((r) => !r.outgoing)) return [];
      return [{ viewer: p.viewer, friend: p.friend, ...friendStatus(p.friend, rid, u.hide_online) }];
    });
    return { list };
  });

  // A friend on a partner server invites one of our players to a table there.
  await federationPost(app, federation, '/federation/v1/invite', async (host, body) => {
    const to = typeof body.to === 'string' ? body.to : '';
    const from = typeof body.from === 'string' ? body.from : '';
    const tableId = typeof body.tableId === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(body.tableId) ? body.tableId : '';
    if (!to || !tableId || !(await isRemoteMutual(db, to, `${from}@${host}`))) return { error: 'not_friends' };
    const name = (typeof body.fromName === 'string' ? body.fromName : from).slice(0, 40);
    for (const o of clients) if (o.userId === to && !o.remote) send(o, { t: 'invited', tableId, from: name, server: host });
    // A push as for invitations on this server, so it also reaches a closed app (3.6.1).
    notifier
      .notify(to, { kind: 'invite', tableId: `invite:${tableId}@${host}`, name }, false)
      .catch((err) => app.log.warn({ err }, 'Notification failed'));
    return null;
  });

  async function sendFriends(viewers: Client[]) {
    if (!viewers.length) return;
    const ids = [...new Set(viewers.map((c) => c.userId!))];
    const remoteFriends = await remoteMutuals(db, ids);
    const mutual = await mutualFriends(db, ids);
    const friendIds = [...new Set([...mutual.values()].flat())];
    const users = friendIds.length
      ? await db.selectFrom('users').select(['id', 'display_name', 'hide_online']).where('id', 'in', friendIds).execute()
      : [];
    const marked = await markedLeavers(db, friendIds);
    for (const c of viewers) {
      const list: FriendStatus[] = (mutual.get(c.userId!) ?? []).flatMap((fid) => {
        const u = users.find((x) => x.id === fid);
        if (!u) return [];
        return [{ accountId: fid, displayName: u.display_name, ...friendStatus(fid, c.userId!, u.hide_online), ...(marked.has(fid) ? { leaver: true } : {}) }];
      });
      if (!c.remote) {
        for (const f of remoteFriends.get(c.userId!) ?? []) {
          const [, server] = splitAccount(f.remoteId);
          const st = remotePresence.get(`${c.userId}|${f.remoteId}`) ?? { status: 'offline' as const, tableId: null };
          list.push({ accountId: f.remoteId, displayName: f.displayName, ...st, server: server ?? undefined });
        }
      }
      send(c, { t: 'friends', list });
    }
  }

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
    if (lobbyTimer) clearTimeout(lobbyTimer);
    remoteLobby.stop();
    if (friendsTimer) clearTimeout(friendsTimer);
    clearInterval(presenceTimer);
    notifier.stop();
    if (saveTimer) clearTimeout(saveTimer);
    await flushSaves();
    for (const c of clients) c.socket.close(1001, 'server shutting down');
  });

  // ---- automatic search and groups (3.5) ----
  /** Block pairs among searching players ("blocker|blocked"). */
  const blockPairs = new Set<string>();
  const names = new Map<string, string>();
  async function valuesOf(userIds: string[], list: string): Promise<number[]> {
    const rows = await db
      .selectFrom('ratings')
      .select(['user_id', 'mu', 'sigma'])
      .where('season', '=', 'all')
      .where('list', '=', list)
      .where('user_id', 'in', userIds)
      .execute();
    return userIds.map((u) => {
      const r = rows.find((x) => x.user_id === u);
      return r ? ratingValue(r.mu, r.sigma) : 0;
    });
  }
  const sendTo = (userId: string, msg: unknown) => {
    for (const o of clients) if (o.userId === userId) send(o, msg);
  };
  const searchState = (userId: string): SearchState => {
    const now = Date.now();
    const lockedUntil = matchmaker.lockedUntil(userId, now);
    if (lockedUntil) return { status: 'locked', lockedUntil: new Date(lockedUntil).toISOString() };
    const t = matchmaker.ticketOf(userId);
    const m = matchmaker.matchOf(userId);
    const x = t?.matchId ? matchmaker.external(t.matchId) : undefined;
    const info = x ? externalInfo.get(x.id) : undefined;
    if (x && info) {
      // Held by a partner server's match (3.6.0).
      return {
        status: 'found',
        match: {
          id: x.id,
          deadline: new Date(x.deadline).toISOString(),
          turn: info.turn,
          players: info.players.map((p) => ({ userId: p.userId, name: p.name, accepted: info.accepted.has(p.userId) })),
          ...(info.bots ? { bots: info.bots } : {}),
        },
      };
    }
    if (m) {
      return {
        status: 'found',
        match: {
          id: m.id,
          deadline: new Date(m.deadline).toISOString(),
          turn: m.turn,
          players: m.players.map((p) => ({ userId: p, name: names.get(p) ?? p, accepted: m.accepted.has(p) })),
          ...(m.bots ? { bots: m.bots.count } : {}),
        },
      };
    }
    if (!t) return { status: 'idle' };
    const range = matchmaker.range(t, now);
    return {
      status: 'searching',
      request: {
        list: t.list,
        mode: t.mode,
        counts: t.counts,
        turn: t.turn,
        anyTime: t.anyTime,
        ...(t.partners ? { partners: true } : {}),
        ...(t.bots ? { bots: t.bots } : {}),
      },
      since: new Date(t.createdAt).toISOString(),
      range: Number.isFinite(range) ? range : null,
    };
  };
  const matchmaker = new Matchmaker({
    changed: (ids) => {
      for (const u of ids) sendTo(u, { t: 'search', state: searchState(u) });
    },
    proposed: (m) => {
      // Tickets of partner servers: ask their servers to hold them (3.6.0); if one says no, the match ends.
      for (const t of m.tickets.filter((x) => x.foreign)) {
        void federation().then(async (fed) => {
          const answer = await fed
            ?.call<{ ok?: boolean }>(t.foreign!, '/federation/v1/search-claim', {
              ticketId: t.remoteId,
              matchId: m.id,
              deadlineMs: m.deadline - Date.now(),
              turn: m.turn,
              // Ids as this server knows them; the other server maps them (idFrom).
              players: m.players.map((p) => ({ userId: p, name: names.get(p) ?? p })),
              ...(m.bots ? { bots: m.bots.count } : {}),
            })
            .catch(() => null);
          if (!answer?.ok && matchmaker.matchOf(t.members[0]!)?.id === m.id) matchmaker.decline(m.id, t.members[0]!, Date.now(), false);
        });
      }
      // Leisurely: players are usually not looking – a notification (night rest applies).
      if (m.mode !== 'slow') return;
      for (const u of m.players.filter((p) => !p.includes('@'))) {
        notifier
          // "online" instead of a table: tapping opens online play, where the match is accepted.
          .notify(u, { kind: 'match', tableId: 'online', name: names.get(m.players[0]!) ?? '' }, true)
          .catch((err) => app.log.warn({ err }, 'Notification failed'));
      }
    },
    ready: (m) => {
      const table = manager.createMatched(
        m.players.map((p) => ({ userId: p, name: names.get(p) ?? p })),
        { mode: m.mode, turn: m.turn, robberRummy: m.list === 'robber', ...(m.bots ? { bots: m.bots } : {}) },
        Date.now(),
      );
      for (const o of clients) {
        if (o.userId && m.players.includes(o.userId)) {
          subscribe(o, table);
          send(o, { t: 'matched', tableId: table.id });
        }
      }
      // Players of partner servers: their server tells them where the table is (3.6.0).
      for (const t of m.tickets) if (t.foreign) tellResult(t, m.id, 'ready', table.id);
    },
    ended: (m, dropped, kept) => {
      for (const t of dropped) if (t.foreign) tellResult(t, m.id, 'dropped');
      for (const t of kept) if (t.foreign) tellResult(t, m.id, 'released');
    },
    blocked: (a, b) => blockPairs.has(`${a}|${b}`),
  });

  // ---- search across partner servers (crossplay stage 2, 3.6.0) ----
  /** Matches of partner servers holding our tickets: what the players see. */
  const externalInfo = new Map<string, { turn: number; players: { userId: string; name: string }[]; accepted: Set<string>; bots?: number }>();
  /** When each partner last sent its tickets. */
  const searchHeard = new Map<string, number>();
  let selfServer = '';
  void federation().then((fed) => (selfServer = matchmaker.selfServer = fed?.identity.server ?? ''));

  interface WireTicket {
    id: string;
    members: { id: string; name: string }[];
    list: 'standard' | 'robber';
    mode: 'live' | 'slow';
    counts: number[];
    turn: number;
    anyTime: boolean;
    ageMs: number;
    /** 4.0.0: the search may be filled with computer opponents of this level (older servers leave it out). */
    bots?: play.BotLevel;
  }
  const toWire = (now: number): WireTicket[] =>
    matchmaker.shareable().map((t) => ({
      id: t.id,
      members: t.members.map((u) => ({ id: u, name: names.get(u) ?? u })),
      list: t.list,
      mode: t.mode,
      counts: t.counts,
      turn: t.turn,
      anyTime: t.anyTime,
      ageMs: now - t.createdAt,
      ...(t.bots ? { bots: t.bots } : {}),
    }));
  /** A player id sent by `host` as this server knows it. */
  const idFrom = (host: string, id: string) => {
    const [sub, at] = splitAccount(id);
    if (!at) return `${id}@${host}`;
    return at === selfServer ? sub : id;
  };
  async function takeForeign(server: string, list: unknown, now: number) {
    searchHeard.set(server, now);
    const tickets: Parameters<Matchmaker['setForeign']>[1] = [];
    for (const w of (Array.isArray(list) ? list : []).slice(0, 200) as Partial<WireTicket>[]) {
      if (!w || typeof w.id !== 'string' || !Array.isArray(w.members) || !w.members.length || w.members.length > MATCH.maxGroup) continue;
      const counts = (Array.isArray(w.counts) ? w.counts : []).filter((n) => Number.isInteger(n) && n >= 2 && n <= 6);
      if (!counts.length || typeof w.turn !== 'number') continue;
      const members = w.members.filter((m) => m && typeof m.id === 'string' && /^[a-z0-9-]{3,40}$/.test(m.id));
      if (members.length !== w.members.length) continue;
      for (const m of members) names.set(`${m.id}@${server}`, String(m.name ?? m.id).slice(0, 40));
      tickets.push({
        remoteId: w.id.slice(0, 40),
        members: members.map((m) => `${m.id}@${server}`),
        list: w.list === 'robber' ? 'robber' : 'standard',
        mode: w.mode === 'slow' ? 'slow' : 'live',
        counts,
        turn: w.turn,
        anyTime: !!w.anyTime,
        partners: true,
        ...(typeof w.bots === 'string' && play.ALL_BOT_LEVELS.includes(w.bots as play.BotLevel) ? { bots: offered(w.bots as play.BotLevel) } : {}),
        value: 0,
        createdAt: now - Math.max(0, Math.min(Number(w.ageMs) || 0, MATCH.slowMaxMs)),
      });
    }
    const local = matchmaker.all().filter((t) => !t.foreign).flatMap((t) => t.members);
    const foreign = tickets.flatMap((t) => t.members);
    if (local.length && foreign.length) for (const pair of await blockedAmong(db, [...local, ...foreign])) blockPairs.add(pair);
    matchmaker.setForeign(server, tickets);
  }
  /** Tell a partner server how its ticket's match here ended. */
  function tellResult(t: { foreign?: string; remoteId?: string }, matchId: string, outcome: 'ready' | 'dropped' | 'released', tableId?: string) {
    void federation().then((fed) =>
      fed?.call(t.foreign!, '/federation/v1/search-result', { matchId, ticketId: t.remoteId, outcome, tableId }).catch(() => null),
    );
  }
  /** Send our searching tickets to the partners and take theirs (every 5 s while someone searches with partners). */
  async function syncSearch() {
    const now = Date.now();
    for (const [server, at] of searchHeard) {
      if (now - at > 20_000) {
        matchmaker.setForeign(server, []);
        searchHeard.delete(server);
      }
    }
    const mine = toWire(now);
    if (!mine.length) return;
    const fed = await federation();
    if (!fed) return;
    const partners = await fed.crossPartners();
    await Promise.all(
      partners.map(async (server) => {
        const answer = await fed.call<{ tickets?: unknown }>(server, '/federation/v1/search-sync', { tickets: mine }).catch(() => null);
        if (answer) await takeForeign(server, answer.tickets, Date.now());
      }),
    );
    matchmaker.tick(Date.now());
  }
  const syncTimer = manualTick ? null : setInterval(() => void syncSearch().catch((err) => app.log.warn({ err }, 'Search sync failed')), 5000);
  syncTimer?.unref();

  await federationPost(app, federation, '/federation/v1/search-sync', async (host, body) => {
    await takeForeign(host, body.tickets, Date.now());
    const answer = { tickets: toWire(Date.now()) };
    setTimeout(() => matchmaker.tick(Date.now()), 0);
    return answer;
  });
  // A partner server's match wants one of our tickets.
  await federationPost(app, federation, '/federation/v1/search-claim', async (host, body) => {
    const now = Date.now();
    const ticketId = typeof body.ticketId === 'string' ? body.ticketId : '';
    const matchId = typeof body.matchId === 'string' ? body.matchId.slice(0, 40) : '';
    const t = matchmaker.all().find((x) => x.id === ticketId && !x.foreign);
    if (!t || !matchId) return { ok: false };
    const players = (Array.isArray(body.players) ? body.players : [])
      .slice(0, 6)
      .filter((p): p is { userId: string; name: string } => !!p && typeof p.userId === 'string')
      .map((p) => ({ userId: idFrom(host, p.userId), name: String(p.name ?? '').slice(0, 40) }));
    const others = players.map((p) => p.userId).filter((u) => !t.members.includes(u));
    const blocks = await blockedAmong(db, [...t.members, ...others]);
    if (t.members.some((m) => others.some((o) => blocks.has(`${m}|${o}`) || blocks.has(`${o}|${m}`)))) return { ok: false };
    const ms = Math.max(5_000, Math.min(Number(body.deadlineMs) || 0, MATCH.slowAcceptMs));
    const x = matchmaker.holdExternal(t.id, host, matchId, now + ms);
    if (!x) return { ok: false };
    const bots = Number.isInteger(body.bots) && (body.bots as number) > 0 && (body.bots as number) < 6 ? (body.bots as number) : 0;
    externalInfo.set(x.id, { turn: Number(body.turn) || t.turn, players, accepted: new Set(), ...(bots ? { bots } : {}) });
    matchmaker.events.changed(t.members);
    return { ok: true };
  });
  // Leading server: a player of a partner server accepted or declined.
  await federationPost(app, federation, '/federation/v1/search-answer', async (host, body) => {
    const matchId = typeof body.matchId === 'string' ? body.matchId : '';
    const user = typeof body.userId === 'string' ? `${body.userId}@${host}` : '';
    const m = matchmaker.matchOf(user);
    if (!m || m.id !== matchId) return null;
    if (body.accept === true) matchmaker.accept(m.id, user);
    else matchmaker.decline(m.id, user, Date.now());
    return null;
  });
  // Our ticket's match on a partner server ended.
  await federationPost(app, federation, '/federation/v1/search-result', async (host, body) => {
    const x = matchmaker.externalOf(host, String(body.matchId ?? ''), String(body.ticketId ?? ''));
    if (!x) return null;
    externalInfo.delete(x.id);
    if (body.outcome === 'ready' && typeof body.tableId === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(body.tableId)) {
      const t = matchmaker.releaseExternal(x.id, true);
      for (const u of t?.members ?? []) sendTo(u, { t: 'matched', tableId: body.tableId, server: host });
    } else matchmaker.releaseExternal(x.id, body.outcome !== 'released');
    return null;
  });
  /** A player answers a partner server's match: pass it on there. */
  async function answerExternal(xid: string, uid: string, accept: boolean) {
    const x = matchmaker.external(xid);
    if (!x) throw new MatchFailure('not_found');
    const fed = await federation();
    await fed?.call(x.server, '/federation/v1/search-answer', { matchId: x.remoteMatchId, userId: uid, accept }).catch(() => null);
    if (accept) {
      externalInfo.get(xid)?.accepted.add(`${uid}`);
      matchmaker.events.changed(matchmaker.all().find((t) => t.matchId === xid)?.members ?? [uid]);
    } else {
      externalInfo.delete(xid);
      matchmaker.releaseExternal(xid, true);
    }
  }
  const searchTimer = manualTick ? null : setInterval(() => matchmaker.tick(Date.now()), 1000);
  searchTimer?.unref();
  app.addHook('onClose', async () => {
    if (searchTimer) clearInterval(searchTimer);
    if (syncTimer) clearInterval(syncTimer);
  });

  interface Party {
    id: string;
    founderId: string;
    members: { userId: string; name: string }[];
    invited: Set<string>;
  }
  const parties = new Map<string, Party>();
  let partyNext = 1;
  const partyOf = (userId: string) => [...parties.values()].find((p) => p.members.some((m) => m.userId === userId));
  const partyView = (p: Party): PartyState => ({ id: p.id, founderId: p.founderId, members: p.members, invited: [...p.invited] });
  const sendParty = (p: Party) => {
    for (const m of p.members) sendTo(m.userId, { t: 'party', party: partyView(p) });
  };
  const leaveParty = (userId: string, now: number) => {
    const p = partyOf(userId);
    if (!p) return;
    matchmaker.cancel(p.founderId, now);
    if (p.founderId === userId) {
      parties.delete(p.id);
      for (const m of p.members) sendTo(m.userId, { t: 'party', party: null });
      return;
    }
    p.members = p.members.filter((m) => m.userId !== userId);
    sendTo(userId, { t: 'party', party: null });
    sendParty(p);
  };

  const subscribe = (c: Client, table: Table) => {
    if (!c.tables.has(table.id)) {
      c.tables.add(table.id);
      manager.connection(table.id, c.userId!, true, Date.now());
    }
    send(c, { t: 'table', table: manager.view(table, c.userId!) });
  };

  app.get(LIVE_PATH, { websocket: true }, (socket: WebSocket) => {
    const c: Client = { socket, userId: null, name: '', tables: new Set(), recent: [], probe: null, rtt: null, lobby: false, friends: false, remote: false };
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
          if (msg.pass) {
            // A player of another server (crossplay, 3.6): "id@home-server".
            const fed = await federation();
            const pass = fed ? await fed.verifyPass(msg.pass).catch(() => null) : null;
            if (!pass) {
              send(c, { t: 'error', code: 'unauthorized' });
              return socket.close(4401, 'unauthorized');
            }
            const userId = `${pass.sub}@${pass.iss}`;
            c.userId = userId;
            c.remote = true;
            c.name = String(pass.name).slice(0, 16);
            clearTimeout(authTimeout);
            names.set(userId, c.name);
            if (msg.timeZone) timeZones.set(userId, safeTimeZone(msg.timeZone));
            send(c, { t: 'hello', userId, displayName: c.name, tables: manager.tablesOf(userId).map((t) => t.id) });
            return;
          }
          const userId = msg.token ? await resolveSession(db, msg.token) : null;
          if (!userId) {
            send(c, { t: 'error', code: 'unauthorized' });
            return socket.close(4401, 'unauthorized');
          }
          const user = await db.selectFrom('users').select(['display_name']).where('id', '=', userId).executeTakeFirst();
          c.userId = userId;
          c.name = user?.display_name ?? userId;
          clearTimeout(authTimeout);
          names.set(userId, c.name);
          if (msg.timeZone) {
            const tz = safeTimeZone(msg.timeZone);
            if (timeZones.get(userId) !== tz) {
              timeZones.set(userId, tz);
              await db.updateTable('users').set({ time_zone: tz }).where('id', '=', userId).execute();
            }
          }
          friendsChanged();
          checkLeavers([userId]);
          send(c, { t: 'search', state: searchState(userId) });
          const party = partyOf(userId);
          if (party) send(c, { t: 'party', party: partyView(party) });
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
        // Players of other servers may sit and play here; tables, searches and friends live at home.
        const remoteOnly = ['join', 'sit', 'open', 'ready', 'leave', 'draw', 'turn', 'quick', 'lobby'];
        if (c.remote && !remoteOnly.includes(msg.t)) return send(c, { t: 'error', code: 'remote_not_allowed' });
        switch (msg.t) {
          case 'create':
            return subscribe(
              c,
              manager.create(uid, c.name, now, msg.options as never, msg.timerSeconds, {
                public: msg.public,
                autoStart: msg.autoStart,
                mode: msg.mode,
                turnHours: msg.turnHours,
                minValue: msg.minValue,
                maxValue: msg.maxValue,
              }),
            );
          case 'join':
            await checkBlocks(manager.byCodeOf(msg.code), uid);
            return subscribe(c, manager.join(msg.code, uid, c.name, now));
          case 'sit': {
            const table = manager.get(msg.tableId);
            await checkBlocks(table, uid);
            // Value range of a public table (3.5); an invitation lets you in anyway.
            // Guests of other servers are not rated here, so the range does not apply to them (3.6).
            if (table && !c.remote && !table.invited.has(uid) && (table.minValue !== null || table.maxValue !== null)) {
              const [v] = await valuesOf([uid], rankingListOf(table.options));
              if (!manager.valueFits(table, v!)) throw new LiveFailure('value_range');
            }
            return subscribe(c, manager.sit(msg.tableId, uid, c.name, now));
          }
          case 'search': {
            const party = partyOf(uid);
            if (party && party.founderId !== uid) return send(c, { t: 'error', code: 'not_founder' });
            const members = party ? party.members.map((m) => m.userId) : [uid];
            const values = await valuesOf(members, msg.list);
            for (const pair of await blockedAmong(db, [...members, ...matchmaker.all().flatMap((t) => t.members)])) blockPairs.add(pair);
            matchmaker.search(
              members,
              {
                list: msg.list,
                mode: msg.mode,
                counts: msg.counts,
                turn: msg.turn,
                anyTime: msg.anyTime,
                partners: !!msg.partners,
                ...(msg.bots ? { bots: offered(msg.bots) } : {}),
              },
              Math.round(values.reduce((a, b) => a + b, 0) / values.length),
              now,
            );
            matchmaker.tick(now);
            if (msg.partners) void syncSearch().catch(() => undefined);
            return;
          }
          case 'cancelSearch': {
            const held = matchmaker.ticketOf(uid)?.matchId;
            if (held && matchmaker.external(held)) return answerExternal(held, uid, false);
            matchmaker.cancel(uid, now);
            return;
          }
          case 'accept':
            if (matchmaker.external(msg.matchId)) return answerExternal(msg.matchId, uid, true);
            matchmaker.accept(msg.matchId, uid);
            return;
          case 'decline':
            if (matchmaker.external(msg.matchId)) return answerExternal(msg.matchId, uid, false);
            matchmaker.decline(msg.matchId, uid, now);
            return;
          case 'partyCreate': {
            if (partyOf(uid)) return send(c, { t: 'error', code: 'in_party' });
            if (matchmaker.ticketOf(uid)) matchmaker.cancel(uid, now);
            const party = { id: `p${partyNext++}`, founderId: uid, members: [{ userId: uid, name: c.name }], invited: new Set<string>() };
            parties.set(party.id, party);
            sendParty(party);
            return;
          }
          case 'partyInvite': {
            const party = partyOf(uid);
            if (!party || party.founderId !== uid) return send(c, { t: 'error', code: 'not_founder' });
            if (party.members.length + party.invited.size >= MATCH.maxGroup) return send(c, { t: 'error', code: 'party_full' });
            const friends = (await mutualFriends(db, [uid])).get(uid) ?? [];
            if (!friends.includes(msg.userId)) return send(c, { t: 'error', code: 'not_friends' });
            party.invited.add(msg.userId);
            for (const o of clients) if (o.userId === msg.userId) send(o, { t: 'partyInvited', partyId: party.id, from: c.name });
            sendParty(party);
            return;
          }
          case 'partyJoin': {
            const party = parties.get(msg.partyId);
            if (!party || !party.invited.has(uid)) return send(c, { t: 'error', code: 'not_found' });
            if (partyOf(uid)) return send(c, { t: 'error', code: 'in_party' });
            if (matchmaker.ticketOf(uid)) matchmaker.cancel(uid, now);
            party.invited.delete(uid);
            party.members.push({ userId: uid, name: c.name });
            // The group changed: the founder searches again.
            matchmaker.cancel(party.founderId, now);
            sendParty(party);
            return;
          }
          case 'partyLeave':
            leaveParty(uid, now);
            return;
          case 'lobby':
            c.lobby = msg.on;
            if (msg.on) {
              await buildLobby([c]);
              if (!c.remote) remoteLobby.poke();
            }
            return;
          case 'friends':
            c.friends = msg.on;
            if (msg.on) {
              await sendFriends([c]);
              void refreshPresence().catch(() => undefined);
            }
            return;
          case 'invite': {
            if (msg.userId.includes('@')) {
              // A friend on a partner server (3.6.0): their server passes the invitation on.
              if (!(await isRemoteMutual(db, uid, msg.userId))) return send(c, { t: 'error', code: 'not_friends' });
              const table = manager.invite(msg.tableId, uid, msg.userId);
              const [sub, server] = splitAccount(msg.userId);
              const fed = await federation();
              if (fed && server) {
                await fed.call(server, '/federation/v1/invite', { to: sub, from: uid, fromName: c.name, tableId: table.id }).catch(() => null);
              }
              friendsChanged();
              return;
            }
            const friends = (await mutualFriends(db, [uid])).get(uid) ?? [];
            if (!friends.includes(msg.userId)) return send(c, { t: 'error', code: 'not_friends' });
            const table = manager.invite(msg.tableId, uid, msg.userId);
            for (const o of clients) if (o.userId === msg.userId) send(o, { t: 'invited', tableId: table.id, from: c.name });
            push(table, msg.userId, 'invite', c.name);
            friendsChanged();
            return;
          }
          case 'ready':
            manager.ready(msg.tableId, uid, msg.ready, now);
            return;
          case 'kick':
            manager.kick(msg.tableId, uid, msg.userId, now);
            return;
          case 'addBot':
            manager.addBot(msg.tableId, uid, offered(msg.level), now);
            return;
          case 'botLevel':
            manager.botLevel(msg.tableId, uid, msg.botId, offered(msg.level), now);
            return;
          case 'settings':
            manager.settings(
              msg.tableId,
              uid,
              { public: msg.public, autoStart: msg.autoStart, minValue: msg.minValue, maxValue: msg.maxValue },
              now,
            );
            return;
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
        if (e instanceof MatchFailure) return send(c, { t: 'error', code: e.code });
        app.log.error({ err: e }, 'Online message failed');
        send(c, { t: 'error', code: 'internal_error' });
      }
    });

    socket.on('close', () => {
      clearTimeout(authTimeout);
      clients.delete(c);
      if (c.userId) for (const id of c.tables) manager.connection(id, c.userId, false, Date.now());
      if (c.userId) friendsChanged();
      // Live search: out at once when the last connection of the player is gone.
      if (c.userId && ![...clients].some((o) => o.userId === c.userId)) matchmaker.disconnected(c.userId, Date.now());
    });
  });
}

declare module 'fastify' {
  interface FastifyInstance {
    liveTables: TableManager;
    liveFriendsChanged: () => void;
  }
}

/**
 * Places of the people in a finished online game among each other (3.9.0): computer opponents
 * are left out, equal places stay equal (1, 1, 3, …).
 */
export function humanPlaces(players: readonly { accountId: string | null; place: number; bot?: string }[]) {
  const people = players.filter((p) => p.accountId && !p.bot);
  return people.map((p) => ({ userId: p.accountId!, place: 1 + people.filter((o) => o.place < p.place).length }));
}
