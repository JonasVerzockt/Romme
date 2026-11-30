import { describe, expect, it } from 'vitest';
import { addAwakeTime, isNight, nextMorning, safeTimeZone } from './slow';

const B = 'Europe/Berlin';
const at = (s: string) => Date.parse(s);

describe('leisurely turn time with night rest (3.4)', () => {
  it('night is 22:00–08:00 local time', () => {
    expect(isNight(at('2026-11-30T20:59:00Z'), B)).toBe(false); // 21:59 CET
    expect(isNight(at('2026-11-30T21:00:00Z'), B)).toBe(true); // 22:00
    expect(isNight(at('2026-12-01T06:59:00Z'), B)).toBe(true); // 07:59
    expect(isNight(at('2026-12-01T07:00:00Z'), B)).toBe(false); // 08:00
    expect(isNight(at('2026-12-01T07:00:00Z'), 'America/New_York')).toBe(true); // 02:00 there
  });
  it('the turn time pauses at night', () => {
    // 1 h from 21:30 CET: 30 min tonight, the rest from 08:00 → 08:30
    expect(addAwakeTime(at('2026-11-30T20:30:00Z'), 3_600_000, B)).toBe(at('2026-12-01T07:30:00Z'));
    // 24 h from 12:00: 10 h until 22:00, 14 h the next day (08–22) → next day 22:00
    expect(addAwakeTime(at('2026-11-30T11:00:00Z'), 24 * 3_600_000, B)).toBe(at('2026-12-01T21:00:00Z'));
    // Started at night: counts from 08:00
    expect(addAwakeTime(at('2026-11-30T23:00:00Z'), 3_600_000, B)).toBe(at('2026-12-01T08:00:00Z'));
    // Across the switch to summer time (29 March 2026, 02:00 → 03:00 in Berlin): still 08:00 local
    expect(nextMorning(at('2026-03-28T22:00:00Z'), B)).toBe(at('2026-03-29T06:00:00Z'));
  });
  it('unknown time zones fall back to Berlin', () => {
    expect(safeTimeZone('Mars/Olympus')).toBe('Europe/Berlin');
    expect(safeTimeZone('Asia/Tokyo')).toBe('Asia/Tokyo');
  });
});
