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
import { defaultOptions, type RuleOptions } from '../options';
import { MAX_PLAYERS, MIN_PLAYERS, HAND_SIZE } from '../players';
import { standardRounds, type RoundDef } from '../rounds';
import { fullDeck, isJoker, playingCardValue, type CardId } from './cards';
import { CONTRACT_REQUIREMENTS, fulfils } from './contract';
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
}

export type TurnAction =
  | { type: 'meld'; meld: MeldInput }
  | { type: 'layoff'; layoff: LayoffInput }
  | { type: 'swap'; swap: SwapInput };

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
  | 'joker_not_melded';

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
  | { type: 'false_challenge'; player: string; challenger: string };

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
  pileEmptied: number;
  /** The draw pile ran out for good: the round ends after the current turn. */
  endAfterTurn: boolean;
  lastTurn: LastTurn | null;
  winner: string | null;
  instantHand: boolean;
  /** Penalty points for false challenges (option 9.10). */
  penalties: Record<string, number>;
  log: RoundEvent[];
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
  // Custom rounds (option 9.13) need their own requirements – not yet playable.
  if (rounds.length === 0 || rounds.some((r) => r.contract === null)) throw new TurnError('rounds_not_playable');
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
  return startRound(game, 0, rng);
}

/** Deals a round: 12 cards each, 13 for the player left of the dealer, who starts by discarding. */
function startRound(game: PlayGame, index: number, rng: RandomSource): PlayGame {
  const n = game.players.length;
  const dealer = (game.firstDealer + index) % n;
  const starter = (dealer + 1) % n;
  const deck = shuffle(fullDeck(), rng);
  const hands: Record<string, CardId[]> = {};
  const turns: Record<string, number> = {};
  const cameOut: Record<string, boolean> = {};
  const penalties: Record<string, number> = {};
  for (let k = 0; k < n; k++) {
    const p = game.players[(starter + k) % n]!;
    hands[p.id] = deck.splice(0, k === 0 ? HAND_SIZE + 1 : HAND_SIZE);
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

/** Draws from the draw pile or takes the top of the discard pile. Closes the challenge window. */
export function draw(game: PlayGame, playerId: string, source: 'pile' | 'discard', rng: RandomSource): PlayGame {
  const round = clone(requireTurn(game, playerId, 'draw'));
  const opts = game.options;
  let card: CardId;
  if (source === 'discard') {
    const top = round.discardPile.at(-1);
    if (top === undefined) throw new TurnError('discard_pile_empty');
    if (opts.round8NoDiscardDraw && isHandRound(game, round.index)) throw new TurnError('discard_draw_not_allowed');
    if (opts.noJokerDiscard && isJoker(top)) throw new TurnError('joker_pickup_not_allowed');
    card = round.discardPile.pop()!;
    round.drawnFromDiscard = card;
  } else {
    const top = round.drawPile.pop();
    if (top === undefined) throw new TurnError('draw_pile_empty');
    card = top;
    round.drawnFromDiscard = null;
    if (round.drawPile.length === 0) refillDrawPile(round, rng);
  }
  round.hands[playerId]!.push(card);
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
}

/** Applies the lay-down part of a turn to a copy of the round. */
function applyActions(game: PlayGame, round0: RoundState, playerId: string, actions: readonly TurnAction[]): ActionsResult {
  const round = clone(round0);
  const rules = meldRules(game.options);
  const hand = round.hands[playerId]!;
  const violations: Violation[] = [];
  const newMelds: Meld[] = [];
  const swapped: CardId[] = [];

  for (const action of actions) {
    if (action.type === 'meld') {
      takeFromHand(hand, action.meld.cards);
      if (action.meld.cards.length === 0) throw new TurnError('empty_meld');
      const { meld, check } = buildMeld(`m${round.nextMeldNo++}`, playerId, action.meld, rules);
      if (!check.ok) violations.push({ code: 'invalid_meld', meldId: meld.id, problems: check.problems });
      round.melds.push(meld);
      newMelds.push(meld);
    } else if (action.type === 'layoff') {
      const i = round.melds.findIndex((m) => m.id === action.layoff.meldId);
      if (i < 0) throw new TurnError('unknown_meld');
      if (action.layoff.cards.length === 0) throw new TurnError('empty_layoff');
      takeFromHand(hand, action.layoff.cards);
      const { meld, check } = layOff(round.melds[i]!, action.layoff, rules);
      if (!check.ok) violations.push({ code: 'invalid_meld', meldId: meld.id, problems: check.problems });
      round.melds[i] = meld;
    } else {
      const i = round.melds.findIndex((m) => m.id === action.swap.meldId);
      if (i < 0) throw new TurnError('unknown_meld');
      const meld = round.melds[i]!;
      if (!meld.cards.includes(action.swap.joker) || !isJoker(action.swap.joker)) throw new TurnError('joker_not_in_meld');
      takeFromHand(hand, [action.swap.card]);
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
  return { round, violations, newMelds, swapped };
}

/**
 * The table and hand after the actions built so far in the current turn
 * (for the UI before the discard). Throws a TurnError for impossible actions.
 */
export function previewActions(game: PlayGame, playerId: string, actions: readonly TurnAction[]) {
  const round0 = requireTurn(game, playerId, 'play');
  const { round, violations } = applyActions(game, round0, playerId, actions);
  return { hand: round.hands[playerId]!, melds: round.melds, violations };
}

/** Applies a turn to a copy of the round and collects every broken rule. */
function simulate(game: PlayGame, round0: RoundState, playerId: string, turn: TurnInput): Simulation {
  const opts = game.options;
  const { round, violations, newMelds, swapped } = applyActions(game, round0, playerId, turn.actions);
  const hand = round.hands[playerId]!;

  // Coming out (rulebook 5): the contract at once; before that nothing else may be laid.
  const cameOutBefore = round.cameOut[playerId]!;
  const laid = turn.actions.length > 0;
  const handRound = isHandRound(game, round.index);
  let cameOut = false;
  if (laid && !cameOutBefore) {
    const firstLap = round.turns[playerId] === 0;
    const firstLapAllowed = opts.allowFirstLapComeOut || (handRound && opts.round8FirstLapComeOut);
    if (firstLap && !firstLapAllowed) violations.push({ code: 'first_lap' });
    const contract = roundDef(game, round.index).contract!;
    const requirements = CONTRACT_REQUIREMENTS[contract];
    if (requirements === null) {
      const onlyMelds = turn.actions.every((a) => a.type === 'meld');
      if (!onlyMelds || hand.length !== 1) violations.push({ code: 'hand_not_all_laid' });
    } else if (!fulfils(requirements, newMelds, opts.exactContractLength)) {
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
  const before = clone(round0);
  before.lastTurn = null;
  round.lastTurn = { player: playerId, before, violations: sim.violations, challenged: false };
  round.turns[playerId]! += 1;
  round.drawnFromDiscard = null;
  round.log.push({ type: 'turn', player: playerId, cameOut: sim.cameOut, wentOut: sim.wentOut });
  if (sim.wentOut) {
    round.phase = 'over';
    round.winner = playerId;
    round.instantHand = sim.cameOut && !isHandRound(game, round.index);
  } else if (round.endAfterTurn) {
    round.phase = 'over';
    round.winner = null;
  } else {
    round.current = (round.current + 1) % game.players.length;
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
  const round = clone(round0);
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
  for (const p of game.players) {
    const hand = round.hands[p.id] ?? [];
    cardsLeft[p.id] = hand.length;
    let pts = p.id === round.winner ? 0 : hand.reduce((s, c) => s + playingCardValue(c), 0);
    let f = factor;
    if (p.id !== round.winner && round.instantHand && game.options.instantHandBonus && !handRound) f *= 2;
    pts *= f;
    points[p.id] = pts + (round.penalties[p.id] ?? 0);
  }
  return { winnerId: round.winner, instantHand: round.instantHand, points, cardsLeft, events: round.log };
}

/** Ends a finished round (after the challenge window) and deals the next one. */
export function finishRound(game: PlayGame, rng: RandomSource, now?: string): PlayGame {
  const round = requireRound(game);
  if (round.phase !== 'over') throw new TurnError('round_not_over');
  const results = [...game.results, scoreRound(game, round)];
  const next = { ...game, results, round: null, updatedAt: now ?? game.updatedAt };
  if (results.length >= game.rounds.length) return { ...next, finished: true };
  return startRound(next, results.length, rng);
}

export interface PlayStanding {
  playerId: string;
  total: number;
  /** 1-based; equal totals share a place (rulebook 8). */
  place: number;
}

export function playStandings(game: PlayGame): PlayStanding[] {
  const totals = game.players.map((p) => ({
    playerId: p.id,
    total: game.results.reduce((s, r) => s + (r.points[p.id] ?? 0), 0),
  }));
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
