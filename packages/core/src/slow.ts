/**
 * Leisurely online games (phase 3.4): hours or days per turn. At night
 * (22:00–08:00 in the time zone of the player to move) the turn time pauses.
 */

/** Choices for the time per turn, in hours. */
export const SLOW_TURN_HOURS = [1, 8, 24, 72] as const;
export const SLOW_TURN_DEFAULT = 24;
/** Night rest in the player's local time: [from, to) hours. */
export const NIGHT_FROM = 22;
export const NIGHT_TO = 8;
/** Warn this long before the turn time runs out. */
export const SLOW_WARN_MS = 60 * 60 * 1000;

const STEP = 60_000;
const formatters = new Map<string, Intl.DateTimeFormat>();

function hourIn(at: number, timeZone: string): number {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' });
    formatters.set(timeZone, f);
  }
  return Number(f.format(at));
}

/** A valid IANA time zone, else Europe/Berlin. */
export function safeTimeZone(tz: string | null | undefined): string {
  if (!tz) return 'Europe/Berlin';
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return tz;
  } catch {
    return 'Europe/Berlin';
  }
}

/** Night rest at this moment in this time zone? */
export function isNight(at: number, timeZone: string): boolean {
  const h = hourIn(at, timeZone);
  return h >= NIGHT_FROM || h < NIGHT_TO;
}

/** The next morning (08:00) after `at` in this time zone, to the minute. */
export function nextMorning(at: number, timeZone: string): number {
  let t = at - (at % STEP);
  while (isNight(t, timeZone)) t += STEP;
  return Math.max(t, at);
}

/**
 * When `ms` of awake time (outside the night rest) have passed after `start`.
 * Counts in whole minutes; at most a few thousand steps for 72 hours.
 */
export function addAwakeTime(start: number, ms: number, timeZone: string): number {
  let t = start;
  let left = ms;
  while (left > 0) {
    if (isNight(t, timeZone)) {
      t = nextMorning(t, timeZone);
      continue;
    }
    // Jump to the next full hour (night starts and ends on full hours) or to the end.
    const toHour = 3_600_000 - (t % 3_600_000);
    const step = Math.min(left, toHour);
    t += step;
    left -= step;
  }
  return t;
}
