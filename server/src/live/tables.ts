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
 */
import {
  ONLINE_AWAY_MINUTES,
  ONLINE_MAX_PLAYERS,
  ONLINE_MISSED_TURNS,
  ONLINE_TIMER_DEFAULT,
  QUICK_EMOJIS,
  QUICK_MESSAGES,
} from '@romme/api';
import { defaultOptions, play, standardRounds, type RuleOptions } from '@romme/core';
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
}

/** What a player sees of a table (no other player's cards). */
export interface TableView {
  id: string;
  code: string;
  hostId: string;
  status: Table['status'];
  seats: { userId: string; name: string; connected: boolean; left: boolean }[];
  timerSeconds: number;
  options: Partial<RuleOptions>;
  deadline: string | null;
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
  /** Points per round so far (by user id). */
  results: { winnerId: string | null; points: Record<string, number> }[];
  standings: play.PlayStanding[];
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
  | 'unknown_message';

export class LiveFailure extends Error {
  constructor(
    readonly code: LiveError,
    readonly detail?: unknown,
  ) {
    super(code);
  }
}

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
/** Pause after a round before the next one is dealt (no challenges online). */
export const ROUND_PAUSE_MS = 6000;
/** Finished tables are kept this long for late reconnects. */
const KEEP_FINISHED_MS = 10 * 60 * 1000;

export interface TableEvents {
  /** Something changed: send fresh views to everyone at the table. */
  changed(table: Table): void;
  /** A finished game, to be stored for the statistics. */
  finished(table: Table, game: PlayGame): void;
  quick(table: Table, fromUserId: string, key: string): void;
}

export class TableManager {
  private readonly tables = new Map<string, Table>();
  private readonly byCode = new Map<string, string>();
  private nextId = 1;

  constructor(
    private readonly events: TableEvents,
    private readonly rng: play.RandomSource = play.secureRandom,
  ) {}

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

  create(userId: string, name: string, now: number, options: Partial<RuleOptions> = {}, timerSeconds = ONLINE_TIMER_DEFAULT): Table {
    // Only real rule options; checking is always on online, practice mode is not offered.
    const base = defaultOptions();
    const opts: RuleOptions = { ...base };
    for (const k of Object.keys(base) as (keyof RuleOptions)[]) {
      const v = options[k];
      if (v !== undefined && typeof v === typeof base[k]) (opts as unknown as Record<string, unknown>)[k] = v;
    }
    opts.autoValidation = true;
    opts.practiceMode = false;
    opts.customRounds = false;
    opts.turnTimerSeconds = timerSeconds;
    const table: Table = {
      id: `t${this.nextId++}-${randomInt(1e9).toString(36)}`,
      code: this.newCode(),
      hostId: userId,
      status: 'waiting',
      seats: [{ userId, name, connections: 0, awaySince: null, missed: 0 }],
      options: opts,
      timerSeconds,
      game: null,
      deadline: null,
      nextRoundAt: null,
      createdAt: now,
      finishedAt: null,
      quick: new Map(),
    };
    this.tables.set(table.id, table);
    this.byCode.set(table.code, table.id);
    return table;
  }

  join(code: string, userId: string, name: string): Table {
    const id = this.byCode.get(code.toUpperCase().replace(/[^0-9A-Z]/g, ''));
    const table = id ? this.tables.get(id) : undefined;
    if (!table) throw new LiveFailure('not_found');
    if (table.seats.some((s) => s.userId === userId)) return table;
    if (table.status !== 'waiting') throw new LiveFailure('already_started');
    if (table.seats.length >= ONLINE_MAX_PLAYERS) throw new LiveFailure('table_full');
    table.seats.push({ userId, name, connections: 0, awaySince: null, missed: 0 });
    this.events.changed(table);
    return table;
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
    table.game = play.newPlayGame(
      {
        id: `online-${table.id}`,
        now: new Date(now).toISOString(),
        players: table.seats.map((s) => ({ id: s.userId, name: s.name, accountId: s.userId })),
        // In multiplayer the first dealer is chosen at random (rulebook 2).
        firstDealer: this.rng.int(table.seats.length),
        rounds: standardRounds(),
        options: table.options,
      },
      this.rng,
    );
    table.status = 'playing';
    table.deadline = now + table.timerSeconds * 1000;
    this.events.changed(table);
    return table;
  }

  /** In the waiting room: give up the seat. During a game: leave it (rulebook 8.1). */
  leave(tableId: string, userId: string, now: number): void {
    const table = this.require(tableId);
    this.seated(table, userId);
    if (table.status === 'waiting') {
      table.seats = table.seats.filter((s) => s.userId !== userId);
      if (table.seats.length === 0) return this.remove(table);
      if (table.hostId === userId) table.hostId = table.seats[0]!.userId;
      this.events.changed(table);
      return;
    }
    if (table.status === 'playing') this.leaveGame(table, userId, now);
  }

  private leaveGame(table: Table, userId: string, now: number) {
    const g = table.game!;
    if (g.players.find((p) => p.id === userId)?.leftInRound !== undefined) return;
    const wasCurrent = g.round && g.players[g.round.current]?.id === userId;
    table.game = play.leaveGame(g, userId, new Date(now).toISOString());
    if (wasCurrent) table.deadline = now + table.timerSeconds * 1000;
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
    table.deadline = now + table.timerSeconds * 1000;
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
        if (table.seats.every((s) => s.awaySince !== null && now - s.awaySince > ONLINE_AWAY_MINUTES * 60_000)) this.remove(table);
        continue;
      }
      const g = table.game!;
      // Away for too long: has left the game.
      for (const s of table.seats) {
        if (s.awaySince !== null && now - s.awaySince >= ONLINE_AWAY_MINUTES * 60_000) this.leaveGame(table, s.userId, now);
      }
      if (table.status !== 'playing' || !table.game?.round) continue;
      const round = table.game.round;
      if (round.phase === 'over') {
        if (table.nextRoundAt !== null && now >= table.nextRoundAt) {
          table.nextRoundAt = null;
          table.game = play.finishRound(table.game, this.rng, new Date(now).toISOString());
          table.deadline = now + table.timerSeconds * 1000;
          this.afterChange(table, now);
        }
        continue;
      }
      if (table.deadline !== null && now >= table.deadline) {
        const current = g.players[round.current]!.id;
        const seat = table.seats.find((s) => s.userId === current)!;
        table.game = play.autoTurn(table.game, current, this.rng, new Date(now).toISOString());
        seat.missed += 1;
        table.deadline = now + table.timerSeconds * 1000;
        if (seat.missed >= ONLINE_MISSED_TURNS) this.leaveGame(table, current, now);
        else this.afterChange(table, now);
      }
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
      seats: table.seats.map((s) => ({ userId: s.userId, name: s.name, connected: s.connections > 0, left: left.has(s.userId) })),
      timerSeconds: table.timerSeconds,
      options: changed,
      deadline: table.deadline === null ? null : new Date(table.deadline).toISOString(),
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
    results,
    standings,
    lastRound: over ? { winnerId: over.winnerId, instantHand: over.instantHand, points: over.points } : null,
  };
}
