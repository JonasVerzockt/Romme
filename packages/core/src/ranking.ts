/**
 * Ranking (phase 3.2): which list a game counts for, seasons and the shown
 * value. The rating itself (OpenSkill) is computed on the server.
 */
import type { RuleOptions } from './options';

/** Standard (no options) · robber rummy (9.1, whatever else) · house rules (other options). */
export const RANKING_LISTS = ['standard', 'robber', 'house'] as const;
export type RankingList = (typeof RANKING_LISTS)[number];

/** The all-time ranking; seasons are e.g. "2026-Q4". */
export const ALL_TIME = 'all';

/** Rated games before a player shows up in a list (all-time / season). */
export const RANKED_AFTER = { all: 10, season: 3 } as const;
/** Months without a rated game before a player is hidden from the all-time list. */
export const INACTIVE_MONTHS = 6;
/** Rated games per day with the same line-up (more only count in the statistics). */
export const SAME_LINEUP_PER_DAY = 5;
/** Seasons change at midnight in this time zone (CET/CEST). */
export const RANKING_TIME_ZONE = 'Europe/Berlin';

const HOUSE_OPTIONS: (keyof RuleOptions)[] = [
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

export function rankingListOf(options: Partial<RuleOptions>): RankingList {
  if (options.robberRummy) return 'robber';
  return HOUSE_OPTIONS.some((k) => !!options[k]) ? 'house' : 'standard';
}

/** Calendar date ("2026-11-29") in the ranking time zone. */
export function rankingDay(at: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: RANKING_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Season of a moment: calendar quarter in the ranking time zone, e.g. "2026-Q4". */
export function seasonOf(at: Date): string {
  const [year, month] = rankingDay(at).split('-').map(Number) as [number, number];
  return `${year}-Q${Math.floor((month - 1) / 3) + 1}`;
}

export function isSeason(value: string): boolean {
  return /^\d{4}-Q[1-4]$/.test(value);
}

/** The shown value: (μ − 3σ) × 100, rounded; a new player starts at 0. */
export function ratingValue(mu: number, sigma: number): number {
  return Math.round((mu - 3 * sigma) * 100);
}
