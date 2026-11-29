/**
 * Round contracts (rulebook section 3) and the editable round list (option 9.13).
 */

export const CONTRACTS = [
  'run3',
  'set3',
  'run3set3',
  'run4',
  'set4',
  'run4set4',
  'run7',
  'hand',
] as const;
export type Contract = (typeof CONTRACTS)[number];

/** One combination a custom round requires (option 9.13, playing by the rules). */
export interface RoundRequirement {
  kind: 'run' | 'set';
  length: number;
}

export interface RoundDef {
  /** A standard contract, or null for a custom round. */
  contract: Contract | null;
  /** Name of a custom round (only used when contract is null). */
  customName?: string;
  /** "Hand" round: the instant-hand bonus never applies here (option 9.2). */
  isHand: boolean;
  /** Custom rounds when playing (9.13): the combinations to come out with. Not used for hand rounds. */
  requirements?: RoundRequirement[];
}

/** The 8 standard rounds in their fixed order. */
export function standardRounds(): RoundDef[] {
  return CONTRACTS.map((contract) => ({ contract, isHand: contract === 'hand' }));
}

export function customRound(name: string, isHand = false): RoundDef {
  return { contract: null, customName: name.trim(), isHand };
}

export function validateRounds(rounds: RoundDef[]): string[] {
  const errors: string[] = [];
  if (rounds.length === 0) errors.push('noRounds');
  rounds.forEach((r, i) => {
    if (r.contract === null && !r.customName?.trim()) errors.push(`emptyRoundName:${i}`);
  });
  return errors;
}
