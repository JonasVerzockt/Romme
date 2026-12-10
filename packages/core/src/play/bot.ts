/**
 * Computer opponents (3.8.0). A bot sees what a person at its seat could see: its own hand,
 * the table, the discard pile and what the others took from it or discarded. It never looks
 * at the draw pile or other hands. Every turn it returns is checked against the rules before
 * it is played, so a bot never makes a wrong move.
 *
 * Levels:
 * - easy: lays down as soon as it can, discards rather at random, seldom takes from the discard pile.
 * - medium: plans its combinations, swaps jokers and discards the least useful card.
 * - hard: like medium, and it remembers what the others take and discard, does not hand them
 *   fitting cards, rearranges the table in robber rummy (9.1) and waits for a hand rummy
 *   when that pays (option 9.2). Since 4.0.0 it also counts cards (how many cards that would
 *   complete a pair are still unseen) and thinks ahead: it deals the unseen cards at random
 *   to the others and the draw pile many times, plays the next turns for every choice it
 *   has and takes the choice that ends best on average ("determinization", Monte Carlo).
 *   Since 4.2.0 it also weighs keeping its combinations in the hand, plays on longer and rates
 *   unfinished hands better; the app lets it think during the pause between two steps.
 */
import { SUITS } from '../cards';
import { cardOf, fullDeck, isJoker, playingCardValue, rankIndex, type CardId } from './cards';
import { requirementsOf, type Requirement } from './contract';
import { meldOptions, layoffOptions } from './arrange';
import {
  checkTurn,
  discardWeight,
  draw,
  firstLapBlocksComeOut,
  playTurn,
  previewActions,
  scoreRound,
  TurnError,
  type BotLevel,
  type PlayGame,
  type TurnAction,
  type TurnInput,
} from './game';
import { candidates, layoffTargets, type Candidate } from './hints';
import type { Meld, MeldInput, MeldRules } from './melds';
import { seededRandom, shuffle, type RandomSource } from './random';

/** Levels for games in the app (the app plays the bots). */
export const BOT_LEVELS: readonly BotLevel[] = ['easy', 'medium', 'hard'];
/**
 * Levels for online tables (the server plays the bots). `expert` only here for now: with the short
 * thinking time of the server it plays clearly better than `hard`, with the app's time not yet.
 */
export const ONLINE_BOT_LEVELS: readonly BotLevel[] = [...BOT_LEVELS, 'expert'];
/** Every level, e.g. for statistics. */
export const ALL_BOT_LEVELS: readonly BotLevel[] = ONLINE_BOT_LEVELS;
/** Fixed names of the computer opponents (shown with 🤖 and the level). */
export const BOT_NAMES = ['Lotte', 'Anton', 'Greta', 'Emil', 'Frieda', 'Karl', 'Mila', 'Oskar'] as const;
/** Time between two steps of a bot (draw, then lay down and discard). */
export const BOT_STEP_MS = 2000;

const rulesOf = (game: PlayGame): MeldRules => ({ limitedRunLength: game.options.limitedRunLength });

function context(game: PlayGame, playerId: string) {
  const round = game.round;
  if (!round || game.finished) throw new TurnError('no_round');
  const player = game.players.find((p) => p.id === playerId);
  if (!player) throw new TurnError('unknown_player');
  // The expert plays like the hard level and only rates imagined tables differently.
  const level: Exclude<BotLevel, 'expert'> = player.bot === 'expert' ? 'hard' : (player.bot ?? 'medium');
  return { round, level, expert: player.bot === 'expert', rules: rulesOf(game) };
}

// ---------------------------------------------------------------------------
// How useful a card is in a hand
// ---------------------------------------------------------------------------

/**
 * Higher = keep. Jokers most, then cards in complete combinations, then cards with a partner.
 * With `unseen` (hard level) a partner counts by how many completing cards are still unseen.
 */
export function usefulness(hand: readonly CardId[], rules: MeldRules, unseen?: Map<number, number>): Map<CardId, number> {
  const out = new Map<CardId, number>();
  const cands = candidates(hand, rules);
  for (const c of hand) {
    if (isJoker(c)) out.set(c, 100);
    else if (discardWeight(c, hand) !== 2) out.set(c, 0);
    else out.set(c, unseen ? 4 + 2 * Math.min(4, liveOuts(c, hand, unseen)) : 10);
  }
  for (const cand of cands) {
    const v = cand.jokers === 0 ? 50 : 30;
    for (const c of cand.cards) if ((out.get(c) ?? 0) < v) out.set(c, v);
  }
  // A second copy of the same card is worth little when the first one is already used.
  const seen = new Set<number>();
  for (const c of [...hand].sort((a, b) => a - b)) {
    if (isJoker(c)) continue;
    const face = c % 52;
    if (seen.has(face)) out.set(c, Math.min(out.get(c) ?? 0, 5));
    seen.add(face);
  }
  return out;
}

/** Card faces (0–51) that are not in sight: unseen copies per face, for counting cards. */
function unseenFaces(game: PlayGame, playerId: string): Map<number, number> {
  const round = game.round!;
  const seen = new Set<CardId>([...(round.hands[playerId] ?? []), ...round.discardPile, ...round.melds.flatMap((m) => m.cards)]);
  // Cards the others took from the discard pile are in their hands: not to be drawn either.
  for (const [id, took] of Object.entries(round.pickups ?? {})) if (id !== playerId) for (const c of took) seen.add(c);
  const out = new Map<number, number>();
  for (const c of fullDeck()) if (!isJoker(c) && !seen.has(c)) out.set(c % 52, (out.get(c % 52) ?? 0) + 1);
  return out;
}

const faceOf = (suit: number, rank: number) => suit * 13 + (((rank % 13) + 13) % 13);

/** How many unseen cards would make a combination of `card` with a partner in the hand. */
function liveOuts(card: CardId, hand: readonly CardId[], unseen: Map<number, number>): number {
  const live = (f: number) => unseen.get(f) ?? 0;
  const faces = new Set<number>();
  const a = cardOf(card);
  const ar = rankIndex(a.rank!);
  const as = SUITS.indexOf(a.suit!);
  for (const o of hand) {
    if (o === card || isJoker(o)) continue;
    const b = cardOf(o);
    const br = rankIndex(b.rank!);
    const bs = SUITS.indexOf(b.suit!);
    if (ar === br && as !== bs) {
      for (let s = 0; s < 4; s++) if (s !== as && s !== bs) faces.add(faceOf(s, ar));
    } else if (as === bs && ar !== br) {
      const lo = Math.min(ar, br);
      const d = Math.abs(ar - br);
      const dd = Math.min(d, 13 - d);
      const start = d <= 6 ? lo : Math.max(ar, br);
      if (dd === 1) {
        faces.add(faceOf(as, start - 1));
        faces.add(faceOf(as, start + 2));
      } else if (dd === 2) faces.add(faceOf(as, start + 1));
    }
  }
  let n = 0;
  for (const f of faces) n += live(f);
  return n;
}

/** Could `card` help a player who collects `other` (same rank, or same suit close by)? */
function related(card: CardId, other: CardId): boolean {
  if (isJoker(card) || isJoker(other)) return false;
  const a = cardOf(card);
  const b = cardOf(other);
  if (a.rank === b.rank) return a.suit !== b.suit;
  if (a.suit !== b.suit) return false;
  const d = Math.abs(rankIndex(a.rank!) - rankIndex(b.rank!));
  return Math.min(d, 13 - d) <= 2;
}

/** Hard level: how much a discard would help the others (higher = keep it). */
function danger(game: PlayGame, playerId: string, card: CardId, melds: readonly Meld[], rules: MeldRules): number {
  const round = game.round!;
  const others = game.players.filter((p) => p.id !== playerId && p.leftInRound === undefined);
  let d = 0;
  // Only a tie-breaker between cards the bot does not need: holding on to cards costs points
  // (measured in bot-against-bot games: stronger weights made the hard level lose more points).
  if (others.some((p) => round.cameOut[p.id]) && layoffTargets(melds, [card], rules).length > 0) d += 0.6;
  for (const p of others) {
    const took = round.pickups?.[p.id] ?? [];
    d += Math.min(0.6, took.filter((t) => related(card, t)).length * 0.3);
    const threw = round.discards?.[p.id] ?? [];
    if (threw.some((t) => related(card, t) || (!isJoker(t) && !isJoker(card) && t % 52 === card % 52))) d -= 0.2;
  }
  return d;
}

/** The hand's cards in the order the bot would like to discard them (first = best discard). */
function discardOrder(game: PlayGame, playerId: string, hand: readonly CardId[], melds: readonly Meld[], rng: RandomSource): CardId[] {
  const { round, level, rules } = context(game, playerId);
  if (level === 'easy') {
    // Clumsy: a random card, single cards more likely (like the turn timer, rulebook 4.1).
    const pool = [...hand];
    const out: CardId[] = [];
    while (pool.length) {
      const weights = pool.map((c) => discardWeight(c, pool));
      let pick = rng.int(weights.reduce((a, b) => a + b, 0));
      let i = 0;
      for (; i < pool.length; i++) {
        pick -= weights[i]!;
        if (pick < 0) break;
      }
      out.push(...pool.splice(Math.min(i, pool.length - 1), 1));
    }
    return out;
  }
  const use = usefulness(hand, rules, level === 'hard' ? unseenFaces(game, playerId) : undefined);
  const out = round.cameOut[playerId];
  // After coming out a card that fits the table is laid off, not thrown away.
  const fitsTable = (c: CardId) => (out && !isJoker(c) && layoffTargets(melds, [c], rules).length > 0 ? 20 : 0);
  const threat = level === 'hard' && game.players.some((p) => p.id !== playerId && (round.hands[p.id]?.length ?? 99) <= 3);
  const score = (c: CardId) =>
    (use.get(c) ?? 0) +
    fitsTable(c) +
    (level === 'hard' ? danger(game, playerId, c, melds, rules) : 0) -
    playingCardValue(c) / (threat ? 4 : 20);
  return [...hand].sort((a, b) => score(a) - score(b) || playingCardValue(b) - playingCardValue(a));
}

// ---------------------------------------------------------------------------
// Laying down
// ---------------------------------------------------------------------------

/** A combination of the hand as a meld to lay, with real jokers filled in. */
function meldFrom(cand: Candidate, jokers: CardId[], rules: MeldRules): MeldInput | null {
  const used = jokers.slice(0, cand.jokers);
  const options = meldOptions([...cand.cards, ...used], rules).filter((o) => o.kind === cand.kind);
  const o = options[0];
  if (!o) return null;
  return { kind: o.kind, cards: o.cards, ...(o.jokerSuits ? { jokerSuits: o.jokerSuits } : {}) };
}

/** Melds from the hand that fulfil the round's contract (rulebook 5), fewest jokers first. */
function contractPlan(hand: readonly CardId[], req: readonly Requirement[], rules: MeldRules, exact: boolean): MeldInput[] | null {
  const cands = candidates(hand, rules);
  const jokers = hand.filter(isJoker);
  const fits = (r: Requirement, c: Candidate) => c.kind === r.kind && (exact ? c.length === r.length : c.length >= r.length);
  const lists = req.map((r) =>
    cands
      .filter((c) => fits(r, c))
      .sort((a, b) => a.jokers - b.jokers || b.length - a.length)
      .slice(0, 40),
  );
  let budget = 5000;
  const pick: Candidate[] = [];
  const search = (i: number, used: Set<CardId>, jokersLeft: number, size: number): boolean => {
    if (budget-- <= 0) return false;
    if (i === req.length) return size < hand.length;
    for (const c of lists[i]!) {
      if (c.jokers > jokersLeft || c.cards.some((x) => used.has(x))) continue;
      pick.push(c);
      if (search(i + 1, new Set([...used, ...c.cards]), jokersLeft - c.jokers, size + c.length)) return true;
      pick.pop();
    }
    return false;
  };
  if (!search(0, new Set(), jokers.length, 0)) return null;
  const free = [...jokers];
  const melds: MeldInput[] = [];
  for (const c of pick) {
    const m = meldFrom(c, free, rules);
    if (!m) return null;
    free.splice(0, c.jokers);
    melds.push(m);
  }
  return melds;
}

/** Hand round: all cards but one as melds at once, or null. */
function handRoundPlan(hand: readonly CardId[], rules: MeldRules): MeldInput[] | null {
  const cands = candidates(hand, rules);
  const real = hand.filter((c) => !isJoker(c));
  const jokers = hand.filter(isJoker);
  let budget = 20000;
  const cover = (left: CardId[], jokersLeft: number, acc: Candidate[]): Candidate[] | null => {
    if (budget-- <= 0) return null;
    if (left.length === 0) return jokersLeft === 0 ? acc : null;
    const first = left[0]!;
    for (const c of cands) {
      if (!c.cards.includes(first) || c.jokers > jokersLeft || !c.cards.every((x) => left.includes(x))) continue;
      const r = cover(
        left.filter((x) => !c.cards.includes(x)),
        jokersLeft - c.jokers,
        [...acc, c],
      );
      if (r) return r;
    }
    return null;
  };
  let found: Candidate[] | null = null;
  if (jokers.length > 0) found = cover(real, jokers.length - 1, []);
  // Throw away the highest card that is left over.
  const byValue = [...real].sort((a, b) => playingCardValue(b) - playingCardValue(a));
  for (const d of byValue) {
    if (found) break;
    found = cover(
      real.filter((x) => x !== d),
      jokers.length,
      [],
    );
  }
  if (!found) return null;
  const free = [...jokers];
  const melds: MeldInput[] = [];
  for (const c of found) {
    const m = meldFrom(c, free, rules);
    if (!m) return null;
    free.splice(0, c.jokers);
    melds.push(m);
  }
  return melds;
}

/** Builds the actions of a turn step by step; every step must keep the table valid. */
class Planner {
  actions: TurnAction[] = [];
  constructor(
    private readonly game: PlayGame,
    private readonly playerId: string,
  ) {}
  state() {
    return previewActions(this.game, this.playerId, this.actions);
  }
  /** Adds the actions if the table stays valid and at least `keep` cards stay in the hand. */
  add(next: TurnAction[], keep = 1): boolean {
    try {
      const p = previewActions(this.game, this.playerId, [...this.actions, ...next]);
      if (p.violations.length || p.bench.length || p.hand.length < keep) return false;
      this.actions = [...this.actions, ...next];
      return true;
    } catch {
      return false;
    }
  }
}

/** After coming out: more combinations, joker swaps, rearranging (hard), lay-offs. */
function layMore(game: PlayGame, playerId: string, plan: Planner, level: Exclude<BotLevel, 'expert'>, rules: MeldRules) {
  const opts = game.options;
  // Joker swaps (rulebook 6.3): the joker comes into the hand.
  if (level !== 'easy' && !opts.swappedJokerMustBeMelded) {
    for (let progress = true; progress; ) {
      progress = false;
      const { hand, melds } = plan.state();
      outer: for (const m of melds) {
        for (let i = 0; i < m.cards.length; i++) {
          const j = m.cards[i]!;
          const f = m.faces[i];
          if (!isJoker(j) || !f) continue;
          const card = hand.find((c) => !isJoker(c) && cardOf(c).rank === f.rank && cardOf(c).suit === f.suit);
          if (card !== undefined && plan.add([{ type: 'swap', swap: { meldId: m.id, joker: j, card } }])) {
            progress = true;
            break outer;
          }
        }
      }
    }
  }
  // Robber rummy (9.1), hard only: take an end card of a long run or a card of a full set
  // and lay it with two cards from the hand.
  if (level === 'hard' && opts.robberRummy) {
    for (let progress = true, rounds = 0; progress && rounds < 6; rounds++) {
      progress = false;
      const { hand, melds } = plan.state();
      const real = hand.filter((c) => !isJoker(c));
      search: for (const m of melds) {
        if (m.cards.length < 4) continue;
        const removable = m.kind === 'run' ? [m.cards[0]!, m.cards.at(-1)!] : [...m.cards];
        for (const t of removable) {
          if (isJoker(t)) continue;
          for (let a = 0; a < real.length; a++) {
            for (let b = a + 1; b < real.length; b++) {
              if (!related(t, real[a]!) || !related(t, real[b]!)) continue;
              const o = meldOptions([t, real[a]!, real[b]!], rules)[0];
              if (!o) continue;
              const meld: MeldInput = { kind: o.kind, cards: o.cards, ...(o.jokerSuits ? { jokerSuits: o.jokerSuits } : {}) };
              if (plan.add([{ type: 'take', take: { meldId: m.id, cards: [t] } }, { type: 'meld', meld }])) {
                progress = true;
                break search;
              }
            }
          }
        }
      }
    }
  }
  // Further combinations from the hand: without jokers first, the longest first.
  for (let progress = true; progress; ) {
    progress = false;
    const { hand } = plan.state();
    const jokers = hand.filter(isJoker);
    const cands = candidates(hand, rules)
      .filter((c) => (level === 'easy' ? c.jokers === 0 : true))
      .sort((a, b) => a.jokers - b.jokers || b.length - a.length);
    for (const c of cands) {
      const m = meldFrom(c, jokers, rules);
      if (m && plan.add([{ type: 'meld', meld: m }])) {
        progress = true;
        break;
      }
    }
  }
  // Lay off single cards; jokers only to go out (or always on easy).
  for (let progress = true; progress; ) {
    progress = false;
    const { hand, melds } = plan.state();
    const realLeft = hand.filter((c) => !isJoker(c)).length;
    const pool = hand.filter((c) => !isJoker(c) || level === 'easy' || realLeft <= 1);
    tryCards: for (const c of pool) {
      for (const m of melds) {
        for (const o of layoffOptions(m, [c], rules)) {
          const layoff = { meldId: m.id, cards: o.cards, ...(o.atStart ? { atStart: true } : {}), ...(o.jokerSuits ? { jokerSuits: o.jokerSuits } : {}) };
          if (plan.add([{ type: 'layoff', layoff }])) {
            progress = true;
            break tryCards;
          }
        }
      }
    }
  }
}

/** What the bot lays down this turn (before choosing the discard). */
function planActions(game: PlayGame, playerId: string): TurnAction[] {
  const { round, level, rules } = context(game, playerId);
  const plan = new Planner(game, playerId);
  if (!round.cameOut[playerId]) {
    if (firstLapBlocksComeOut(game, round, playerId)) return [];
    const req = requirementsOf(game.rounds[round.index]!);
    const hand = round.hands[playerId] ?? [];
    if (req === null) {
      const melds = handRoundPlan(hand, rules);
      if (!melds || !plan.add(melds.map((meld) => ({ type: 'meld', meld })))) return [];
      return plan.state().hand.length === 1 ? plan.actions : [];
    }
    const melds = contractPlan(hand, req, rules, game.options.exactContractLength);
    if (!melds || !plan.add(melds.map((meld) => ({ type: 'meld', meld })))) return [];
    layMore(game, playerId, plan, level, rules);
    // Hard: wait for a hand rummy (option 9.2) while it is close and nobody is about to go out.
    if (level === 'hard' && game.options.instantHandBonus && plan.state().hand.length > 1) {
      const left = plan.state().hand.length - 1;
      const calm = game.players.every((p) => p.id === playerId || (round.hands[p.id]?.length ?? 99) > 5);
      if (left <= 2 && calm && (round.turns[playerId] ?? 0) < 8 && round.drawPile.length > 10) return [];
    }
    return plan.actions;
  }
  // Hand round after coming out is not possible (coming out is going out there).
  if (requirementsOf(game.rounds[round.index]!) === null) return [];
  layMore(game, playerId, plan, level, rules);
  return plan.actions;
}

/** Turns the plan into a legal turn: the whole plan, else shorter ones, else only a discard. */
function finalize(game: PlayGame, playerId: string, actions: TurnAction[], rng: RandomSource): TurnInput {
  const hard = context(game, playerId).level === 'hard' && thinking.maxSamples > 0;
  for (let k = actions.length; k >= 0; k--) {
    const acts = actions.slice(0, k);
    let state: ReturnType<typeof previewActions>;
    try {
      state = previewActions(game, playerId, acts);
    } catch {
      continue;
    }
    if (state.bench.length || state.hand.length === 0) continue;
    const legal: TurnInput[] = [];
    const faces = new Set<number>();
    for (const d of discardOrder(game, playerId, state.hand, state.melds, rng)) {
      // Two copies of the same card are the same choice.
      const face = isJoker(d) ? -1 : d % 52;
      if (faces.has(face)) continue;
      try {
        if (checkTurn(game, playerId, { actions: acts, discard: d }).length === 0) {
          legal.push({ actions: acts, discard: d });
          faces.add(face);
        }
      } catch {
        // impossible turn: try the next card
      }
      if (!hard ? legal.length > 0 : legal.length >= thinking.discardChoices) break;
    }
    if (legal.length === 0) continue;
    if (!hard || state.hand.length === 1) return legal[0]!;
    // 4.2.0: also weigh laying nothing this turn (keeping the combinations in the hand, so the
    // others cannot lay off and the bot may go out at once later).
    if (k > 0) legal.push(...holdBack(game, playerId, rng));
    if (legal.length === 1) return legal[0]!;
    // 4.0.2: a joker is never thrown away while another card can go (thinking ahead with few
    // imagined tables could otherwise pick it by chance).
    const choices = legal.some((t) => !isJoker(t.discard)) ? legal.filter((t) => !isJoker(t.discard)) : legal;
    if (choices.length === 1) return choices[0]!;
    return choices[thinkAhead(game, playerId, choices.map((t) => (g: PlayGame) => playTurn(g, playerId, t)), rng)]!;
  }
  // No legal turn at all (e.g. only jokers under option 9.8): discard as well as possible.
  const hand = game.round!.hands[playerId]!;
  return { actions: [], discard: discardOrder(game, playerId, hand, game.round!.melds, rng)[0]! };
}

/** Hard level: the best discards when laying nothing this turn (at most two). */
function holdBack(game: PlayGame, playerId: string, rng: RandomSource): TurnInput[] {
  const round = game.round!;
  const hand = round.hands[playerId] ?? [];
  const out: TurnInput[] = [];
  for (const d of discardOrder(game, playerId, hand, round.melds, rng)) {
    if (isJoker(d) || out.some((t) => t.discard % 52 === d % 52)) continue;
    try {
      if (checkTurn(game, playerId, { actions: [], discard: d }).length === 0) out.push({ actions: [], discard: d });
    } catch {
      // not possible: try the next card
    }
    if (out.length >= HOLD_BACK_CHOICES) break;
  }
  return out;
}
const HOLD_BACK_CHOICES = 2;

// ---------------------------------------------------------------------------
// Thinking ahead (hard level, 4.0.0)
// ---------------------------------------------------------------------------

/**
 * How long the hard level thinks. The app may think longer than the server, which plays the
 * bots of many tables at once. `maxSamples: 0` turns thinking ahead off.
 */
export interface BotThinking {
  /** Time budget per decision in milliseconds (at least `minSamples` are played anyway). */
  maxMs: number;
  minSamples: number;
  maxSamples: number;
  /** How many of the best discards (by the quick rating) are compared. */
  discardChoices: number;
  /** Laps played on per imagined table before the outcome is rated (default 5). */
  playOnLaps?: number;
  /**
   * Expert level (nightly): rates a round that is not over yet, for `playerId`, on the same scale
   * as a finished round (average points of the others minus own points). Without it, the hands
   * are rated by `handEstimate`. The imagined table is complete, so it may look at every hand.
   */
  leafValue?: (game: PlayGame, playerId: string) => number;
}

// Measured (4.0.0, 45 games hard against medium, 4 players): 16 imagined tables per decision
// cost about 75 ms on a desktop CPU and gave hard about 27 % fewer points than medium (counting
// cards alone: about 6 %). A phone manages about 10–16 tables in 250 ms.
// 4.2.0 (mirrored games, 4 players, each against the 4.1.1 hard level and two medium bots): 64
// instead of 16 imagined tables gave about 10 % fewer points; with keeping combinations in the
// hand, five laps and the better rating of unfinished hands about 16 % fewer (80 games, 278
// against 329 points). Dealing the others' hands by their discards and counting cards when
// drawing did not help and were left out. The app thinks in a web worker for up to 1.5 s (the
// pause between two steps), so the cap is high.
const thinking: BotThinking = { maxMs: 250, minSamples: 4, maxSamples: 160, discardChoices: 4 };

export function setBotThinking(t: Partial<BotThinking>): void {
  Object.assign(thinking, t);
}

/** Laps the expert plays on before it asks the network (measured at 80 ms: 1 is best). */
const EXPERT_LAPS = 1;
let expertNet: ((game: PlayGame, playerId: string) => number) | null = null;

/**
 * The network of the expert level (`valueNet(weights)`), or null: then the expert plays exactly
 * like the hard level. Set by whoever plays expert bots (the server).
 */
export function setExpertNet(net: ((game: PlayGame, playerId: string) => number) | null): void {
  expertNet = net;
}

/**
 * The table as the bot could imagine it: its own hand, the table and the discard pile as they
 * are; the cards it cannot see dealt at random to the others (cards they visibly took from the
 * discard pile stay with them) and to the draw pile. All seats are then played by the medium
 * level, and nobody can challenge.
 */
function imagine(game: PlayGame, playerId: string, rng: RandomSource): PlayGame {
  const round = structuredClone(game.round!);
  const mine = new Set(round.hands[playerId] ?? []);
  const seen = new Set<CardId>([...mine, ...round.discardPile, ...round.melds.flatMap((m) => m.cards)]);
  const pool = new Set(fullDeck().filter((c) => !seen.has(c)));
  const others = Object.keys(round.hands).filter((id) => id !== playerId);
  const hands: Record<string, CardId[]> = {};
  for (const id of others) {
    const size = round.hands[id]!.length;
    const kept = (round.pickups?.[id] ?? []).filter((c) => pool.has(c)).slice(-size);
    for (const c of kept) pool.delete(c);
    hands[id] = kept;
  }
  const rest = shuffle([...pool], rng);
  for (const id of others) {
    const size = round.hands[id]!.length;
    while (hands[id]!.length < size) hands[id]!.push(rest.pop()!);
    round.hands[id] = hands[id]!;
  }
  round.drawPile = rest;
  round.lastTurn = null;
  // Not needed by the medium level: left out so playing on is quicker.
  round.log = [];
  round.stats = undefined;
  round.pickups = undefined;
  round.discards = undefined;
  const players = game.players.map((p) => ({ ...p, bot: 'medium' as const }));
  return { ...game, players, round, options: { ...game.options, autoValidation: false } };
}

/**
 * 4.2.0: a round not over yet: what the hand will probably cost. Cards in complete combinations will
 * likely be laid (a fifth of their value), cards with a partner half, single cards fully.
 */
export function handEstimate(hand: readonly CardId[], cameOut: boolean, rules: MeldRules): number {
  const use = usefulness(hand, rules);
  let s = 0;
  for (const c of hand) {
    const u = use.get(c) ?? 0;
    const f = isJoker(c) ? 0.3 : u >= 50 ? 0.2 : u >= 30 ? 0.35 : u >= 10 ? 0.6 : 1;
    s += playingCardValue(c) * f;
  }
  return s * (cameOut ? 0.8 : 1);
}

/** 4.2.0: laps played on per imagined table (before: 3). */
const PLAY_ON_LAPS = 5;

/** Plays on with medium bots for a few laps; how good the outcome is for `playerId`. */
function playOn(game: PlayGame, playerId: string, rng: RandomSource, leaf: BotThinking['leafValue'], laps: number): number {
  let g = game;
  const seats = g.players.filter((p) => p.leftInRound === undefined).length;
  for (let turns = 0; g.round!.phase !== 'over' && turns < seats * laps; ) {
    const r = g.round!;
    const p = g.players[r.current]!;
    if (r.phase === 'draw') g = draw(g, p.id, botDraw(g, p.id, rng), rng);
    else {
      g = playTurn(g, p.id, botTurn(g, p.id, rng));
      turns++;
    }
  }
  const r = g.round!;
  if (r.phase !== 'over' && leaf) return leaf(g, playerId);
  let points: Record<string, number>;
  if (r.phase === 'over') points = scoreRound(g, r).points;
  else {
    // Not over yet: what the hands will probably cost (4.2.0: combinations count less).
    points = {};
    for (const p of g.players) {
      if (p.leftInRound !== undefined) continue;
      const hand = r.hands[p.id] ?? [];
      points[p.id] = handEstimate(hand, !!r.cameOut[p.id], rulesOf(g));
    }
  }
  const mine = points[playerId] ?? 0;
  const theirs = Object.entries(points).filter(([id]) => id !== playerId).map(([, v]) => v);
  return (theirs.length ? theirs.reduce((a, b) => a + b, 0) / theirs.length : 0) - mine;
}

const clock = () => (globalThis.performance ?? Date).now();

/**
 * Compares the choices (each turns the game into the state after the bot's move) on the same
 * imagined tables and returns the index of the best; ties keep the earlier (quickly rated
 * better) choice.
 */
function thinkAhead(game: PlayGame, playerId: string, choices: ((g: PlayGame, rng: RandomSource) => PlayGame)[], rng: RandomSource): number {
  const sums = choices.map(() => 0);
  const net = context(game, playerId).expert ? expertNet : null;
  const leaf = thinking.leafValue ?? net ?? undefined;
  const laps = thinking.playOnLaps ?? (net && !thinking.leafValue ? EXPERT_LAPS : PLAY_ON_LAPS);
  const start = clock();
  let n = 0;
  while (n < thinking.maxSamples && (n < thinking.minSamples || clock() - start < thinking.maxMs)) {
    const table = imagine(game, playerId, rng);
    const seed = rng.int(2 ** 31);
    choices.forEach((choose, i) => {
      const r = seededRandom(seed);
      try {
        sums[i]! += playOn(choose(table, r), playerId, r, leaf, laps);
      } catch {
        sums[i]! -= 1000;
      }
    });
    n++;
  }
  let best = 0;
  // The first choice gets a small head start: the quick rating already preferred it.
  for (let i = 1; i < sums.length; i++) if (sums[i]! > sums[best]! + n * 0.5) best = i;
  return best;
}

/** The bot's turn after its draw: what it lays down and what it discards. */
export function botTurn(game: PlayGame, playerId: string, rng: RandomSource): TurnInput {
  const round = game.round;
  if (!round || round.phase !== 'play') throw new TurnError('wrong_phase');
  let actions: TurnAction[] = [];
  try {
    actions = planActions(game, playerId);
  } catch {
    actions = [];
  }
  return finalize(game, playerId, actions, rng);
}

/** Whether the bot takes the top of the discard pile or draws from the draw pile. */
export function botDraw(game: PlayGame, playerId: string, rng: RandomSource): 'pile' | 'discard' {
  const { round, level, rules } = context(game, playerId);
  const top = round.discardPile.at(-1);
  if (top === undefined) return 'pile';
  const opts = game.options;
  const handRound = requirementsOf(game.rounds[round.index]!) === null;
  if (opts.round8NoDiscardDraw && handRound) return 'pile';
  if (opts.noJokerDiscard && isJoker(top)) return 'pile';
  // 4.3.1: a card the bot already threw away in this round is not taken back. Otherwise two bots
  // could pass cards back and forth for ever without anyone drawing from the pile.
  if (round.discards?.[playerId]?.includes(top)) return 'pile';
  const hand = round.hands[playerId] ?? [];
  const withTop = [...hand, top];
  const value = usefulness(withTop, rules).get(top) ?? 0;
  let want: boolean;
  if (level === 'easy') want = value >= 50 && rng.int(10) < 3;
  else {
    const fitsTable = !!round.cameOut[playerId] && !handRound && !isJoker(top) && layoffTargets(round.melds, [top], rules).length > 0;
    want = isJoker(top) || value >= 30 || fitsTable;
  }
  if (!want && level !== 'hard') return 'pile';
  // The taken card may have to be used at once (9.7): only take it if the plan uses it.
  if (opts.discardMustBeUsed) {
    try {
      const g = draw(game, playerId, 'discard', rng);
      const turn = botTurn(g, playerId, rng);
      if (checkTurn(g, playerId, turn).length > 0) return 'pile';
    } catch {
      return 'pile';
    }
  }
  if (level !== 'hard' || thinking.maxSamples === 0) return want ? 'discard' : 'pile';
  // Hard: a card without any use is never worth showing interest in.
  if (!want && value === 0) return 'pile';
  const sources = want ? (['discard', 'pile'] as const) : (['pile', 'discard'] as const);
  const turnAfter = (source: 'pile' | 'discard') => (g: PlayGame, r: RandomSource) => {
    const drawn = draw(g, playerId, source, r);
    return playTurn(drawn, playerId, botTurn(drawn, playerId, r));
  };
  return sources[thinkAhead(game, playerId, sources.map(turnAfter), rng)]!;
}

/** Out of 10: how likely a bot notices a wrong turn of a person (4.0.0). */
const NOTICE: Record<BotLevel, number> = { easy: 3, medium: 7, hard: 10, expert: 10 };

/**
 * 4.0.0: whether a computer opponent challenges the last turn (rulebook 7, only without automatic
 * checking): the turn of a person broke a rule and a bot notices it. The bots after that person
 * are asked in seat order; the first that notices challenges. Call it once per turn: every
 * call rolls the dice anew. A bot never challenges a correct turn (no penalty risk).
 */
export function botChallenger(game: PlayGame, rng: RandomSource): string | null {
  const round = game.round;
  const last = round?.lastTurn;
  if (!round || !last || last.challenged || last.violations.length === 0 || game.options.autoValidation) return null;
  const seat = game.players.findIndex((p) => p.id === last.player);
  if (seat < 0 || game.players[seat]!.bot) return null;
  const n = game.players.length;
  for (let k = 1; k < n; k++) {
    const p = game.players[(seat + k) % n]!;
    if (p.bot && p.leftInRound === undefined && rng.int(10) < NOTICE[p.bot]) return p.id;
  }
  return null;
}

/** Display name of a bot, e.g. "🤖 Lotte (mittel)"; `levelName` comes from the app's language. */
export function botName(name: string, levelName: string): string {
  return `🤖 ${name} (${levelName})`;
}
