/**
 * Round contracts as requirements (rulebook 3) and the check whether the
 * melds laid in one turn fulfil them ("coming out").
 */
import type { Contract, RoundDef, RoundRequirement } from '../rounds';
import type { Meld, MeldKind } from './melds';
import { isValidMeld } from './melds';

export type Requirement = RoundRequirement & { kind: MeldKind };

/** null = the hand round: everything but the discard must be laid at once. */
export const CONTRACT_REQUIREMENTS: Record<Contract, Requirement[] | null> = {
  run3: [{ kind: 'run', length: 3 }],
  set3: [{ kind: 'set', length: 3 }],
  run3set3: [
    { kind: 'run', length: 3 },
    { kind: 'set', length: 3 },
  ],
  run4: [{ kind: 'run', length: 4 }],
  set4: [{ kind: 'set', length: 4 }],
  run4set4: [
    { kind: 'run', length: 4 },
    { kind: 'set', length: 4 },
  ],
  run7: [{ kind: 'run', length: 7 }],
  hand: null,
};

/** The requirements of a round; null for a hand round. Throws for custom rounds without requirements. */
export function requirementsOf(round: RoundDef): Requirement[] | null {
  if (round.contract) return CONTRACT_REQUIREMENTS[round.contract];
  if (round.isHand) return null;
  if (!round.requirements?.length) throw new Error('custom round without requirements');
  return round.requirements;
}

/** Whether a custom round can be played: a hand round, or 1–4 runs (3–20 cards) / sets (3–4 cards). */
export function isPlayableRound(round: RoundDef): boolean {
  if (round.contract || round.isHand) return true;
  const req = round.requirements ?? [];
  return (
    req.length >= 1 &&
    req.length <= 4 &&
    req.every((r) => (r.kind === 'run' ? r.length >= 3 && r.length <= 20 : r.kind === 'set' && r.length >= 3 && r.length <= 4))
  );
}

/**
 * Whether the valid melds among `melds` can be assigned to the requirements,
 * one meld per requirement. With `exact` (option 9.5) the assigned melds must
 * have exactly the required length; otherwise longer is fine.
 */
export function fulfils(requirements: readonly Requirement[], melds: readonly Meld[], exact: boolean): boolean {
  const usable = melds.filter(isValidMeld);
  const fits = (r: Requirement, m: Meld) =>
    m.kind === r.kind && (exact ? m.cards.length === r.length : m.cards.length >= r.length);
  const assign = (i: number, used: Set<number>): boolean => {
    if (i === requirements.length) return true;
    return usable.some((m, j) => !used.has(j) && fits(requirements[i]!, m) && assign(i + 1, new Set([...used, j])));
  };
  return assign(0, new Set());
}
