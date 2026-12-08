/**
 * Expert level (nightly, experimental): a small neural network that rates a round that is not
 * over yet. It is trained outside the app on games the hard level played against itself
 * (training/README.md) and only computed here: a plain multilayer perceptron with ReLU, so no
 * library is needed.
 *
 * The network is used on the tables the hard level imagines while thinking ahead. Such a table is
 * complete (the bot dealt the unseen cards itself), so the features may use every hand; the bot
 * still never sees the real hands of the others.
 */
import { handEstimate, usefulness } from './bot';
import { isJoker, playingCardValue } from './cards';
import { requirementsOf } from './contract';
import type { PlayGame } from './game';
import { layoffTargets } from './hints';
import type { MeldRules } from './melds';

/** Raised whenever the features change: weights trained on other features do not fit. */
export const FEATURE_VERSION = 2;
const SEATS = 8;
const GLOBAL = 22;
const PER_SEAT = 10;
/** 52 faces (suit × 13 + rank, as `id % 52`) and the joker. */
export const FACES = 53;
/** Where the face blocks start: the own hand, then the cards everyone can see. */
export const OWN_FACES = GLOBAL + SEATS * PER_SEAT;
export const SEEN_FACES = OWN_FACES + FACES;
export const FEATURE_COUNT = SEEN_FACES + FACES;

/**
 * The table from the view of `playerId` as numbers, seats counted clockwise from that player.
 * Everything is scaled to roughly 0–1.
 */
export function features(game: PlayGame, playerId: string): Float32Array {
  const x = new Float32Array(FEATURE_COUNT);
  const round = game.round!;
  const rules: MeldRules = { limitedRunLength: game.options.limitedRunLength };
  const n = game.players.length;
  const me = game.players.findIndex((p) => p.id === playerId);
  // Global
  x[Math.min(7, round.index)] = 1;
  x[8] = requirementsOf(game.rounds[round.index]!) === null ? 1 : 0;
  x[9] = round.drawPile.length / 110;
  x[10] = round.discardPile.length / 110;
  x[11] = n / 8;
  x[12] = round.melds.length / 20;
  x[13 + Math.min(7, (round.current - me + n) % n)] = 1;
  x[21] = round.phase === 'draw' ? 1 : 0;
  // Seats
  for (let k = 0; k < Math.min(n, SEATS); k++) {
    const p = game.players[(me + k) % n]!;
    if (p.leftInRound !== undefined) continue;
    const hand = round.hands[p.id] ?? [];
    const use = usefulness(hand, rules);
    let value = 0;
    let jokers = 0;
    let u50 = 0;
    let u30 = 0;
    let u10 = 0;
    let layoff = 0;
    for (const c of hand) {
      value += playingCardValue(c);
      if (isJoker(c)) jokers++;
      const u = use.get(c) ?? 0;
      if (u >= 50) u50++;
      else if (u >= 30) u30++;
      else if (u >= 10) u10++;
      if (round.melds.length && !isJoker(c) && layoffTargets(round.melds, [c], rules).length > 0) layoff++;
    }
    const o = GLOBAL + k * PER_SEAT;
    x[o] = 1;
    x[o + 1] = hand.length / 15;
    x[o + 2] = round.cameOut[p.id] ? 1 : 0;
    x[o + 3] = handEstimate(hand, !!round.cameOut[p.id], rules) / 100;
    x[o + 4] = value / 100;
    x[o + 5] = jokers / 3;
    x[o + 6] = u50 / 15;
    x[o + 7] = u30 / 15;
    x[o + 8] = u10 / 15;
    x[o + 9] = layoff / 15;
  }
  // Own hand by face (two decks: up to 2 of each face; up to 6 jokers)
  addFaces(x, OWN_FACES, round.hands[playerId] ?? []);
  // Cards everyone can see, so they will not come any more: discard pile and table
  addFaces(x, SEEN_FACES, round.discardPile);
  for (const m of round.melds) addFaces(x, SEEN_FACES, m.cards);
  return x;
}

function addFaces(x: Float32Array, at: number, cards: readonly number[]): void {
  for (const c of cards) {
    if (isJoker(c)) x[at + 52]! += 1 / 6;
    else x[at + (c % 52)]! += 0.5;
  }
}

/** Weights as written by training/train.py. */
export interface ValueNetWeights {
  featureVersion: number;
  /** Network output times this = points (others' average minus own). */
  yScale: number;
  /** How the network was made (training settings and measurements), for anyone who trains it again. */
  recipe?: Record<string, unknown>;
  layers: { w: number[][]; b: number[] }[];
}

/** The network as a function of the features; the result is in points. */
export function mlp(weights: ValueNetWeights): (x: Float32Array) => number {
  if (weights.featureVersion !== FEATURE_VERSION) throw new Error('valueNet: weights for other features');
  const layers = weights.layers.map((l) => ({ w: l.w.map((row) => Float32Array.from(row)), b: Float32Array.from(l.b) }));
  if (layers[0]?.w[0]?.length !== FEATURE_COUNT) throw new Error('valueNet: wrong input size');
  return (x) => {
    let a = x;
    layers.forEach((l, i) => {
      const out = new Float32Array(l.b.length);
      for (let j = 0; j < out.length; j++) {
        const row = l.w[j]!;
        let s = l.b[j]!;
        for (let k = 0; k < row.length; k++) s += row[k]! * a[k]!;
        out[j] = i < layers.length - 1 && s < 0 ? 0 : s;
      }
      a = out;
    });
    return a[0]! * weights.yScale;
  };
}

/** A rating function for the hard level's `leafValue` (see setBotThinking). */
export function valueNet(weights: ValueNetWeights): (game: PlayGame, playerId: string) => number {
  const net = mlp(weights);
  return (game, playerId) => net(features(game, playerId));
}
