/**
 * Playing a game by the rulebook on one device (phase 2).
 *
 * The state is plain, serialisable data (for autosave and later sync); all
 * functions return a new state and never change their input.
 *
 * A turn is played in two steps: `draw` (the card is revealed), then
 * `playTurn` with everything the player lays down and the discard. By
 * default wrong moves are allowed and only checked when someone challenges
 * (rulebook 7) – `challenge` then takes the whole turn back, except the
 * draw. With option 9.9 wrong turns are refused right away.
 */
import type { Suit } from '../cards';
import { defaultOptions, type RuleOptions } from '../options';
import { MAX_PLAYERS, MIN_PLAYERS, HAND_SIZE } from '../players';
import { standardRounds, type RoundDef } from '../rounds';
import { cardOf, fullDeck, isJoker, playingCardValue, rankIndex, type CardId } from './cards';
import { fulfils, isPlayableRound, requirementsOf } from './contract';
import {
  buildMeld,
  checkRun,
  checkSet,
  layOff,
  swapJoker,
  type LayoffInput,
  type Meld,
  type MeldInput,
  type MeldProblem,
  type MeldRules,
  type SwapInput,
} from './melds';
import { shuffle, type RandomSource } from './random';

/** After the draw pile ran empty this often, the round ends without a winner (rulebook 4). */
export const MAX_PILE_EMPTIED = 6;

export interface PlayPlayer {
  id: string;
  name: string;
  /** Account on the server, if the player is signed in (otherwise a guest). */
  accountId?: string;
  /** Index of the round in which the player left the game (rulebook 8.1). */
  leftInRound?: number;
  /** A computer opponent (3.8.0) and its level; the app plays its turns. */
  bot?: BotLevel;
  /** Without an account: the person who plays on this device (local statistics, 3.8.0). */
  me?: true;
}

/** `expert` (nightly): plays like `hard` and rates imagined tables with a neural network (valuenet.ts). */
export type BotLevel = 'easy' | 'medium' | 'hard' | 'expert';

/** Penalty for leaving (rulebook 8.1): this much more than the worst remaining player. */
export const LEAVE_PENALTY = 500;

/** Robber rummy (9.1): take cards from a combination on the table onto the workbench. */
export interface TakeInput {
  meldId: string;
  cards: CardId[];
}

export type TurnAction =
  | { type: 'meld'; meld: MeldInput }
  | { type: 'layoff'; layoff: LayoffInput }
  | { type: 'swap'; swap: SwapInput }
  | { type: 'take'; take: TakeInput };

export interface TurnInput {
  /** Applied in this order. */
  actions: TurnAction[];
  /** Every turn ends with a discard – also when going out. */
  discard: CardId;
}

/** A rule a turn breaks; found by `checkTurn` or when someone challenges. */
export type ViolationCode =
  | 'invalid_meld'
  | 'invalid_swap'
  | 'first_lap'
  | 'contract_not_met'
  | 'hand_not_all_laid'
  | 'discard_drawn_card'
  | 'discard_card_unused'
  | 'joker_discard'
  | 'joker_not_melded'
  | 'joker_moved';

export interface Violation {
  code: ViolationCode;
  meldId?: string;
  problems?: MeldProblem[];
}

/** A turn that cannot be played at all (UI error, not a rule question). */
export class TurnError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** Thrown by `playTurn` when option 9.9 refuses a wrong turn. */
export class RuleViolationError extends Error {
  constructor(readonly violations: Violation[]) {
    super(violations.map((v) => v.code).join(', '));
  }
}

export type RoundEvent =
  | { type: 'turn'; player: string; cameOut: boolean; wentOut: boolean }
  | { type: 'reshuffle' }
  | { type: 'wrong_move'; player: string; challenger: string; violations: Violation[] }
  | { type: 'false_challenge'; player: string; challenger: string }
  | { type: 'leave'; player: string }
  | { type: 'timeout'; player: string };

/**
 * 4.3.0: what everyone at the table saw, for the move history and the summary of going out.
 * A card drawn from the draw pile stays secret.
 */
export type FeedEntry =
  | { t: 'draw'; player: string; from: 'pile' }
  | { t: 'draw'; player: string; from: 'discard'; card: CardId }
  | {
      t: 'turn';
      player: string;
      /** Cards of each new combination. */
      melds: CardId[][];
      /** Cards laid off to combinations on the table. */
      layoffs: CardId[];
      /** Jokers taken from the table by swapping. */
      swaps: number;
      discard: CardId;
      cameOut: boolean;
      wentOut: boolean;
    };
/** How many entries the move history keeps per round. */
export const FEED_LENGTH = 40;

export interface LastTurn {
  player: string;
  /** Round state right after this player's draw, restored on a successful challenge. */
  before: RoundState;
  violations: Violation[];
  challenged: boolean;
}

export interface RoundState {
  index: number;
  /** Seat index of the dealer. */
  dealer: number;
  /** Top card = last element. */
  drawPile: CardId[];
  /** Top card = last element. */
  discardPile: CardId[];
  hands: Record<string, CardId[]>;
  melds: Meld[];
  nextMeldNo: number;
  /** Seat index of the player whose turn it is. */
  current: number;
  /** 'draw': waiting for the draw; 'play': drawn, now lay down and discard; 'over': round ended. */
  phase: 'draw' | 'play' | 'over';
  /** Completed turns per player in this round (0 = first lap). */
  turns: Record<string, number>;
  cameOut: Record<string, boolean>;
  /** Card taken from the discard pile in the current turn (rulebook 4, options 9.7). */
  drawnFromDiscard: CardId | null;
  /** The card drawn in the current turn (pile or discard), shown raised in the hand. */
  lastDrawn?: CardId | null;
  pileEmptied: number;
  /** The draw pile ran out for good: the round ends after the current turn. */
  endAfterTurn: boolean;
  lastTurn: LastTurn | null;
  winner: string | null;
  instantHand: boolean;
  /** Penalty points for false challenges (option 9.10). */
  penalties: Record<string, number>;
  log: RoundEvent[];
  /** 4.3.0: the last moves (optional: games saved before lack it). */
  feed?: FeedEntry[];
  /**
   * What everyone could see at the table (3.8.0, for strong computer opponents): the cards each
   * player took from the discard pile and the cards each player discarded in this round.
   */
  pickups?: Record<string, CardId[]>;
  discards?: Record<string, CardId[]>;
  /** For statistics (phase 2.6). Optional: games saved before 2.3.0 lack it. */
  stats?: Record<string, RoundPlayerStats>;
  startedAt?: string;
  endedAt?: string;
}

/** What a player did in one round – for statistics, not a move history. */
export interface RoundPlayerStats {
  turns: number;
  drawPile: number;
  drawDiscard: number;
  jokersLaid: number;
  jokersSwapped: number;
  jokersDiscarded: number;
  /** Combinations the player laid (new ones, not lay-offs). */
  melds: { kind: 'run' | 'set'; length: number }[];
}

function emptyStats(): RoundPlayerStats {
  return { turns: 0, drawPile: 0, drawDiscard: 0, jokersLaid: 0, jokersSwapped: 0, jokersDiscarded: 0, melds: [] };
}

export interface PlayRoundResult {
  /** null: the round ended without a winner (draw pile empty for the sixth time). */
  winnerId: string | null;
  instantHand: boolean;
  /** Points of each player in this round, including penalties. */
  points: Record<string, number>;
  /** Number of each player's cards left, for statistics. */
  cardsLeft: Record<string, number>;
  events: RoundEvent[];
  /** The cards each player was left with (statistics). */
  handsLeft?: Record<string, CardId[]>;
  stats?: Record<string, RoundPlayerStats>;
  startedAt?: string;
  endedAt?: string;
}

export interface PlayGame {
  version: 1;
  id: string;
  createdAt: string;
  updatedAt: string;
  /** In seating order, clockwise. */
  players: PlayPlayer[];
  rounds: RoundDef[];
  options: RuleOptions;
  firstDealer: number;
  results: PlayRoundResult[];
  round: RoundState | null;
  finished: boolean;
  /** When the last round ended (statistics). */
  finishedAt?: string;
  /** Server of the account that plays (statistics upload). */
  serverUrl?: string;
  /** Set once the summary was accepted by the server. */
  uploadedAt?: string;
}

export interface NewPlayGameInput {
  id: string;
  now: string;
  players: PlayPlayer[];
  /** Seat index of the first dealer (chosen by the players; random in multiplayer). */
  firstDealer: number;
  rounds?: RoundDef[];
  options?: Partial<RuleOptions>;
}

const clone = <T>(v: T): T => structuredClone(v);

/**
 * Copy of a round for a change (4.0.0: written out instead of structuredClone, many times
 * faster – computer opponents think ahead with it). Log entries and the saved state of the last
 * turn are never changed in place, so only their containers are copied.
 * A new field in RoundState that holds an object or array must be copied here too.
 */
function cloneRound(r: RoundState): RoundState {
  const copyLists = (o: Record<string, CardId[]>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, [...v]]));
  return {
    ...r,
    drawPile: [...r.drawPile],
    discardPile: [...r.discardPile],
    hands: copyLists(r.hands),
    melds: r.melds.map((m) => ({ ...m, cards: [...m.cards], faces: m.faces.map((f) => (f ? { ...f } : f)) })),
    turns: { ...r.turns },
    cameOut: { ...r.cameOut },
    penalties: { ...r.penalties },
    lastTurn: r.lastTurn ? { ...r.lastTurn } : null,
    log: [...r.log],
    ...(r.feed ? { feed: [...r.feed] } : {}),
    ...(r.pickups ? { pickups: copyLists(r.pickups) } : {}),
    ...(r.discards ? { discards: copyLists(r.discards) } : {}),
    ...(r.stats
      ? { stats: Object.fromEntries(Object.entries(r.stats).map(([k, v]) => [k, { ...v, melds: v.melds.map((m) => ({ ...m })) }])) }
      : {}),
  };
}

function meldRules(options: RuleOptions): MeldRules {
  return { limitedRunLength: options.limitedRunLength };
}

function roundDef(game: PlayGame, index: number): RoundDef {
  return game.rounds[index]!;
}

function isHandRound(game: PlayGame, index: number): boolean {
  return roundDef(game, index).isHand;
}

export function newPlayGame(input: NewPlayGameInput, rng: RandomSource): PlayGame {
  const n = input.players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new TurnError('player_count');
  if (new Set(input.players.map((p) => p.id)).size !== n) throw new TurnError('duplicate_player');
  if (!Number.isInteger(input.firstDealer) || input.firstDealer < 0 || input.firstDealer >= n) {
    throw new TurnError('invalid_dealer');
  }
  const rounds = input.rounds ?? standardRounds();
  // Custom rounds (option 9.13) need their combinations (or must be a hand round).
  if (rounds.length === 0 || !rounds.every(isPlayableRound)) throw new TurnError('rounds_not_playable');
  const game: PlayGame = {
    version: 1,
    id: input.id,
    createdAt: input.now,
    updatedAt: input.now,
    players: input.players.map((p) => ({ ...p })),
    rounds: rounds.map((r) => ({ ...r })),
    options: { ...defaultOptions(), ...input.options },
    firstDealer: input.firstDealer,
    results: [],
    round: null,
    finished: false,
  };
  return startRound(game, 0, rng, null, input.now);
}

function isActive(game: PlayGame, seat: number): boolean {
  return game.players[seat]!.leftInRound === undefined;
}

/** The next seat clockwise whose player is still in the game. */
function nextActive(game: PlayGame, seat: number): number {
  const n = game.players.length;
  for (let k = 1; k <= n; k++) {
    const s = (seat + k) % n;
    if (isActive(game, s)) return s;
  }
  return seat;
}

export function activePlayers(game: PlayGame): PlayPlayer[] {
  return game.players.filter((p) => p.leftInRound === undefined);
}

/** Deals a round: 12 cards each, 13 for the player left of the dealer, who starts by discarding. */
function startRound(
  game: PlayGame,
  index: number,
  rng: RandomSource,
  prevDealer: number | null,
  now?: string,
): PlayGame {
  const n = game.players.length;
  const first = isActive(game, game.firstDealer) ? game.firstDealer : nextActive(game, game.firstDealer);
  const dealer = prevDealer === null ? first : nextActive(game, prevDealer);
  const starter = nextActive(game, dealer);
  const deck = shuffle(fullDeck(), rng);
  const hands: Record<string, CardId[]> = {};
  const turns: Record<string, number> = {};
  const cameOut: Record<string, boolean> = {};
  const penalties: Record<string, number> = {};
  for (let k = 0; k < n; k++) {
    const seat = (starter + k) % n;
    if (!isActive(game, seat)) continue;
    const p = game.players[seat]!;
    hands[p.id] = deck.splice(0, seat === starter ? HAND_SIZE + 1 : HAND_SIZE);
    turns[p.id] = 0;
    cameOut[p.id] = false;
    penalties[p.id] = 0;
  }
  const round: RoundState = {
    index,
    dealer,
    drawPile: deck,
    discardPile: [],
    hands,
    melds: [],
    nextMeldNo: 1,
    current: starter,
    // The starting player's first turn is only the discard (rulebook 2).
    phase: 'play',
    turns,
    cameOut,
    drawnFromDiscard: null,
    pileEmptied: 0,
    endAfterTurn: false,
    lastTurn: null,
    winner: null,
    instantHand: false,
    penalties,
    log: [],
    stats: Object.fromEntries(Object.keys(hands).map((id) => [id, emptyStats()])),
    startedAt: now,
  };
  return { ...game, round };
}

export function currentPlayer(game: PlayGame): PlayPlayer {
  if (!game.round) throw new TurnError('no_round');
  return game.players[game.round.current]!;
}

function requireRound(game: PlayGame): RoundState {
  if (!game.round || game.finished) throw new TurnError('no_round');
  return game.round;
}

function requireTurn(game: PlayGame, playerId: string, phase: RoundState['phase']): RoundState {
  const round = requireRound(game);
  if (currentPlayer(game).id !== playerId) throw new TurnError('not_your_turn');
  if (round.phase !== phase) throw new TurnError(`wrong_phase:${round.phase}`);
  return round;
}

function pushFeed(round: RoundState, entry: FeedEntry) {
  round.feed = [...(round.feed ?? []), entry].slice(-FEED_LENGTH);
}

/** Draws from the draw pile or takes the top of the discard pile. Closes the challenge window. */
export function draw(game: PlayGame, playerId: string, source: 'pile' | 'discard', rng: RandomSource): PlayGame {
  // The previous turn's saved state ends with the draw: not copied (4.0.0, much faster).
  // The previous turn's saved state ends with the draw.
  const round = cloneRound({ ...requireTurn(game, playerId, 'draw'), lastTurn: null });
  const opts = game.options;
  let card: CardId;
  if (source === 'discard') {
    const top = round.discardPile.at(-1);
    if (top === undefined) throw new TurnError('discard_pile_empty');
    if (opts.round8NoDiscardDraw && isHandRound(game, round.index)) throw new TurnError('discard_draw_not_allowed');
    if (opts.noJokerDiscard && isJoker(top)) throw new TurnError('joker_pickup_not_allowed');
    card = round.discardPile.pop()!;
    round.drawnFromDiscard = card;
    if (round.stats?.[playerId]) round.stats[playerId].drawDiscard += 1;
    round.pickups = { ...round.pickups, [playerId]: [...(round.pickups?.[playerId] ?? []), card] };
  } else {
    const top = round.drawPile.pop();
    if (top === undefined) throw new TurnError('draw_pile_empty');
    card = top;
    round.drawnFromDiscard = null;
    if (round.stats?.[playerId]) round.stats[playerId].drawPile += 1;
    if (round.drawPile.length === 0) refillDrawPile(round, rng);
  }
  round.hands[playerId]!.push(card);
  round.lastDrawn = card;
  pushFeed(round, source === 'discard' ? { t: 'draw', player: playerId, from: 'discard', card } : { t: 'draw', player: playerId, from: 'pile' });
  round.phase = 'play';
  round.lastTurn = null;
  return { ...game, round };
}

/** The draw pile ran empty: reshuffle the discard pile except its top card, or end the round. */
function refillDrawPile(round: RoundState, rng: RandomSource) {
  round.pileEmptied += 1;
  if (round.pileEmptied >= MAX_PILE_EMPTIED || round.discardPile.length < 2) {
    round.endAfterTurn = true;
    return;
  }
  const top = round.discardPile.pop()!;
  round.drawPile = shuffle(round.discardPile, rng);
  round.discardPile = [top];
  round.log.push({ type: 'reshuffle' });
}

interface Simulation {
  round: RoundState;
  violations: Violation[];
  cameOut: boolean;
  wentOut: boolean;
}

function takeFromHand(hand: CardId[], cards: readonly CardId[]) {
  for (const c of cards) {
    const i = hand.indexOf(c);
    if (i < 0) throw new TurnError('card_not_in_hand');
    hand.splice(i, 1);
  }
}

interface ActionsResult {
  round: RoundState;
  violations: Violation[];
  newMelds: Meld[];
  swapped: CardId[];
  /** Cards taken from the table that are not on the table again yet (robber rummy). */
  bench: CardId[];
  fromTable: Set<CardId>;
}

/** Removes cards from a meld; a run falls apart into its connected pieces. */
function takeFromMeld(round: RoundState, index: number, cards: readonly CardId[], rules: MeldRules): Meld[] {
  const meld = round.melds[index]!;
  for (const c of cards) if (!meld.cards.includes(c)) throw new TurnError('card_not_in_meld');
  const keep = (c: CardId) => !cards.includes(c);
  if (meld.kind === 'set') {
    const suits: Record<number, Suit> = {};
    meld.cards.forEach((c, i) => {
      if (isJoker(c) && meld.faces[i]) suits[c] = meld.faces[i]!.suit;
    });
    const rest = meld.cards.filter(keep);
    const check = checkSet(rest, suits);
    return [{ ...meld, cards: check.ordered, faces: check.faces }];
  }
  const pieces: CardId[][] = [];
  let current: CardId[] = [];
  for (const c of meld.cards) {
    if (keep(c)) current.push(c);
    else if (current.length) {
      pieces.push(current);
      current = [];
    }
  }
  if (current.length) pieces.push(current);
  return pieces.map((p, k) => {
    const check = checkRun(p, rules);
    return { ...meld, id: k === 0 ? meld.id : `m${round.nextMeldNo++}`, cards: p, faces: check.faces };
  });
}

/** Applies the lay-down part of a turn to a copy of the round. */
function applyActions(game: PlayGame, round0: RoundState, playerId: string, actions: readonly TurnAction[]): ActionsResult {
  const round = cloneRound(round0);
  const rules = meldRules(game.options);
  const hand = round.hands[playerId]!;
  const violations: Violation[] = [];
  const newMelds: Meld[] = [];
  const swapped: CardId[] = [];
  const bench: CardId[] = [];
  const fromTable = new Set<CardId>();
  const touched = new Set<string>();
  /** Cards for a meld or lay-off come from the workbench first, then from the hand. */
  const use = (cards: readonly CardId[]) => {
    for (const c of cards) {
      const b = bench.indexOf(c);
      if (b >= 0) bench.splice(b, 1);
      else takeFromHand(hand, [c]);
    }
  };
  // Jokers on the table keep the card they stand for (rulebook 6.3, 9.1).
  const jokerFaces = new Map<CardId, string>();
  for (const m of round0.melds) {
    m.cards.forEach((c, i) => {
      if (isJoker(c) && m.faces[i]) jokerFaces.set(c, `${m.faces[i]!.rank}${m.faces[i]!.suit}`);
    });
  }

  for (const action of actions) {
    if (action.type === 'take') {
      if (!game.options.robberRummy) throw new TurnError('robber_off');
      const i = round.melds.findIndex((m) => m.id === action.take.meldId);
      if (i < 0) throw new TurnError('unknown_meld');
      if (action.take.cards.length === 0) throw new TurnError('empty_take');
      const pieces = takeFromMeld(round, i, action.take.cards, rules);
      round.melds.splice(i, 1, ...pieces);
      for (const p of pieces) touched.add(p.id);
      for (const c of action.take.cards) {
        bench.push(c);
        fromTable.add(c);
        if (isJoker(c) && !violations.some((v) => v.code === 'joker_moved')) violations.push({ code: 'joker_moved' });
      }
      continue;
    }
    if (action.type === 'meld') {
      use(action.meld.cards);
      if (action.meld.cards.length === 0) throw new TurnError('empty_meld');
      const { meld, check } = buildMeld(`m${round.nextMeldNo++}`, playerId, action.meld, rules);
      if (!check.ok) violations.push({ code: 'invalid_meld', meldId: meld.id, problems: check.problems });
      round.melds.push(meld);
      newMelds.push(meld);
    } else if (action.type === 'layoff') {
      const i = round.melds.findIndex((m) => m.id === action.layoff.meldId);
      if (i < 0) throw new TurnError('unknown_meld');
      if (action.layoff.cards.length === 0) throw new TurnError('empty_layoff');
      use(action.layoff.cards);
      const { meld, check } = layOff(round.melds[i]!, action.layoff, rules);
      if (!check.ok) violations.push({ code: 'invalid_meld', meldId: meld.id, problems: check.problems });
      round.melds[i] = meld;
    } else {
      const i = round.melds.findIndex((m) => m.id === action.swap.meldId);
      if (i < 0) throw new TurnError('unknown_meld');
      const meld = round.melds[i]!;
      if (!meld.cards.includes(action.swap.joker) || !isJoker(action.swap.joker)) throw new TurnError('joker_not_in_meld');
      use([action.swap.card]);
      jokerFaces.delete(action.swap.joker);
      const r = swapJoker(meld, action.swap);
      if (r.ok) {
        round.melds[i] = r.meld;
      } else {
        // Wrong swap (challenge mode): do it anyway, the meld becomes invalid.
        const cards = meld.cards.map((c) => (c === action.swap.joker ? action.swap.card : c));
        const check = meld.kind === 'run' ? checkRun(cards, rules) : checkSet(cards);
        round.melds[i] = { ...meld, cards: meld.kind === 'run' ? cards : (check as ReturnType<typeof checkSet>).ordered, faces: check.faces };
        violations.push({ code: 'invalid_swap', meldId: meld.id });
      }
      hand.push(action.swap.joker);
      swapped.push(action.swap.joker);
    }
  }

  // Robber rummy: empty combinations disappear; every changed one must be valid again.
  round.melds = round.melds.filter((m) => m.cards.length > 0);
  for (const m of round.melds) {
    if (touched.has(m.id) && m.faces.some((f) => f === null) && !violations.some((v) => v.meldId === m.id)) {
      violations.push({ code: 'invalid_meld', meldId: m.id });
    }
  }
  if (!violations.some((v) => v.code === 'joker_moved')) {
    for (const m of round.melds) {
      m.cards.forEach((c, i) => {
        const before = jokerFaces.get(c);
        const f = m.faces[i];
        if (before && f && `${f.rank}${f.suit}` !== before && !violations.some((v) => v.code === 'joker_moved')) {
          violations.push({ code: 'joker_moved', meldId: m.id });
        }
      });
    }
  }
  return { round, violations, newMelds, swapped, bench, fromTable };
}

/**
 * The table and hand after the actions built so far in the current turn
 * (for the UI before the discard). Throws a TurnError for impossible actions.
 */
export function previewActions(game: PlayGame, playerId: string, actions: readonly TurnAction[]) {
  const round0 = requireTurn(game, playerId, 'play');
  const { round, violations, bench } = applyActions(game, round0, playerId, actions);
  return { hand: round.hands[playerId]!, melds: round.melds, violations, bench };
}

/** Applies a turn to a copy of the round and collects every broken rule. */
/**
 * Rulebook 5: in the first lap of a round (the player's first turn) nobody may come out,
 * unless option 9.12 allows it (or 9.11c in the hand round).
 */
export function firstLapBlocksComeOut(game: PlayGame, round: RoundState, playerId: string): boolean {
  if (round.turns[playerId] !== 0) return false;
  const opts = game.options;
  return !(opts.allowFirstLapComeOut || (isHandRound(game, round.index) && opts.round8FirstLapComeOut));
}

function simulate(game: PlayGame, round0: RoundState, playerId: string, turn: TurnInput): Simulation {
  const opts = game.options;
  const { round, violations, newMelds, swapped, bench, fromTable } = applyActions(game, round0, playerId, turn.actions);
  const hand = round.hands[playerId]!;
  // Cards from the table must be back on the table before the discard (9.1).
  if (bench.length > 0) throw new TurnError('table_cards_left');

  // Coming out (rulebook 5): the contract at once; before that nothing else may be laid.
  const cameOutBefore = round.cameOut[playerId]!;
  const laid = turn.actions.length > 0;
  const handRound = isHandRound(game, round.index);
  let cameOut = false;
  if (laid && !cameOutBefore) {
    if (firstLapBlocksComeOut(game, round, playerId)) violations.push({ code: 'first_lap' });
    const requirements = requirementsOf(roundDef(game, round.index));
    if (requirements === null) {
      const onlyMelds = turn.actions.every((a) => a.type === 'meld');
      if (!onlyMelds || hand.length !== 1) violations.push({ code: 'hand_not_all_laid' });
    } else if (
      // The contract comes from one's own hand, not from the table (9.1).
      !fulfils(
        requirements,
        newMelds.filter((m) => m.cards.every((c) => !fromTable.has(c))),
        opts.exactContractLength,
      )
    ) {
      violations.push({ code: 'contract_not_met' });
    }
    cameOut = true;
    round.cameOut[playerId] = true;
  }

  // Discard (rulebook 4, options 9.4, 9.7, 9.8).
  if (hand.length === 0) throw new TurnError('no_card_to_discard');
  takeFromHand(hand, [turn.discard]);
  if (round.drawnFromDiscard !== null && turn.discard === round.drawnFromDiscard) {
    violations.push({ code: 'discard_drawn_card' });
  }
  if (opts.noJokerDiscard && isJoker(turn.discard)) violations.push({ code: 'joker_discard' });
  if (
    opts.discardMustBeUsed &&
    round.drawnFromDiscard !== null &&
    (hand.includes(round.drawnFromDiscard) || turn.discard === round.drawnFromDiscard)
  ) {
    violations.push({ code: 'discard_card_unused' });
  }
  if (opts.swappedJokerMustBeMelded && swapped.some((j) => hand.includes(j) || turn.discard === j)) {
    violations.push({ code: 'joker_not_melded' });
  }
  round.discardPile.push(turn.discard);
  return { round, violations, cameOut, wentOut: hand.length === 0 };
}

/** The rules a turn would break, without playing it (for option 9.9 and hints). */
export function checkTurn(game: PlayGame, playerId: string, turn: TurnInput): Violation[] {
  const round = requireTurn(game, playerId, 'play');
  return simulate(game, round, playerId, turn).violations;
}

/**
 * Plays the rest of the turn. Wrong moves are allowed (they can be challenged)
 * unless option 9.9 is on; impossible ones throw a TurnError.
 */
export function playTurn(game: PlayGame, playerId: string, turn: TurnInput, now?: string): PlayGame {
  const round0 = requireTurn(game, playerId, 'play');
  const sim = simulate(game, round0, playerId, turn);
  if (game.options.autoValidation && sim.violations.length > 0) throw new RuleViolationError(sim.violations);
  const round = sim.round;
  const before = cloneRound(round0);
  before.lastTurn = null;
  round.lastTurn = { player: playerId, before, violations: sim.violations, challenged: false };
  round.turns[playerId]! += 1;
  round.drawnFromDiscard = null;
  round.lastDrawn = null;
  round.log.push({ type: 'turn', player: playerId, cameOut: sim.cameOut, wentOut: sim.wentOut });
  pushFeed(round, {
    t: 'turn',
    player: playerId,
    melds: turn.actions.flatMap((a) => (a.type === 'meld' ? [[...a.meld.cards]] : [])),
    layoffs: turn.actions.flatMap((a) => (a.type === 'layoff' ? a.layoff.cards : [])),
    swaps: turn.actions.filter((a) => a.type === 'swap').length,
    discard: turn.discard,
    cameOut: sim.cameOut,
    wentOut: sim.wentOut,
  });
  round.discards = { ...round.discards, [playerId]: [...(round.discards?.[playerId] ?? []), turn.discard] };
  const st = round.stats?.[playerId];
  if (st) {
    st.turns += 1;
    for (const a of turn.actions) {
      if (a.type === 'meld') {
        st.melds.push({ kind: a.meld.kind, length: a.meld.cards.length });
        st.jokersLaid += a.meld.cards.filter(isJoker).length;
      } else if (a.type === 'layoff') {
        st.jokersLaid += a.layoff.cards.filter(isJoker).length;
      } else if (a.type === 'swap') {
        st.jokersSwapped += 1;
      }
    }
    if (isJoker(turn.discard)) st.jokersDiscarded += 1;
  }
  if (sim.wentOut || round.endAfterTurn) round.endedAt = now;
  if (sim.wentOut) {
    round.phase = 'over';
    round.winner = playerId;
    round.instantHand = sim.cameOut && !isHandRound(game, round.index);
  } else if (round.endAfterTurn) {
    round.phase = 'over';
    round.winner = null;
  } else {
    round.current = nextActive(game, round.current);
    round.phase = 'draw';
  }
  return { ...game, round, updatedAt: now ?? game.updatedAt };
}

export type ChallengeResult =
  | { wrong: true; violations: Violation[] }
  | { wrong: false };

/**
 * Someone presses "Melden" (rulebook 7): possible until the next player draws.
 * A wrong turn is taken back (the player keeps the drawn card and plays again);
 * otherwise it is a false challenge (penalty with option 9.10).
 */
export function challenge(game: PlayGame, challengerId: string): { game: PlayGame; result: ChallengeResult } {
  const round0 = requireRound(game);
  const last = round0.lastTurn;
  if (!last || last.challenged) throw new TurnError('nothing_to_challenge');
  if (!game.players.some((p) => p.id === challengerId)) throw new TurnError('unknown_player');
  if (last.violations.length > 0) {
    const round = clone(last.before);
    round.log = [
      ...last.before.log,
      { type: 'wrong_move', player: last.player, challenger: challengerId, violations: last.violations },
    ];
    round.penalties = { ...round0.penalties };
    return { game: { ...game, round }, result: { wrong: true, violations: last.violations } };
  }
  const round = cloneRound(round0);
  round.lastTurn!.challenged = true;
  round.penalties[challengerId] = (round.penalties[challengerId] ?? 0) + game.options.falseChallengePenalty;
  round.log.push({ type: 'false_challenge', player: last.player, challenger: challengerId });
  return { game: { ...game, round }, result: { wrong: false } };
}

/** Points of the round (rulebook 8, options 9.2, 9.10, 9.11a). */
export function scoreRound(game: PlayGame, round: RoundState): PlayRoundResult {
  const handRound = isHandRound(game, round.index);
  let factor = 1;
  if (handRound && game.options.round8DoublePoints) factor = 2;
  const points: Record<string, number> = {};
  const cardsLeft: Record<string, number> = {};
  // Players who left get their penalty in the final standings instead.
  for (const p of game.players.filter((x) => x.leftInRound === undefined || x.leftInRound > round.index)) {
    const hand = round.hands[p.id] ?? [];
    cardsLeft[p.id] = hand.length;
    let pts = p.id === round.winner ? 0 : hand.reduce((s, c) => s + playingCardValue(c), 0);
    let f = factor;
    if (p.id !== round.winner && round.instantHand && game.options.instantHandBonus && !handRound) f *= 2;
    pts *= f;
    points[p.id] = pts + (round.penalties[p.id] ?? 0);
  }
  const handsLeft: Record<string, CardId[]> = {};
  for (const id of Object.keys(points)) handsLeft[id] = [...(round.hands[id] ?? [])];
  return {
    winnerId: round.winner,
    instantHand: round.instantHand,
    points,
    cardsLeft,
    events: round.log,
    handsLeft,
    stats: round.stats,
    startedAt: round.startedAt,
    endedAt: round.endedAt,
  };
}

/** Ends a finished round (after the challenge window) and deals the next one. */
export function finishRound(game: PlayGame, rng: RandomSource, now?: string): PlayGame {
  const round = requireRound(game);
  if (round.phase !== 'over') throw new TurnError('round_not_over');
  const results = [...game.results, scoreRound(game, round)];
  const next = { ...game, results, round: null, updatedAt: now ?? game.updatedAt };
  if (results.length >= game.rounds.length) return { ...next, finished: true, finishedAt: now ?? round.endedAt };
  return startRound(next, results.length, rng, round.dealer, now);
}

/**
 * A player leaves the game (rulebook 8.1): the others play on; their melds
 * stay on the table, their hand is out of play. With one player left the
 * game ends at once. The leaver ends LEAVE_PENALTY points behind the worst
 * remaining player.
 */
export function leaveGame(game: PlayGame, playerId: string, now?: string): PlayGame {
  if (game.finished) throw new TurnError('game_finished');
  const seat = game.players.findIndex((p) => p.id === playerId);
  if (seat < 0) throw new TurnError('unknown_player');
  if (!isActive(game, seat)) throw new TurnError('already_left');
  const index = game.round?.index ?? game.results.length;
  const players = game.players.map((p, i) => (i === seat ? { ...p, leftInRound: index } : p));
  const next: PlayGame = { ...game, players, updatedAt: now ?? game.updatedAt };
  if (activePlayers(next).length <= 1) return { ...next, round: null, finished: true, finishedAt: now ?? game.updatedAt };
  if (!game.round) return next;
  const round = clone(game.round);
  delete round.hands[playerId];
  round.log.push({ type: 'leave', player: playerId });
  if (round.lastTurn?.player === playerId) round.lastTurn = null;
  if (round.current === seat && round.phase !== 'over') {
    round.current = nextActive(next, seat);
    round.phase = 'draw';
    round.drawnFromDiscard = null;
    round.lastDrawn = null;
    // Nobody can draw from an empty discard pile; the draw pile is always there.
  }
  return { ...next, round };
}

/**
 * The turn timer ran out (rulebook 4.1): draw from the draw pile if not done
 * yet, then discard a random card – weighted 4 for single cards, 2 for cards
 * that could belong to a combination, 1 for jokers. Nothing is laid down.
 */
export function autoTurn(game: PlayGame, playerId: string, rng: RandomSource, now?: string): PlayGame {
  let g = game;
  if (requireRound(g).phase === 'draw') g = draw(g, playerId, 'pile', rng);
  const round = requireTurn(g, playerId, 'play');
  const hand = round.hands[playerId]!;
  const candidates = hand.filter(
    (c) => c !== round.drawnFromDiscard && !(g.options.noJokerDiscard && isJoker(c)),
  );
  const pool = candidates.length ? candidates : hand;
  const weights = pool.map((c) => discardWeight(c, hand));
  let pick = rng.int(weights.reduce((a, b) => a + b, 0));
  let card = pool[0]!;
  for (let i = 0; i < pool.length; i++) {
    pick -= weights[i]!;
    if (pick < 0) {
      card = pool[i]!;
      break;
    }
  }
  const played = playTurn(g, playerId, { actions: [], discard: card }, now);
  const r = clone(played.round!);
  r.log.push({ type: 'timeout', player: playerId });
  return { ...played, round: r };
}

/** Weight of a card for the random discard (rulebook 4.1). */
export function discardWeight(card: CardId, hand: readonly CardId[]): number {
  if (isJoker(card)) return 1;
  const c = cardOf(card);
  const fits = hand.some((o) => {
    if (o === card || isJoker(o)) return false;
    const x = cardOf(o);
    if (x.rank === c.rank) return x.suit !== c.suit; // could become a set
    if (x.suit !== c.suit) return false;
    const d = Math.abs(rankIndex(x.rank!) - rankIndex(c.rank!));
    return Math.min(d, 13 - d) <= 2; // could become a run (with a joker in a gap)
  });
  return fits ? 2 : 4;
}

export interface PlayStanding {
  playerId: string;
  total: number;
  /** 1-based; equal totals share a place (rulebook 8). */
  place: number;
}

export function playStandings(game: PlayGame): PlayStanding[] {
  const sum = (id: string) => game.results.reduce((s, r) => s + (r.points[id] ?? 0), 0);
  const active = activePlayers(game).map((p) => ({ playerId: p.id, total: sum(p.id) }));
  const worst = Math.max(0, ...active.map((t) => t.total));
  const left = game.players
    .filter((p) => p.leftInRound !== undefined)
    .map((p) => ({ playerId: p.id, total: worst + LEAVE_PENALTY }));
  const totals = [...active, ...left];
  const sorted = [...totals].sort((a, b) => a.total - b.total);
  return sorted.map((t) => ({ ...t, place: sorted.findIndex((x) => x.total === t.total) + 1 }));
}

/** What a player may see: own hand, sizes of the others' hands, table, discard top. */
export function visibleTo(game: PlayGame, playerId: string) {
  const round = requireRound(game);
  return {
    hand: [...(round.hands[playerId] ?? [])],
    handSizes: Object.fromEntries(Object.entries(round.hands).map(([id, h]) => [id, h.length])),
    melds: round.melds,
    discardTop: round.discardPile.at(-1) ?? null,
    drawPileSize: round.drawPile.length,
  };
}
