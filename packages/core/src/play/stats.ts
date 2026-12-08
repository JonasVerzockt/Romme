/**
 * Personal statistics and badges (plan: "Statistik und Ranking") computed
 * from game summaries. The same code runs on the server.
 */
import { CONTRACTS } from '../rounds';
import { cardOf } from './cards';
import type { BotLevel } from './game';
import type { GameSummary } from './summary';

export type Period = 'all' | 'year' | '3months';
export type Opponents = 'all' | 'humans' | 'bots';
export const OPPONENT_FILTERS: readonly Opponents[] = ['all', 'humans', 'bots'];

export interface StatsFilter {
  period: Period;
  /** 'all' or a rule set key ('standard', …). */
  ruleSet: string;
  /** Games against computer opponents (3.8.0): all, only without bots, only with bots. */
  opponents?: Opponents;
  /** Reference time (ISO), default now. */
  now?: string;
}

export interface RoundFigures {
  contract: string;
  played: number;
  wentOut: number;
  instantHands: number;
  /** Average points in this round (lower is better). */
  avgPoints: number;
}

export interface OpponentFigures {
  accountId: string;
  games: number;
  /** Games where I finished ahead / behind / level. */
  ahead: number;
  behind: number;
}

/** Games against computer opponents of one level. */
export interface BotLevelFigures {
  level: BotLevel;
  /** Games with at least one computer opponent of this level. */
  games: number;
  /** Games where I finished ahead of every computer opponent of this level. */
  ahead: number;
  avgPlace: number;
}

export interface PlayerStats {
  games: number;
  wins: number;
  winRate: number;
  avgPlace: number;
  avgPoints: number;
  best: { total: number; gameId: string; finishedAt: string } | null;
  worst: { total: number; gameId: string; finishedAt: string } | null;
  currentStreak: number;
  longestStreak: number;
  perRound: RoundFigures[];
  strongestRound: string | null;
  weakestRound: string | null;
  instantHands: number;
  zeroRounds: number;
  falseChallenges: number;
  gamesLeft: number;
  opponents: OpponentFigures[];
  gamesPerMonth: { month: string; games: number }[];
  // Extras
  avgGameMinutes: number | null;
  avgTurnsToGoOut: number | null;
  discardDrawShare: number | null;
  jokersLaid: number;
  jokersSwapped: number;
  jokersDiscarded: number;
  runsLaid: number;
  setsLaid: number;
  longestRun: number;
  /** Card faces most often left in hand, e.g. "K♠". */
  commonLeftovers: { card: string; count: number }[];
  /** Per level of computer opponents (only levels I played against). */
  botLevels: BotLevelFigures[];
}

export interface Badge {
  id: BadgeId;
  /** Thresholds; one entry for single-step badges. */
  tiers: number[];
  value: number;
  /** Number of tiers reached (0 = not yet). */
  reached: number;
  /** Only from phase 3 (online play). */
  later?: boolean;
}

export type BadgeId =
  | 'firstGame'
  | 'firstWin'
  | 'regular'
  | 'winner'
  | 'instantHand'
  | 'streak'
  | 'complete'
  | 'cleanGame'
  | 'fairPlay'
  | 'seasonWinner'
  | 'seasonPodium'
  | 'beatEasy'
  | 'beatMedium'
  | 'beatHard'
  | 'beatExpert';

const LEVELS: readonly BotLevel[] = ['easy', 'medium', 'hard', 'expert'];
const BEAT: Record<BotLevel, BadgeId> = { easy: 'beatEasy', medium: 'beatMedium', hard: 'beatHard', expert: 'beatExpert' };

/** Per level: games against it and games finished ahead of all its bots (not counting left games). */
function againstBots(games: readonly GameSummary[], accountId: string): BotLevelFigures[] {
  return LEVELS.map((level) => {
    let n = 0;
    let ahead = 0;
    const places: number[] = [];
    for (const g of games) {
      const bots = g.players.filter((p) => p.bot === level);
      const me = g.players.find((p) => p.accountId === accountId);
      if (!bots.length || !me) continue;
      n += 1;
      places.push(me.place);
      if (!me.left && bots.every((b) => me.place < b.place)) ahead += 1;
    }
    return { level, games: n, ahead, avgPlace: avg(places) };
  }).filter((f) => f.games > 0);
}

const SYMBOL = { clubs: '♣', spades: '♠', hearts: '♥', diamonds: '♦' } as const;

function since(period: Period, now: Date): number {
  if (period === 'all') return -Infinity;
  const d = new Date(now);
  if (period === 'year') d.setFullYear(d.getFullYear() - 1);
  else d.setMonth(d.getMonth() - 3);
  return d.getTime();
}

/** The games of one account, oldest first, optionally filtered. */
export function gamesOf(summaries: readonly GameSummary[], accountId: string, filter?: StatsFilter): GameSummary[] {
  const now = new Date(filter?.now ?? Date.now());
  const from = filter ? since(filter.period, now) : -Infinity;
  return summaries
    .filter((g) => g.players.some((p) => p.accountId === accountId))
    .filter((g) => !filter || filter.ruleSet === 'all' || g.ruleSet === filter.ruleSet)
    .filter((g) => {
      const o = filter?.opponents ?? 'all';
      return o === 'all' || g.players.some((p) => p.bot) === (o === 'bots');
    })
    .filter((g) => Date.parse(g.finishedAt) >= from)
    .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt));
}

function streaks(wins: boolean[]): { current: number; longest: number } {
  let longest = 0;
  let run = 0;
  for (const w of wins) {
    run = w ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return { current: run, longest };
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function computeStats(summaries: readonly GameSummary[], accountId: string, filter: StatsFilter): PlayerStats {
  const games = gamesOf(summaries, accountId, filter);
  const me = (g: GameSummary) => g.players.findIndex((p) => p.accountId === accountId);
  const totals = games.map((g) => ({ g, p: g.players[me(g)]! }));
  const wins = totals.map(({ p }) => p.place === 1 && !p.left);
  const st = streaks(wins);

  const roundMap = new Map<string, { played: number; wentOut: number; instant: number; points: number[] }>();
  let zeroRounds = 0;
  let instantHands = 0;
  const turnsToGoOut: number[] = [];
  let pile = 0;
  let discard = 0;
  let jokersLaid = 0;
  let jokersSwapped = 0;
  let jokersDiscarded = 0;
  let runsLaid = 0;
  let setsLaid = 0;
  let longestRun = 0;
  const leftovers = new Map<string, number>();
  for (const g of games) {
    const i = me(g);
    for (const r of g.rounds) {
      const rp = r.players[i];
      if (!rp) continue;
      const key = r.contract;
      const e = roundMap.get(key) ?? { played: 0, wentOut: 0, instant: 0, points: [] };
      e.played += 1;
      e.points.push(rp.points);
      if (r.winner === i) {
        e.wentOut += 1;
        turnsToGoOut.push(rp.turns);
        if (r.instantHand) {
          e.instant += 1;
          instantHands += 1;
        }
      }
      roundMap.set(key, e);
      if (rp.points === 0) zeroRounds += 1;
      pile += rp.drawPile;
      discard += rp.drawDiscard;
      jokersLaid += rp.jokersLaid;
      jokersSwapped += rp.jokersSwapped;
      jokersDiscarded += rp.jokersDiscarded;
      for (const m of rp.melds) {
        if (m.kind === 'run') {
          runsLaid += 1;
          longestRun = Math.max(longestRun, m.length);
        } else setsLaid += 1;
      }
      for (const c of rp.cardsLeft) {
        const pc = cardOf(c);
        const face = pc.joker ? 'Joker' : `${pc.rank}${SYMBOL[pc.suit!]}`;
        leftovers.set(face, (leftovers.get(face) ?? 0) + 1);
      }
    }
  }
  const order = [...CONTRACTS, 'custom'];
  const perRound = [...roundMap.entries()]
    .map(([contract, e]) => ({
      contract,
      played: e.played,
      wentOut: e.wentOut,
      instantHands: e.instant,
      avgPoints: avg(e.points),
    }))
    .sort((a, b) => order.indexOf(a.contract) - order.indexOf(b.contract));
  const ranked = [...perRound].sort((a, b) => a.avgPoints - b.avgPoints);

  const opp = new Map<string, OpponentFigures>();
  for (const { g, p } of totals) {
    for (const o of g.players) {
      if (!o.accountId || o.accountId === accountId) continue;
      const e = opp.get(o.accountId) ?? { accountId: o.accountId, games: 0, ahead: 0, behind: 0 };
      e.games += 1;
      if (p.place < o.place) e.ahead += 1;
      else if (p.place > o.place) e.behind += 1;
      opp.set(o.accountId, e);
    }
  }

  const months = new Map<string, number>();
  for (const g of games) months.set(g.finishedAt.slice(0, 7), (months.get(g.finishedAt.slice(0, 7)) ?? 0) + 1);
  const durations = games
    .map((g) => (Date.parse(g.finishedAt) - Date.parse(g.startedAt)) / 60000)
    .filter((m) => Number.isFinite(m) && m > 0);
  const byTotal = [...totals].filter(({ p }) => !p.left).sort((a, b) => a.p.total - b.p.total);
  const pick = (x: (typeof totals)[number] | undefined) =>
    x ? { total: x.p.total, gameId: x.g.gameId, finishedAt: x.g.finishedAt } : null;

  return {
    games: games.length,
    wins: wins.filter(Boolean).length,
    winRate: games.length ? wins.filter(Boolean).length / games.length : 0,
    avgPlace: avg(totals.map(({ p }) => p.place)),
    avgPoints: avg(totals.map(({ p }) => p.total)),
    best: pick(byTotal[0]),
    worst: pick(byTotal.at(-1)),
    currentStreak: st.current,
    longestStreak: st.longest,
    perRound,
    strongestRound: ranked[0]?.contract ?? null,
    weakestRound: ranked.length > 1 ? ranked.at(-1)!.contract : null,
    instantHands,
    zeroRounds,
    falseChallenges: games.reduce((s, g) => s + (g.falseChallenges[me(g)] ?? 0), 0),
    gamesLeft: totals.filter(({ p }) => p.left).length,
    opponents: [...opp.values()].sort((a, b) => b.games - a.games),
    gamesPerMonth: [...months.entries()].sort().map(([month, n]) => ({ month, games: n })),
    avgGameMinutes: durations.length ? avg(durations) : null,
    avgTurnsToGoOut: turnsToGoOut.length ? avg(turnsToGoOut) : null,
    discardDrawShare: pile + discard ? discard / (pile + discard) : null,
    jokersLaid,
    jokersSwapped,
    jokersDiscarded,
    runsLaid,
    setsLaid,
    longestRun,
    commonLeftovers: [...leftovers.entries()]
      .map(([card, count]) => ({ card, count }))
      .sort((a, b) => b.count - a.count || a.card.localeCompare(b.card))
      .slice(0, 5),
    botLevels: againstBots(games, accountId),
  };
}

const TIERS: Record<BadgeId, number[]> = {
  firstGame: [1],
  firstWin: [1],
  regular: [10, 50, 100, 500],
  winner: [10, 50, 100],
  instantHand: [1, 10, 50],
  streak: [3, 5, 10],
  complete: [CONTRACTS.length],
  cleanGame: [1],
  fairPlay: [50],
  seasonWinner: [1],
  seasonPodium: [1],
  beatEasy: [1, 10, 50],
  beatMedium: [1, 10, 50],
  beatHard: [1, 10, 50],
  beatExpert: [1, 10, 50],
};

/** All badges with progress (all time, all rule sets). */
export function computeBadges(
  summaries: readonly GameSummary[],
  accountId: string,
  /** Season places from the server's rankings (phase 3.2); without them the badges come later. */
  season?: { winner: number; podium: number },
): Badge[] {
  const all = computeStats(summaries, accountId, { period: 'all', ruleSet: 'all' });
  const games = gamesOf(summaries, accountId);
  const me = (g: GameSummary) => g.players.findIndex((p) => p.accountId === accountId);
  const wentOutIn = new Set<string>();
  let cleanGames = 0;
  let fair = 0;
  let longestFair = 0;
  for (const g of games) {
    const i = me(g);
    const p = g.players[i]!;
    g.rounds.forEach((r) => {
      if (r.winner === i && r.contract !== 'custom') wentOutIn.add(r.contract);
    });
    if (p.place === 1 && p.total === 0 && !p.left) cleanGames += 1;
    fair = p.left ? 0 : fair + 1;
    longestFair = Math.max(longestFair, fair);
  }
  const values: Record<BadgeId, number> = {
    firstGame: all.games,
    firstWin: all.wins,
    regular: all.games,
    winner: all.wins,
    instantHand: all.instantHands,
    streak: all.longestStreak,
    complete: wentOutIn.size,
    cleanGame: cleanGames,
    fairPlay: longestFair,
    seasonWinner: season?.winner ?? 0,
    seasonPodium: season?.podium ?? 0,
    beatEasy: 0,
    beatMedium: 0,
    beatHard: 0,
    beatExpert: 0,
  };
  for (const f of all.botLevels) values[BEAT[f.level]] = f.ahead;
  return (Object.keys(TIERS) as BadgeId[]).map((id) => {
    const tiers = TIERS[id];
    return {
      id,
      tiers,
      value: values[id],
      reached: tiers.filter((t) => values[id] >= t).length,
      ...(!season && (id === 'seasonWinner' || id === 'seasonPodium') ? { later: true } : {}),
    };
  });
}

/** Badges (or higher tiers) reached in `after` but not in `before`. */
export function newBadges(before: readonly Badge[], after: readonly Badge[]): Badge[] {
  return after.filter((b) => b.reached > (before.find((x) => x.id === b.id)?.reached ?? 0));
}
