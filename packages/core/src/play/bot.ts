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
 *   when that pays (option 9.2).
 */
import { cardOf, isJoker, playingCardValue, rankIndex, type CardId } from './cards';
import { requirementsOf, type Requirement } from './contract';
import { meldOptions, layoffOptions } from './arrange';
import {
  checkTurn,
  discardWeight,
  draw,
  firstLapBlocksComeOut,
  previewActions,
  TurnError,
  type BotLevel,
  type PlayGame,
  type TurnAction,
  type TurnInput,
} from './game';
import { candidates, layoffTargets, type Candidate } from './hints';
import type { Meld, MeldInput, MeldRules } from './melds';
import type { RandomSource } from './random';

export const BOT_LEVELS: readonly BotLevel[] = ['easy', 'medium', 'hard'];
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
  return { round, level: player.bot ?? 'medium', rules: rulesOf(game) };
}

// ---------------------------------------------------------------------------
// How useful a card is in a hand
// ---------------------------------------------------------------------------

/** Higher = keep. Jokers most, then cards in complete combinations, then cards with a partner. */
function usefulness(hand: readonly CardId[], rules: MeldRules): Map<CardId, number> {
  const out = new Map<CardId, number>();
  const cands = candidates(hand, rules);
  for (const c of hand) out.set(c, isJoker(c) ? 100 : discardWeight(c, hand) === 2 ? 10 : 0);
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
  const use = usefulness(hand, rules);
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
function layMore(game: PlayGame, playerId: string, plan: Planner, level: BotLevel, rules: MeldRules) {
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
  for (let k = actions.length; k >= 0; k--) {
    const acts = actions.slice(0, k);
    let state: ReturnType<typeof previewActions>;
    try {
      state = previewActions(game, playerId, acts);
    } catch {
      continue;
    }
    if (state.bench.length || state.hand.length === 0) continue;
    for (const d of discardOrder(game, playerId, state.hand, state.melds, rng)) {
      try {
        if (checkTurn(game, playerId, { actions: acts, discard: d }).length === 0) return { actions: acts, discard: d };
      } catch {
        // impossible turn: try the next card
      }
    }
  }
  // No legal turn at all (e.g. only jokers under option 9.8): discard as well as possible.
  const hand = game.round!.hands[playerId]!;
  return { actions: [], discard: discardOrder(game, playerId, hand, game.round!.melds, rng)[0]! };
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
  const hand = round.hands[playerId] ?? [];
  const withTop = [...hand, top];
  const value = usefulness(withTop, rules).get(top) ?? 0;
  let want: boolean;
  if (level === 'easy') want = value >= 50 && rng.int(10) < 3;
  else {
    const fitsTable = !!round.cameOut[playerId] && !handRound && !isJoker(top) && layoffTargets(round.melds, [top], rules).length > 0;
    want = isJoker(top) || value >= 30 || fitsTable;
  }
  if (!want) return 'pile';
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
  return 'discard';
}

/** Display name of a bot, e.g. "🤖 Lotte (mittel)"; `levelName` comes from the app's language. */
export function botName(name: string, levelName: string): string {
  return `🤖 ${name} (${levelName})`;
}
