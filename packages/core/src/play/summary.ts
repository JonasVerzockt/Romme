/**
 * Game summaries for statistics (phase 2.6): what is uploaded to the server
 * for a finished game. A summary, not a move history; guests are anonymous.
 */
import { defaultOptions, type RuleOptions } from '../options';
import { standardRounds, type RoundDef } from '../rounds';
import type { CardId } from './cards';
import { playStandings, type BotLevel, type PlayGame, type RoundPlayerStats } from './game';

export interface SummaryPlayer {
  /** Account on the server; null for guests. */
  accountId: string | null;
  /** 1, 2, … for guests (no names leave the device). */
  guest: number | null;
  place: number;
  total: number;
  left: boolean;
  /** A computer opponent and its level (3.8.0). */
  bot?: BotLevel;
}

export interface SummaryRoundPlayer extends RoundPlayerStats {
  points: number;
  cardsLeft: CardId[];
}

export interface SummaryRound {
  /** Standard contract key (e.g. "run3"), or "custom". */
  contract: string;
  isHand: boolean;
  /** Index into players; null without a winner. */
  winner: number | null;
  instantHand: boolean;
  startedAt?: string;
  endedAt?: string;
  /** Same order as players; null for a player who had left. */
  players: (SummaryRoundPlayer | null)[];
}

export interface GameSummary {
  formatVersion: 1;
  /** The game's id on the device (the server ignores a second upload). */
  gameId: string;
  startedAt: string;
  finishedAt: string;
  /** "standard", or a readable key of the rule options and rounds that differ. */
  ruleSet: string;
  players: SummaryPlayer[];
  rounds: SummaryRound[];
  /** Per player: false challenges made (rulebook 7). */
  falseChallenges: number[];
}

/** Options that change the rules (not the timer, checking or practice mode). */
const RULE_OPTIONS: (keyof RuleOptions)[] = [
  'robberRummy',
  'instantHandBonus',
  'swappedJokerMustBeMelded',
  'exactContractLength',
  'limitedRunLength',
  'discardMustBeUsed',
  'noJokerDiscard',
  'round8DoublePoints',
  'round8NoDiscardDraw',
  'round8FirstLapComeOut',
  'allowFirstLapComeOut',
];

/** "standard" for the plain rulebook; otherwise e.g. "robberRummy+instantHandBonus|rounds:…". */
export function ruleSetKey(options: RuleOptions, rounds: readonly RoundDef[]): string {
  const def = defaultOptions();
  const parts: string[] = RULE_OPTIONS.filter((k) => options[k] !== def[k]).sort();
  if (options.falseChallengePenalty > 0) parts.push(`penalty${options.falseChallengePenalty}`);
  const std = standardRounds();
  const standardList =
    rounds.length === std.length && rounds.every((r, i) => r.contract === std[i]!.contract && r.contract !== null);
  if (!standardList) {
    parts.push(
      `rounds:${rounds
        .map((r) => r.contract ?? (r.isHand ? 'hand' : (r.requirements ?? []).map((q) => `${q.kind}${q.length}`).join('+')))
        .join(',')}`,
    );
  }
  return parts.length ? parts.join('|') : 'standard';
}

/** The summary of a finished game, or null if it does not count (not finished, practice). */
export function summarizeGame(game: PlayGame): GameSummary | null {
  if (!game.finished || game.options.practiceMode) return null;
  const standings = playStandings(game);
  let guest = 0;
  const players: SummaryPlayer[] = game.players.map((p) => {
    const s = standings.find((x) => x.playerId === p.id)!;
    return {
      accountId: p.accountId ?? null,
      guest: p.accountId || p.bot ? null : ++guest,
      place: s.place,
      total: s.total,
      left: p.leftInRound !== undefined,
      ...(p.bot ? { bot: p.bot } : {}),
    };
  });
  const index = new Map(game.players.map((p, i) => [p.id, i]));
  const rounds: SummaryRound[] = game.results.map((r, ri) => {
    const def = game.rounds[ri]!;
    return {
      contract: def.contract ?? 'custom',
      isHand: def.isHand,
      winner: r.winnerId === null ? null : (index.get(r.winnerId) ?? null),
      instantHand: r.instantHand,
      startedAt: r.startedAt,
      endedAt: r.endedAt,
      players: game.players.map((p) => {
        if (r.points[p.id] === undefined) return null;
        const st = r.stats?.[p.id];
        return {
          points: r.points[p.id]!,
          cardsLeft: [...(r.handsLeft?.[p.id] ?? [])],
          turns: st?.turns ?? 0,
          drawPile: st?.drawPile ?? 0,
          drawDiscard: st?.drawDiscard ?? 0,
          jokersLaid: st?.jokersLaid ?? 0,
          jokersSwapped: st?.jokersSwapped ?? 0,
          jokersDiscarded: st?.jokersDiscarded ?? 0,
          melds: [...(st?.melds ?? [])],
        };
      }),
    };
  });
  const falseChallenges = game.players.map(
    (p) =>
      game.results
        .flatMap((r) => r.events)
        .filter((e) => e.type === 'false_challenge' && e.challenger === p.id).length,
  );
  return {
    formatVersion: 1,
    gameId: game.id,
    startedAt: game.createdAt,
    finishedAt: game.finishedAt ?? game.updatedAt,
    ruleSet: ruleSetKey(game.options, game.rounds),
    players,
    rounds,
    falseChallenges,
  };
}

/** Stands for the person on this device in local statistics (no account, 3.8.0). */
export const LOCAL_ME = 'local';

/** Summaries of the finished games played without an account; "me" counts as LOCAL_ME. */
export function localSummaries(games: readonly PlayGame[]): GameSummary[] {
  const out: GameSummary[] = [];
  for (const g of games) {
    const me = g.players.findIndex((p) => p.me);
    if (me < 0) continue;
    const s = summarizeGame(g);
    if (!s) continue;
    s.players[me] = { ...s.players[me]!, accountId: LOCAL_ME, guest: null };
    out.push(s);
  }
  return out;
}

/** 4.0.0: whether a game was played on this device without an account (seat marked `me`) and can go to an account. */
export function isClaimable(game: PlayGame): boolean {
  return !game.options.practiceMode && game.players.some((p) => p.me && !p.accountId) && !game.players.some((p) => p.accountId);
}

/**
 * 4.0.0: the person takes a local game into their account: their seat (`me`) gets the account,
 * so the game is uploaded like any other and counts in the account's statistics.
 */
export function claimGame(game: PlayGame, accountId: string, serverUrl: string, name?: string): PlayGame {
  const players = game.players.map(({ me, ...p }) => (me && !p.accountId ? { ...p, accountId, ...(name ? { name } : {}) } : me ? { ...p, me } : p));
  return { ...game, players, serverUrl };
}
