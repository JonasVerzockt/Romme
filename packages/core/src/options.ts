/**
 * Optional rules (rulebook section 9).
 *
 * Only the options that affect scoring are used by the score keeper.
 * The others are already modelled so that the later game engine
 * (phase 2) can use the same configuration.
 */
export interface RuleOptions {
  /** 9.1 Robber rummy. */
  robberRummy: boolean;
  /** 9.2 Instant-hand bonus: other players' cards count double (not in the hand round). */
  instantHandBonus: boolean;
  /** 9.3 Turn timer in seconds, 0 = off. */
  turnTimerSeconds: number;
  /** 9.4 A swapped joker must be melded in the same turn. */
  swappedJokerMustBeMelded: boolean;
  /** 9.5 Combinations exactly as long as required when coming out. */
  exactContractLength: boolean;
  /** 9.6 Runs limited to 13 cards, no card twice. */
  limitedRunLength: boolean;
  /** 9.7 A card from the discard pile must be used in the same turn. */
  discardMustBeUsed: boolean;
  /** 9.8 Jokers may not be discarded / picked up. */
  noJokerDiscard: boolean;
  /** 9.9 Automatic validation instead of challenges. */
  autoValidation: boolean;
  /** 9.10 Penalty points for a false challenge, 0 = off. */
  falseChallengePenalty: number;
  /** 9.11a Hand round: points count double. */
  round8DoublePoints: boolean;
  /** 9.11b Hand round: no drawing from the discard pile. */
  round8NoDiscardDraw: boolean;
  /** 9.11c Hand round: coming out allowed in the first lap. */
  round8FirstLapComeOut: boolean;
  /** 9.12 Allow coming out in the first lap. */
  allowFirstLapComeOut: boolean;
  /** 9.13 Freely editable round list. */
  customRounds: boolean;
  /** 9.14 Practice mode. */
  practiceMode: boolean;
}

export const DEFAULT_FALSE_CHALLENGE_PENALTY = 5;
/** 9.3 Default turn timer when switched on. */
export const DEFAULT_TURN_TIMER_SECONDS = 60;

export function defaultOptions(): RuleOptions {
  return {
    robberRummy: false,
    instantHandBonus: false,
    turnTimerSeconds: 0,
    swappedJokerMustBeMelded: false,
    exactContractLength: false,
    limitedRunLength: false,
    discardMustBeUsed: false,
    noJokerDiscard: false,
    autoValidation: false,
    falseChallengePenalty: 0,
    round8DoublePoints: false,
    round8NoDiscardDraw: false,
    round8FirstLapComeOut: false,
    allowFirstLapComeOut: false,
    customRounds: false,
    practiceMode: false,
  };
}
