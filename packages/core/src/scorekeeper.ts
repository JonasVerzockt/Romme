/**
 * Score keeper for real games (phase 1a).
 *
 * Pure functions on a plain, serialisable data model – no UI, no storage.
 */
import { sumCards, type CardCounts } from './cards';
import { defaultOptions, type RuleOptions } from './options';
import { MAX_PLAYERS, MIN_PLAYERS } from './players';
import { standardRounds, type RoundDef } from './rounds';

export interface Player {
  id: string;
  name: string;
  /**
   * Index of the round in which the player left (score keeper: "player left").
   * The player takes no part from that round on and is not ranked (rulebook 8.1).
   */
  leftInRound?: number;
}

export interface PlayerEntry {
  /** Sum of the remaining cards as entered. Ignored for the player who went out. */
  points: number;
  /** Optional: the remaining cards that were tapped in. */
  cards?: CardCounts;
  /** Penalty points for false challenges (option 9.10). */
  penalty?: number;
}

export interface RoundResult {
  /** Player who went out (scores 0). */
  winnerId: string;
  /** The winner laid down everything at once (option 9.2). */
  instantHand: boolean;
  entries: Record<string, PlayerEntry>;
}

export interface ScoreGame {
  id: string;
  createdAt: string;
  updatedAt: string;
  /** Players in seating order, clockwise. */
  players: Player[];
  /** Index into players of the first dealer. */
  firstDealer: number;
  rounds: RoundDef[];
  options: RuleOptions;
  /** One result per completed round, in order. */
  results: RoundResult[];
}

export interface NewGameInput {
  id: string;
  now: string;
  players: Player[];
  firstDealer?: number;
  rounds?: RoundDef[];
  options?: Partial<RuleOptions>;
}

export function createGame(input: NewGameInput): ScoreGame {
  const players = input.players.map((p) => ({ id: p.id, name: p.name.trim() }));
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
    throw new RangeError(`Player count must be ${MIN_PLAYERS}–${MAX_PLAYERS}`);
  }
  if (players.some((p) => p.name === '')) throw new Error('Player names must not be empty');
  if (new Set(players.map((p) => p.id)).size !== players.length) {
    throw new Error('Player ids must be unique');
  }
  const firstDealer = input.firstDealer ?? 0;
  if (!Number.isInteger(firstDealer) || firstDealer < 0 || firstDealer >= players.length) {
    throw new RangeError('Invalid first dealer');
  }
  const rounds = input.rounds && input.rounds.length > 0 ? input.rounds : standardRounds();
  return {
    id: input.id,
    createdAt: input.now,
    updatedAt: input.now,
    players,
    firstDealer,
    rounds,
    options: { ...defaultOptions(), ...input.options },
    results: [],
  };
}

/** Is the player still playing in the given round? */
export function isActiveIn(player: Player, roundIndex: number): boolean {
  return player.leftInRound === undefined || roundIndex < player.leftInRound;
}

export function activePlayers(game: ScoreGame, roundIndex: number): Player[] {
  return game.players.filter((p) => isActiveIn(p, roundIndex));
}

function nextActiveIndex(game: ScoreGame, from: number, roundIndex: number): number {
  const n = game.players.length;
  for (let step = 1; step <= n; step++) {
    const i = (from + step) % n;
    if (isActiveIn(game.players[i]!, roundIndex)) return i;
  }
  return from;
}

/**
 * Dealer of a round: the first dealer starts, then it moves clockwise
 * to the next player who is still in the game (rulebook 2).
 */
export function dealerIndex(game: ScoreGame, roundIndex: number): number {
  let dealer = game.firstDealer;
  if (!isActiveIn(game.players[dealer]!, 0)) dealer = nextActiveIndex(game, dealer, 0);
  for (let r = 1; r <= roundIndex; r++) {
    dealer = nextActiveIndex(game, dealer, r);
  }
  return dealer;
}

/** Starting player: left of the dealer, receives 13 cards (rulebook 2). */
export function starterIndex(game: ScoreGame, roundIndex: number): number {
  return nextActiveIndex(game, dealerIndex(game, roundIndex), roundIndex);
}

export function currentRoundIndex(game: ScoreGame): number {
  return game.results.length;
}

export function isFinished(game: ScoreGame): boolean {
  return (
    game.results.length >= game.rounds.length ||
    activePlayers(game, game.results.length).length < MIN_PLAYERS
  );
}

/** Points of one player in one round (rulebook 8, options 9.2 and 9.10). */
export function playerRoundScore(
  game: ScoreGame,
  roundIndex: number,
  playerId: string,
): number | null {
  const result = game.results[roundIndex];
  const round = game.rounds[roundIndex];
  if (!result || !round) return null;
  const entry = result.entries[playerId];
  if (!entry) return null;
  const penalty = entry.penalty ?? 0;
  if (playerId === result.winnerId) return penalty;
  const doubled = game.options.instantHandBonus && result.instantHand && !round.isHand;
  return entry.points * (doubled ? 2 : 1) + penalty;
}

export function totals(game: ScoreGame): Record<string, number> {
  const sum: Record<string, number> = {};
  for (const p of game.players) {
    sum[p.id] = 0;
    game.results.forEach((_, r) => {
      sum[p.id]! += playerRoundScore(game, r, p.id) ?? 0;
    });
  }
  return sum;
}

export interface RankingRow {
  player: Player;
  total: number;
  /** 1-based place; equal totals share the same place (rulebook 8). */
  place: number;
}

/** Ranking of the players still in the game; players who left are not listed (8.1). */
export function ranking(game: ScoreGame): RankingRow[] {
  const t = totals(game);
  const rows = game.players
    .filter((p) => p.leftInRound === undefined)
    .map((player) => ({ player, total: t[player.id] ?? 0 }))
    .sort((a, b) => a.total - b.total);
  return rows.map((row) => ({
    ...row,
    place: 1 + rows.filter((o) => o.total < row.total).length,
  }));
}

export type ResultError =
  | 'roundOutOfRange'
  | 'winnerNotActive'
  | 'missingEntry'
  | 'invalidPoints'
  | 'invalidPenalty'
  | 'cardsMismatch';

/** Checks a round result before it is stored. Returns a list of problems. */
export function validateResult(
  game: ScoreGame,
  roundIndex: number,
  result: RoundResult,
): ResultError[] {
  const errors: ResultError[] = [];
  if (roundIndex < 0 || roundIndex >= game.rounds.length) return ['roundOutOfRange'];
  const active = activePlayers(game, roundIndex);
  if (!active.some((p) => p.id === result.winnerId)) errors.push('winnerNotActive');
  for (const p of active) {
    const e = result.entries[p.id];
    if (!e) {
      errors.push('missingEntry');
      continue;
    }
    if (p.id !== result.winnerId && (!Number.isInteger(e.points) || e.points < 0)) {
      errors.push('invalidPoints');
    }
    if (e.penalty !== undefined && (!Number.isInteger(e.penalty) || e.penalty < 0)) {
      errors.push('invalidPenalty');
    }
    if (e.cards && p.id !== result.winnerId && sumCards(e.cards) !== e.points) {
      errors.push('cardsMismatch');
    }
  }
  return [...new Set(errors)];
}

function normalise(game: ScoreGame, roundIndex: number, result: RoundResult): RoundResult {
  const entries: Record<string, PlayerEntry> = {};
  for (const p of activePlayers(game, roundIndex)) {
    const e = result.entries[p.id]!;
    const winner = p.id === result.winnerId;
    entries[p.id] = {
      points: winner ? 0 : e.points,
      ...(e.cards && !winner ? { cards: { ...e.cards } } : {}),
      ...(e.penalty ? { penalty: e.penalty } : {}),
    };
  }
  return {
    winnerId: result.winnerId,
    instantHand: game.options.instantHandBonus && result.instantHand,
    entries,
  };
}

function touch(game: ScoreGame, now: string): ScoreGame {
  return { ...game, updatedAt: now };
}

/** Adds the result of the current round. Returns a new game object. */
export function addResult(game: ScoreGame, result: RoundResult, now: string): ScoreGame {
  if (isFinished(game)) throw new Error('Game is finished');
  const r = currentRoundIndex(game);
  const errors = validateResult(game, r, result);
  if (errors.length) throw new Error(`Invalid result: ${errors.join(', ')}`);
  return touch({ ...game, results: [...game.results, normalise(game, r, result)] }, now);
}

/** Corrects a result that was already entered. */
export function updateResult(
  game: ScoreGame,
  roundIndex: number,
  result: RoundResult,
  now: string,
): ScoreGame {
  if (roundIndex < 0 || roundIndex >= game.results.length) throw new RangeError('No such round');
  const errors = validateResult(game, roundIndex, result);
  if (errors.length) throw new Error(`Invalid result: ${errors.join(', ')}`);
  const results = [...game.results];
  results[roundIndex] = normalise(game, roundIndex, result);
  return touch({ ...game, results }, now);
}

/**
 * Score keeper "player left" (rulebook 8.1): no penalty, nothing stored,
 * the player is no longer listed from the current round on.
 */
export function markPlayerLeft(game: ScoreGame, playerId: string, now: string): ScoreGame {
  const r = currentRoundIndex(game);
  const players = game.players.map((p) =>
    p.id === playerId && p.leftInRound === undefined ? { ...p, leftInRound: r } : p,
  );
  return touch({ ...game, players }, now);
}

/** Undo "player left", only possible before another round was entered. */
export function undoPlayerLeft(game: ScoreGame, playerId: string, now: string): ScoreGame {
  const r = currentRoundIndex(game);
  const players = game.players.map((p) =>
    p.id === playerId && p.leftInRound === r ? { id: p.id, name: p.name } : p,
  );
  return touch({ ...game, players }, now);
}
