// SM-2 spaced-repetition scheduling engine.
//
// Pure, isolated, and unit-testable: given a card's current SM-2 state and a
// recall grade, it returns the updated state plus the next due date. All date
// math is done in UTC via epoch milliseconds, so it is timezone-independent.

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MIN_EASINESS_FACTOR = 1.3;
const DEFAULT_EASINESS_FACTOR = 2.5;

/** The lowest grade that still counts as a successful recall. */
export const PASSING_GRADE = 3;

export interface Sm2State {
  /** SuperMemo easiness factor (>= 1.3). */
  easinessFactor: number;
  /** Number of consecutive successful repetitions. */
  repetitions: number;
  /** Current inter-repetition interval, in whole days. */
  interval: number;
}

export interface Sm2Result extends Sm2State {
  /** When the card next becomes due (UTC). */
  dueAt: Date;
  /** When this review happened (UTC). */
  lastReviewedAt: Date;
}

/** Initial SM-2 state for a freshly generated card: due immediately. */
export function initialSm2State(): Sm2State {
  return {
    easinessFactor: DEFAULT_EASINESS_FACTOR,
    repetitions: 0,
    interval: 0,
  };
}

function addDays(from: Date, days: number): Date {
  return new Date(from.getTime() + days * MS_PER_DAY);
}

/**
 * Apply the SM-2 algorithm.
 *
 * @param state current scheduling state of the card
 * @param grade recall quality, an integer 0..5 (>= 3 is a pass)
 * @param now   the moment of review (UTC); the next due date is relative to this
 */
export function scheduleCard(
  state: Sm2State,
  grade: number,
  now: Date,
): Sm2Result {
  const q = Math.max(0, Math.min(5, Math.round(grade)));

  let { easinessFactor, repetitions, interval } = state;

  if (q < PASSING_GRADE) {
    // Lapse: reset the repetition streak and re-show after one day.
    repetitions = 0;
    interval = 1;
  } else {
    if (repetitions === 0) {
      interval = 1;
    } else if (repetitions === 1) {
      interval = 6;
    } else {
      interval = Math.round(interval * easinessFactor);
    }
    repetitions += 1;
  }

  // Easiness factor is always updated, then floored at the minimum.
  easinessFactor =
    easinessFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (easinessFactor < MIN_EASINESS_FACTOR) {
    easinessFactor = MIN_EASINESS_FACTOR;
  }

  return {
    easinessFactor,
    repetitions,
    interval,
    dueAt: addDays(now, interval),
    lastReviewedAt: now,
  };
}
