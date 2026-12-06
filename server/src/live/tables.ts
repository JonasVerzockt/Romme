// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Online tables (phase 3.1): private tables with a code, a waiting room, and
 * games that the server plays with the shared game logic. The server is the
 * only source of truth – every move is checked (option 9.9 is always on) and
 * every player only gets their own view.
 *
 * Pure logic without sockets or timers: the WebSocket layer calls these
 * methods and `tick(now)` once a second; `send` delivers to a user's sockets.
 * Tables live in memory; a server restart ends running online games.
 * Public tables (3.3) are listed in the lobby; seats need "ready" before the start.
 */
import {
  LOBBY_LIMITS,
  ONLINE_AWAY_MINUTES,
  ONLINE_MAX_PLAYERS,
  ONLINE_MISSED_TURNS,
  ONLINE_TIMER_DEFAULT,
  QUICK_EMOJIS,
  QUICK_MESSAGES,
} from '@romme/api';
import {
  addAwakeTime,
  defaultOptions,
  play,
  SLOW_TURN_DEFAULT,
  SLOW_TURN_HOURS,
  SLOW_WARN_MS,
  standardRounds,
  type RuleOptions,
} from '@romme/core';
import { randomInt } from 'node:crypto';

type PlayGame = play.PlayGame;

export interface Seat {
  userId: string;
  name: string;
  /** Open sockets of this user for this table. */
  connections: number;
  /** When the last socket closed (ms), or null while connected. */
  awaySince: number | null;
  /** Turns played by the timer in a row. */
  missed: number;
  /** Ready in the waiting room (3.3). */
  ready: boolean;
  /** A computer opponent (3.9.0): the server plays its turns. */
  bot?: play.BotLevel;
}

export interface Table {
  id: string;
  code: string;
  hostId: string;
  status: 'waiting' | 'playing' | 'finished';
  seats: Seat[];
  options: RuleOptions;
  timerSeconds: number;
  game: PlayGame | null;
  /** When the current turn times out (ms). */
  deadline: number | null;
  /** When to deal the next round after a round ended (ms). */
  nextRoundAt: number | null;
  createdAt: number;
  finishedAt: number | null;
  /** Quick messages per user: timestamps of the last minute. */
  quick: Map<string, number[]>;
  /** Listed in the public lobby (3.3). */
  public: boolean;
  /** Start by itself at this many players once everyone is ready. */
  autoStart: number | null;
  /** Kicked from the waiting room; cannot join again. */
  kicked: Set<string>;
  /** 'slow': hours or days per turn (3.4), no away rule, night rest. */
  mode: 'live' | 'slow';
  /** Hours per turn for slow tables. */
  turnHours: number | null;
  /** Whose turn was announced last (for "your turn"). */
  turnOf: string | null;
  /** The 1-hour warning for the current turn was sent. */
  warned: boolean;
  /** Invited friends may sit down even at a private table (3.4). */
  invited: Set<string>;
  /** Public tables (3.5): only players whose value lies in this range see and take a seat. */
  minValue: number | null;
  maxValue: number | null;
  /** Opened by the automatic search. */
  matched: boolean;
  /** When the bot whose turn it is makes its next step (ms), 3.9.0. */
  botAt?: number | null;
}

/** A stored table (JSON). */
export type TableSnapshot = Omit<Table, 'quick' | 'kicked' | 'invited' | 'seats'> & {
  kicked: string[];
  invited: string[];
  seats: { userId: string; name: string; missed: number; ready: boolean; bot?: play.BotLevel }[];
};

/** What a player sees of a table (no other player's cards). */
export interface TableView {
  id: string;
  code: string;
  hostId: string;
  status: Table['status'];
  seats: { userId: string; name: string; connected: boolean; left: boolean; ready: boolean; leaver?: boolean; bot?: play.BotLevel }[];
  public: boolean;
  autoStart: number | null;
  mode: 'live' | 'slow';
  turnHours: number | null;
  minValue: number | null;
  maxValue: number | null;
  matched: boolean;
  timerSeconds: number;
  options: Partial<RuleOptions>;
  deadline: string | null;
  /** 4.0.3: until then the finished round's table is shown (then the result). */
  reviewUntil?: string | null;
  game: PlayerView | null;
}

export interface PlayerView {
  roundIndex: number;
  totalRounds: number;
  contract: string | null;
  dealer: string | null;
  current: string | null;
  phase: 'draw' | 'play' | 'over' | 'finished';
  hand: number[];
  handSizes: Record<string, number>;
  cameOut: Record<string, boolean>;
  melds: play.Meld[];
  discardTop: number | null;
  drawPileSize: number;
  /** Number of the next meld the server creates (meld ids are `m<n>`), so previews match. */
  nextMeldNo?: number;
  /** The card this player just drew (only during their own turn). */
  lastDrawn?: number | null;
  /** Points per round so far (by user id). */
  results: { winnerId: string | null; points: Record<string, number> }[];
  standings: play.PlayStanding[];
  /** 4.3.0: the last moves everyone saw (draws from the pile without the card). */
  feed?: play.FeedEntry[];
  /** The round that just ended (shown until the next one is dealt). */
  lastRound: { winnerId: string | null; instantHand: boolean; points: Record<string, number> } | null;
}

export type LiveError =
  | 'not_found'
  | 'not_host'
  | 'table_full'
  | 'already_started'
  | 'too_few_players'
  | 'not_seated'
  | 'not_your_turn'
  | 'wrong_phase'
  | 'rule_violation'
  | 'invalid_move'
  | 'rate_limited'
  | 'unknown_message'
  | 'not_ready'
  | 'kicked'
  | 'blocked'
  | 'limit_public'
  | 'limit_tables'
  | 'value_range'
  | 'not_bot';

export class LiveFailure extends Error {
  constructor(
    readonly code: LiveError,
    readonly detail?: unknown,
  ) {
    super(code);
  }
}

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
/**
 * After someone goes out (4.0.3) the table stays visible this long, so everyone can check the
 * melds; then the round's result is shown before the next round is dealt.
 */
export const ROUND_REVIEW_MS = 15_000;
/** Whole pause after a round before the next one is dealt (no challenges online). */
export const ROUND_PAUSE_MS = ROUND_REVIEW_MS + 6000;
/** Finished tables are kept this long for late reconnects. */
const KEEP_FINISHED_MS = 10 * 60 * 1000;

export interface TableEvents {
  /** Something changed: send fresh views to everyone at the table. */
  changed(table: Table): void;
  /** A finished game, to be stored for the statistics. */
  finished(table: Table, game: PlayGame): void;
  quick(table: Table, fromUserId: string, key: string): void;
  /** The table is gone for these users (closed, expired or kicked). */
  closed?(table: Table, userIds: string[], reason: 'expired' | 'kicked'): void;
  /** A public table appeared, changed or disappeared (lobby). */
  lobbyChanged?(): void;
  /** The table is gone (delete it from storage). */
  removed?(table: Table): void;
  /** The player often leaves games (leave mark, 3.7.1). */
  leaver?(userId: string): boolean;
  /** Notifications (3.4): it is this player's turn; the game started; 1 hour left. */
  turnStarted?(table: Table, userId: string): void;
  started?(table: Table): void;
  warn?(table: Table, userId: string): void;
  /** Time zone of a player (night rest), default Europe/Berlin. */
  timeZoneOf?(userId: string): string;
}

/** Bots have ids no account can have (accounts never contain "~"). */
export const isBotId = (userId: string) => userId.startsWith('bot~');

/** A seat for a computer opponent (3.9.0): always there and ready. */
function botSeat(table: { seats: Seat[] }, level: play.BotLevel): Seat {
  const name = play.BOT_NAMES.find((n) => !table.seats.some((s) => s.bot && s.name === n)) ?? play.BOT_NAMES[0];
  let k = 1;
  while (table.seats.some((s) => s.userId === `bot~${k}`)) k++;
  return { userId: `bot~${k}`, name, connections: 1, awaySince: null, missed: 0, ready: true, bot: level };
}

/**
 * 4.0.0: the hard computer opponents think ahead (see core `bot.ts`). The server plays the bots
 * of all tables in one process, so each decision gets less time here than in the app.
 */
export const SERVER_BOT_THINKING_MS = 80;
play.setBotThinking({ maxMs: SERVER_BOT_THINKING_MS, minSamples: 2 });

export class TableManager {
  private readonly tables = new Map<string, Table>();
  private readonly byCode = new Map<string, string>();
  private nextId = 1;

  constructor(
    private readonly events: TableEvents,
    private readonly rng: play.RandomSource = play.secureRandom,
  ) {}

  all(): Table[] {
    return [...this.tables.values()];
  }

  get(tableId: string): Table | undefined {
    return this.tables.get(tableId);
  }

  /** Tables a user sits at (for reconnects). */
  tablesOf(userId: string): Table[] {
    return [...this.tables.values()].filter((t) => t.seats.some((s) => s.userId === userId));
  }

  private newCode(): string {
    for (;;) {
      const code = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
      if (!this.byCode.has(code)) return code;
    }
  }

  /** Tables where the user still has a seat (waiting, or playing and not left). */
  activeSeats(userId: string): Table[] {
    return [...this.tables.values()].filter(
      (t) =>
        t.status !== 'finished' &&
        t.seats.some((s) => s.userId === userId) &&
        !(t.game?.players.find((p) => p.id === userId)?.leftInRound !== undefined),
    );
  }

  private checkSeatLimit(userId: string, mode: Table['mode']) {
    const max = mode === 'slow' ? LOBBY_LIMITS.slowSeats : LOBBY_LIMITS.seats;
    if (this.activeSeats(userId).filter((t) => t.mode === mode).length >= max) throw new LiveFailure('limit_tables');
  }

  private checkPublicLimit(userId: string, except?: Table) {
    const own = [...this.tables.values()].filter((t) => t !== except && t.public && t.hostId === userId && t.status !== 'finished');
    if (own.length >= LOBBY_LIMITS.ownPublic) throw new LiveFailure('limit_public');
  }

  /** Open public tables with free seats (the socket layer adds names and values). */
  publicTables(): Table[] {
    return [...this.tables.values()].filter((t) => t.public && t.status === 'waiting' && t.seats.length < ONLINE_MAX_PLAYERS);
  }

  create(
    userId: string,
    name: string,
    now: number,
    options: Partial<RuleOptions> = {},
    timerSeconds = ONLINE_TIMER_DEFAULT,
    extra: {
      public?: boolean;
      autoStart?: number | null;
      mode?: 'live' | 'slow';
      turnHours?: number;
      minValue?: number | null;
      maxValue?: number | null;
      /** Opened by the automatic search: no seat limit check, private. */
      matched?: boolean;
    } = {},
  ): Table {
    const mode = extra.mode === 'slow' ? 'slow' : 'live';
    const turnHours =
      mode === 'slow' ? ((SLOW_TURN_HOURS as readonly number[]).includes(extra.turnHours ?? -1) ? extra.turnHours! : SLOW_TURN_DEFAULT) : null;
    if (!extra.matched) {
      this.checkSeatLimit(userId, mode);
      if (extra.public) this.checkPublicLimit(userId);
    }
    // Only real rule options; checking is always on online. Practice hints only at private tables
    // the host opened (not public, not from the search); such games are not stored or rated.
    const base = defaultOptions();
    const opts: RuleOptions = { ...base };
    for (const k of Object.keys(base) as (keyof RuleOptions)[]) {
      const v = options[k];
      if (v !== undefined && typeof v === typeof base[k]) (opts as unknown as Record<string, unknown>)[k] = v;
    }
    opts.autoValidation = true;
    opts.practiceMode = options.practiceMode === true && !extra.public && !extra.matched;
    opts.customRounds = false;
    opts.turnTimerSeconds = timerSeconds;
    const table: Table = {
      id: `t${this.nextId++}-${randomInt(1e9).toString(36)}`,
      code: this.newCode(),
      hostId: userId,
      status: 'waiting',
      seats: [{ userId, name, connections: 0, awaySince: null, missed: 0, ready: false }],
      options: opts,
      timerSeconds,
      game: null,
      deadline: null,
      nextRoundAt: null,
      createdAt: now,
      finishedAt: null,
      quick: new Map(),
      public: !!extra.public,
      autoStart: extra.autoStart ?? null,
      kicked: new Set(),
      mode,
      turnHours,
      turnOf: null,
      warned: false,
      invited: new Set(),
      minValue: extra.minValue ?? null,
      maxValue: extra.maxValue ?? null,
      matched: !!extra.matched,
    };
    this.tables.set(table.id, table);
    this.byCode.set(table.code, table.id);
    if (table.public) this.events.lobbyChanged?.();
    return table;
  }

  /** The table behind a code (for the block check before joining). */
  byCodeOf(code: string): Table | undefined {
    const id = this.byCode.get(code.toUpperCase().replace(/[^0-9A-Z]/g, ''));
    return id ? this.tables.get(id) : undefined;
  }

  join(code: string, userId: string, name: string, now = Date.now()): Table {
    const table = this.byCodeOf(code);
    if (!table) throw new LiveFailure('not_found');
    return this.seat(table, userId, name, now);
  }

  /** Take a seat at a public table from the lobby, or at a table one was invited to. */
  sit(tableId: string, userId: string, name: string, now = Date.now()): Table {
    const table = this.tables.get(tableId);
    if (!table || (!table.public && !table.invited.has(userId))) throw new LiveFailure('not_found');
    return this.seat(table, userId, name, now);
  }

  private seat(table: Table, userId: string, name: string, now: number): Table {
    if (table.seats.some((s) => s.userId === userId)) return table;
    if (table.kicked.has(userId)) throw new LiveFailure('kicked');
    if (table.status !== 'waiting') throw new LiveFailure('already_started');
    if (table.seats.length >= ONLINE_MAX_PLAYERS) throw new LiveFailure('table_full');
    this.checkSeatLimit(userId, table.mode);
    table.seats.push({ userId, name, connections: 0, awaySince: null, missed: 0, ready: false });
    this.waitingChanged(table, now);
    return table;
  }

  /** After a change in the waiting room: auto start, lobby, views. */
  private waitingChanged(table: Table, now: number) {
    if (
      table.status === 'waiting' &&
      table.autoStart !== null &&
      table.seats.length >= table.autoStart &&
      table.seats.every((s) => s.ready)
    ) {
      this.begin(table, now);
      return;
    }
    if (table.public) this.events.lobbyChanged?.();
    this.events.changed(table);
  }

  ready(tableId: string, userId: string, ready: boolean, now: number): void {
    const table = this.require(tableId);
    const seat = this.seated(table, userId);
    if (table.status !== 'waiting') throw new LiveFailure('already_started');
    seat.ready = ready;
    this.waitingChanged(table, now);
  }

  settings(
    tableId: string,
    userId: string,
    s: { public?: boolean; autoStart?: number | null; minValue?: number | null; maxValue?: number | null },
    now: number,
  ): void {
    const table = this.require(tableId);
    if (table.hostId !== userId) throw new LiveFailure('not_host');
    if (table.status !== 'waiting') throw new LiveFailure('already_started');
    const wasPublic = table.public;
    if (s.public === true && !table.public) this.checkPublicLimit(userId, table);
    if (s.public !== undefined) table.public = s.public;
    if (table.public) table.options = { ...table.options, practiceMode: false };
    if (s.autoStart !== undefined) table.autoStart = s.autoStart;
    if (s.minValue !== undefined) table.minValue = s.minValue;
    if (s.maxValue !== undefined) table.maxValue = s.maxValue;
    if (wasPublic && !table.public) this.events.lobbyChanged?.();
    this.waitingChanged(table, now);
  }

  /** A seated player invites someone (the socket layer checks they follow each other). */
  invite(tableId: string, userId: string, target: string): Table {
    const table = this.require(tableId);
    this.seated(table, userId);
    if (table.status !== 'waiting') throw new LiveFailure('already_started');
    if (table.kicked.has(target)) throw new LiveFailure('kicked');
    table.invited.add(target);
    return table;
  }

  /** Can this user sit down here right now (friends list)? */
  canSit(table: Table, userId: string): boolean {
    return (
      table.status === 'waiting' &&
      (table.public || table.invited.has(userId)) &&
      !table.kicked.has(userId) &&
      table.seats.length < ONLINE_MAX_PLAYERS &&
      !table.seats.some((s) => s.userId === userId)
    );
  }

  /** Is this value inside the table's range (3.5)? */
  valueFits(table: Table, value: number): boolean {
    return (table.minValue === null || value >= table.minValue) && (table.maxValue === null || value <= table.maxValue);
  }

  /** A table for a match of the automatic search: everyone seated and ready, started at once. */
  createMatched(
    players: { userId: string; name: string }[],
    s: { mode: 'live' | 'slow'; turn: number; robberRummy: boolean; bots?: { count: number; level: play.BotLevel } },
    now: number,
  ): Table {
    const [first, ...rest] = players;
    const table = this.create(
      first!.userId,
      first!.name,
      now,
      { robberRummy: s.robberRummy },
      s.mode === 'live' ? s.turn : ONLINE_TIMER_DEFAULT,
      { mode: s.mode, turnHours: s.mode === 'slow' ? s.turn : undefined, matched: true },
    );
    for (const p of rest) table.seats.push({ userId: p.userId, name: p.name, connections: 0, awaySince: null, missed: 0, ready: true });
    // The search filled up with computer opponents (3.9.0).
    for (let i = 0; i < (s.bots?.count ?? 0) && table.seats.length < ONLINE_MAX_PLAYERS; i++) table.seats.push(botSeat(table, s.bots!.level));
    for (const seat of table.seats) seat.ready = true;
    return this.begin(table, now);
  }

  /** The host fills a free seat with a computer opponent (3.9.0). */
  addBot(tableId: string, hostId: string, level: play.BotLevel, now: number): Table {
    const table = this.require(tableId);
    if (table.hostId !== hostId) throw new LiveFailure('not_host');
    if (table.status !== 'waiting') throw new LiveFailure('already_started');
    if (table.seats.length >= ONLINE_MAX_PLAYERS) throw new LiveFailure('table_full');
    table.seats.push(botSeat(table, level));
    this.waitingChanged(table, now);
    return table;
  }

  /** The host changes the level of a computer opponent in the waiting room. */
  botLevel(tableId: string, hostId: string, botId: string, level: play.BotLevel, now: number): void {
    const table = this.require(tableId);
    if (table.hostId !== hostId) throw new LiveFailure('not_host');
    if (table.status !== 'waiting') throw new LiveFailure('already_started');
    const seat = this.seated(table, botId);
    if (!seat.bot) throw new LiveFailure('not_bot');
    seat.bot = level;
    this.waitingChanged(table, now);
  }

  kick(tableId: string, hostId: string, target: string, now: number): void {
    const table = this.require(tableId);
    if (table.hostId !== hostId) throw new LiveFailure('not_host');
    if (table.status !== 'waiting') throw new LiveFailure('already_started');
    if (target === hostId) return;
    this.seated(table, target);
    const wasBot = !!this.seated(table, target).bot;
    table.seats = table.seats.filter((s) => s.userId !== target);
    if (!wasBot) {
      table.kicked.add(target);
      table.invited.delete(target);
      this.events.closed?.(table, [target], 'kicked');
    }
    this.waitingChanged(table, now);
  }

  private seated(table: Table, userId: string): Seat {
    const seat = table.seats.find((s) => s.userId === userId);
    if (!seat) throw new LiveFailure('not_seated');
    return seat;
  }

  start(tableId: string, userId: string, now: number): Table {
    const table = this.require(tableId);
    if (table.hostId !== userId) throw new LiveFailure('not_host');
    if (table.status !== 'waiting') throw new LiveFailure('already_started');
    if (table.seats.length < 2) throw new LiveFailure('too_few_players');
    // Everyone else must be ready; the host starting counts as ready.
    if (table.seats.some((s) => s.userId !== userId && !s.ready)) throw new LiveFailure('not_ready');
    return this.begin(table, now);
  }

  private begin(table: Table, now: number): Table {
    if (table.seats.length < 2) throw new LiveFailure('too_few_players');
    table.game = play.newPlayGame(
      {
        id: `online-${table.id}`,
        now: new Date(now).toISOString(),
        players: table.seats.map((s) =>
          s.bot ? { id: s.userId, name: s.name, bot: s.bot } : { id: s.userId, name: s.name, accountId: s.userId },
        ),
        // In multiplayer the first dealer is chosen at random (rulebook 2).
        firstDealer: this.rng.int(table.seats.length),
        rounds: standardRounds(),
        options: table.options,
      },
      this.rng,
    );
    table.status = 'playing';
    this.events.started?.(table);
    this.newDeadline(table, now);
    if (table.public) this.events.lobbyChanged?.();
    this.events.changed(table);
    return table;
  }

  /** In the waiting room: give up the seat. During a game: leave it (rulebook 8.1). */
  leave(tableId: string, userId: string, now: number): void {
    const table = this.require(tableId);
    this.seated(table, userId);
    if (table.status === 'waiting') {
      table.seats = table.seats.filter((s) => s.userId !== userId);
      // Only bots left: the table closes.
      const humans = table.seats.filter((s) => !s.bot);
      if (humans.length === 0) return this.remove(table);
      if (table.hostId === userId) table.hostId = humans[0]!.userId;
      this.waitingChanged(table, now);
      return;
    }
    if (table.status === 'playing') this.leaveGame(table, userId, now);
  }

  private leaveGame(table: Table, userId: string, now: number) {
    const g = table.game!;
    if (g.players.find((p) => p.id === userId)?.leftInRound !== undefined) return;
    const wasCurrent = g.round && g.players[g.round.current]?.id === userId;
    table.game = play.leaveGame(g, userId, new Date(now).toISOString());
    // Only bots play on: the game ends here (nobody would watch it).
    const people = table.game.players.filter((p) => !p.bot && p.leftInRound === undefined);
    if (!table.game.finished && people.length === 0) {
      table.game = { ...table.game, round: null, finished: true, finishedAt: new Date(now).toISOString() };
    }
    if (wasCurrent) this.newDeadline(table, now);
    this.afterChange(table, now);
  }

  draw(tableId: string, userId: string, source: 'pile' | 'discard', now: number): void {
    const table = this.playing(tableId, userId);
    table.game = this.guard(() => play.draw(table.game!, userId, source, this.rng));
    this.events.changed(table);
    void now;
  }

  turn(tableId: string, userId: string, turn: play.TurnInput, now: number): void {
    const table = this.playing(tableId, userId);
    table.game = this.guard(() => play.playTurn(table.game!, userId, turn, new Date(now).toISOString()));
    this.seated(table, userId).missed = 0;
    this.newDeadline(table, now);
    this.afterChange(table, now);
  }

  quick(tableId: string, userId: string, key: string, now: number): void {
    const table = this.require(tableId);
    this.seated(table, userId);
    if (!(QUICK_MESSAGES as readonly string[]).includes(key) && !(QUICK_EMOJIS as readonly string[]).includes(key)) {
      throw new LiveFailure('unknown_message');
    }
    // At most 1 every 3 seconds and 10 per minute.
    const recent = (table.quick.get(userId) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= 10 || (recent.length && now - recent.at(-1)! < 3000)) throw new LiveFailure('rate_limited');
    table.quick.set(userId, [...recent, now]);
    this.events.quick(table, userId, key);
  }

  /** A socket of the user opened (true) or closed (false). */
  connection(tableId: string, userId: string, open: boolean, now: number): void {
    const table = this.tables.get(tableId);
    const seat = table?.seats.find((s) => s.userId === userId);
    if (!table || !seat) return;
    seat.connections = Math.max(0, seat.connections + (open ? 1 : -1));
    seat.awaySince = seat.connections > 0 ? null : (seat.awaySince ?? now);
    this.events.changed(table);
  }

  /** Called about once a second: timers, away players, next rounds, clean-up. */
  tick(now: number): void {
    for (const table of [...this.tables.values()]) {
      if (table.status === 'finished') {
        if (now - (table.finishedAt ?? now) > KEEP_FINISHED_MS) this.remove(table);
        continue;
      }
      if (table.status === 'waiting') {
        const expired = now - table.createdAt >= LOBBY_LIMITS.waitingMinutes * 60_000;
        const people = table.seats.filter((s) => !s.bot);
        if (expired || people.every((s) => s.awaySince !== null && now - s.awaySince > ONLINE_AWAY_MINUTES * 60_000)) {
          this.events.closed?.(table, table.seats.map((s) => s.userId), 'expired');
          this.remove(table);
          continue;
        }
        // Host away for 2 minutes: the next connected player becomes host.
        const host = table.seats.find((s) => s.userId === table.hostId);
        if (host?.awaySince != null && now - host.awaySince >= LOBBY_LIMITS.hostAwayMinutes * 60_000) {
          const next = table.seats.find((s) => s.userId !== table.hostId && !s.bot && s.connections > 0);
          if (next) {
            table.hostId = next.userId;
            this.waitingChanged(table, now);
          }
        }
        continue;
      }
      const g = table.game!;
      // Away for too long: has left the game (live only – slow tables are played without staying connected).
      if (table.mode === 'live') {
        for (const s of table.seats) {
          if (!s.bot && s.awaySince !== null && now - s.awaySince >= ONLINE_AWAY_MINUTES * 60_000) this.leaveGame(table, s.userId, now);
        }
      }
      if (table.status !== 'playing' || !table.game?.round) continue;
      const round = table.game.round;
      if (round.phase === 'over') {
        if (table.nextRoundAt !== null && now >= table.nextRoundAt) {
          table.nextRoundAt = null;
          table.game = play.finishRound(table.game, this.rng, new Date(now).toISOString());
          this.newDeadline(table, now);
          this.afterChange(table, now);
        }
        continue;
      }
      // A computer opponent's turn (3.9.0): one step (draw, then the rest) every BOT_STEP_MS.
      const botSeatNow = table.seats.find((s) => s.userId === table.game!.players[round.current]!.id && s.bot);
      if (botSeatNow) {
        if (table.botAt == null) table.botAt = now + play.BOT_STEP_MS;
        else if (now >= table.botAt) {
          table.botAt = null;
          this.botStep(table, botSeatNow.userId, now);
        }
        continue;
      }
      table.botAt = null;
      // Slow tables: 1 hour left for the current turn.
      if (table.mode === 'slow' && !table.warned && table.deadline !== null && now >= table.deadline - SLOW_WARN_MS && now < table.deadline) {
        table.warned = true;
        this.events.warn?.(table, g.players[round.current]!.id);
      }
      if (table.deadline !== null && now >= table.deadline) {
        const current = g.players[round.current]!.id;
        const seat = table.seats.find((s) => s.userId === current)!;
        table.game = play.autoTurn(table.game, current, this.rng, new Date(now).toISOString());
        seat.missed += 1;
        this.newDeadline(table, now);
        if (seat.missed >= ONLINE_MISSED_TURNS) this.leaveGame(table, current, now);
        else this.afterChange(table, now);
      }
    }
  }

  /** One step of a computer opponent; every turn is checked before it is played (no wrong moves). */
  private botStep(table: Table, botId: string, now: number) {
    const g = table.game!;
    const iso = new Date(now).toISOString();
    try {
      if (g.round!.phase === 'draw') {
        table.game = play.draw(g, botId, play.botDraw(g, botId, this.rng), this.rng);
        this.events.changed(table);
        return;
      }
      table.game = play.playTurn(g, botId, play.botTurn(g, botId, this.rng), iso);
    } catch {
      // Should not happen; play on like the turn timer does.
      table.game = play.autoTurn(g, botId, this.rng, iso);
    }
    this.newDeadline(table, now);
    this.afterChange(table, now);
  }

  /** A new turn: its deadline (slow tables: awake time of the player to move) and "your turn". */
  private newDeadline(table: Table, now: number) {
    const g = table.game;
    const current = g?.round && g.round.phase !== 'over' ? g.players[g.round.current]?.id ?? null : null;
    table.warned = false;
    if (table.mode === 'slow' && current) {
      const tz = this.events.timeZoneOf?.(current) ?? 'Europe/Berlin';
      table.deadline = addAwakeTime(now, (table.turnHours ?? SLOW_TURN_DEFAULT) * 3_600_000, tz);
    } else {
      table.deadline = now + table.timerSeconds * 1000;
    }
    if (current && current !== table.turnOf) {
      table.turnOf = current;
      if (!isBotId(current)) this.events.turnStarted?.(table, current);
    }
  }

  private afterChange(table: Table, now: number) {
    const g = table.game!;
    if (g.finished) {
      table.status = 'finished';
      table.finishedAt = now;
      table.deadline = null;
      this.events.finished(table, g);
    } else if (g.round?.phase === 'over' && table.nextRoundAt === null) {
      table.nextRoundAt = now + ROUND_PAUSE_MS;
      table.deadline = null;
    }
    this.events.changed(table);
  }

  private guard<T>(fn: () => T): T {
    try {
      return fn();
    } catch (e) {
      if (e instanceof play.RuleViolationError) throw new LiveFailure('rule_violation', e.violations);
      if (e instanceof play.TurnError) {
        if (e.code === 'not_your_turn') throw new LiveFailure('not_your_turn');
        if (e.code.startsWith('wrong_phase')) throw new LiveFailure('wrong_phase');
        throw new LiveFailure('invalid_move', e.code);
      }
      throw e;
    }
  }

  private require(tableId: string): Table {
    const t = this.tables.get(tableId);
    if (!t) throw new LiveFailure('not_found');
    return t;
  }

  private playing(tableId: string, userId: string): Table {
    const t = this.require(tableId);
    this.seated(t, userId);
    if (t.status !== 'playing' || !t.game?.round) throw new LiveFailure('wrong_phase');
    return t;
  }

  private remove(table: Table) {
    this.tables.delete(table.id);
    this.byCode.delete(table.code);
    this.events.removed?.(table);
    if (table.public) this.events.lobbyChanged?.();
  }

  /** Everything needed to restore the table after a restart (3.4: all tables are stored). */
  snapshot(table: Table): TableSnapshot {
    const { quick: _q, kicked, invited, seats, ...rest } = table;
    void _q;
    return {
      ...rest,
      kicked: [...kicked],
      invited: [...invited],
      seats: seats.map((s) => ({ userId: s.userId, name: s.name, missed: s.missed, ready: s.ready, ...(s.bot ? { bot: s.bot } : {}) })),
    };
  }

  /** Brings a stored table back; nobody is connected yet (live: the 5-minute rule starts now). */
  restore(snap: TableSnapshot, now: number): Table {
    const table: Table = {
      ...snap,
      kicked: new Set(snap.kicked),
      invited: new Set(snap.invited ?? []),
      minValue: snap.minValue ?? null,
      maxValue: snap.maxValue ?? null,
      matched: snap.matched ?? false,
      quick: new Map(),
      botAt: null,
      seats: snap.seats.map((s) => (s.bot ? { ...s, connections: 1, awaySince: null } : { ...s, connections: 0, awaySince: now })),
    };
    this.tables.set(table.id, table);
    this.byCode.set(table.code, table.id);
    const n = Number(/^t(\d+)-/.exec(table.id)?.[1] ?? 0);
    if (n >= this.nextId) this.nextId = n + 1;
    return table;
  }

  /** The view of `userId` (only their own cards). */
  view(table: Table, userId: string): TableView {
    const g = table.game;
    const left = new Set(g?.players.filter((p) => p.leftInRound !== undefined).map((p) => p.id) ?? []);
    const def = defaultOptions();
    const changed: Partial<RuleOptions> = {};
    for (const k of Object.keys(def) as (keyof RuleOptions)[]) {
      if (table.options[k] !== def[k]) (changed as Record<string, unknown>)[k] = table.options[k];
    }
    return {
      id: table.id,
      code: table.code,
      hostId: table.hostId,
      status: table.status,
      seats: table.seats.map((s) => ({
        userId: s.userId,
        name: s.name,
        connected: s.connections > 0,
        left: left.has(s.userId),
        ready: s.ready,
        ...(s.bot ? { bot: s.bot } : {}),
        ...(!s.bot && this.events.leaver?.(s.userId) ? { leaver: true } : {}),
      })),
      public: table.public,
      autoStart: table.autoStart,
      mode: table.mode,
      turnHours: table.turnHours,
      minValue: table.minValue,
      maxValue: table.maxValue,
      matched: table.matched,
      timerSeconds: table.timerSeconds,
      options: changed,
      deadline: table.deadline === null ? null : new Date(table.deadline).toISOString(),
      reviewUntil: table.nextRoundAt === null ? null : new Date(table.nextRoundAt - ROUND_PAUSE_MS + ROUND_REVIEW_MS).toISOString(),
      game: g ? playerView(g, userId) : null,
    };
  }
}

function playerView(g: PlayGame, userId: string): PlayerView {
  const r = g.round;
  const last = g.results.at(-1);
  const results = g.results.map((x) => ({ winnerId: x.winnerId, points: x.points }));
  const standings = play.playStandings(g);
  if (!r) {
    return {
      roundIndex: g.results.length,
      totalRounds: g.rounds.length,
      contract: null,
      dealer: null,
      current: null,
      phase: 'finished',
      hand: [],
      handSizes: {},
      cameOut: {},
      melds: [],
      discardTop: null,
      drawPileSize: 0,
      results,
      standings,
      lastRound: last ? { winnerId: last.winnerId, instantHand: last.instantHand, points: last.points } : null,
    };
  }
  const over = r.phase === 'over' ? play.scoreRound(g, r) : null;
  return {
    roundIndex: r.index,
    totalRounds: g.rounds.length,
    contract: g.rounds[r.index]?.contract ?? null,
    dealer: g.players[r.dealer]?.id ?? null,
    current: g.players[r.current]?.id ?? null,
    phase: r.phase,
    hand: [...(r.hands[userId] ?? [])],
    handSizes: Object.fromEntries(Object.entries(r.hands).map(([id, h]) => [id, h.length])),
    cameOut: { ...r.cameOut },
    melds: r.melds,
    discardTop: r.discardPile.at(-1) ?? null,
    drawPileSize: r.drawPile.length,
    nextMeldNo: r.nextMeldNo,
    lastDrawn: r.phase === 'play' && g.players[r.current]?.id === userId ? (r.lastDrawn ?? null) : null,
    feed: r.feed ?? [],
    results,
    standings,
    lastRound: over ? { winnerId: over.winnerId, instantHand: over.instantHand, points: over.points } : null,
  };
}
