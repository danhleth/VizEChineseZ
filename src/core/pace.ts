// How long the day's reviews take, and whether today is a busy review day: the day's review
// workload (what was graded today plus what is still due) leaves no room for a lesson within the
// learner's daily study time (Settings: 15, 20 or 30 minutes; SC-002 is the 15-minute default).
//
// The estimate uses the learner's own pace: the median answer time (ReviewLogEntry.elapsedMs,
// time from the card appearing to the grade) over their recent reviews, and the share of
// recent grades that were "again" (each one shows the card once more). Until there is enough
// history a default pace is used.

import type { ReviewLogEntry } from './types';

/** Seconds per card before the learner has enough history. */
export const DEFAULT_SECONDS_PER_CARD = 12;
/** Measured answers needed before the learner's own pace is used. */
export const MIN_PACE_SAMPLES = 20;
/** How many recent reviews the pace is taken from. */
export const PACE_WINDOW = 200;
/** "Again" share assumed before there is enough history. */
export const DEFAULT_AGAIN_RATE = 0.12;
/**
 * Extra showings each "again" costs within the session: the retry, then usually one more after
 * the short learning step that follows (core/session.ts › SESSION_RETURN_WINDOW). Measured in
 * the course simulations: 1.21 showings per due card at a 12 % "again" rate.
 */
export const SHOWINGS_PER_AGAIN = 1.75;

/**
 * The default daily study time (SC-002) and the part of it a lesson takes. A lesson is 6–8 word cards plus a
 * 12–16 question quiz, so 7 minutes is the realistic figure for a beginner rather than 5.
 */
export const DAILY_BUDGET_MINUTES = 15;
export const LESSON_MINUTES = 7;
/** Above this, the day's reviews leave no room for a lesson in the default study time. */
export const BUSY_REVIEW_MINUTES = DAILY_BUDGET_MINUTES - LESSON_MINUTES;

/** Review minutes above which a day is busy, for a daily study time (minutes) of `studyMinutes`. */
export function busyThresholdMinutes(studyMinutes: number = DAILY_BUDGET_MINUTES): number {
  return studyMinutes - LESSON_MINUTES;
}

export interface Pace {
  /** Median seconds per card appearance. */
  readonly secondsPerCard: number;
  /** Share of grades that were "again", in [0, 1). */
  readonly againRate: number;
  /** True when taken from the learner's history, false for the defaults. */
  readonly measured: boolean;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

/** The learner's pace from their most recent review-log entries (any order; newest are used). */
export function learnerPace(logs: readonly Pick<ReviewLogEntry, 'elapsedMs' | 'grade' | 'reviewedAt'>[]): Pace {
  const recent = [...logs].sort((a, b) => b.reviewedAt - a.reviewedAt).slice(0, PACE_WINDOW);
  const timed = recent.filter((l) => l.elapsedMs > 0);
  if (timed.length < MIN_PACE_SAMPLES) {
    return { secondsPerCard: DEFAULT_SECONDS_PER_CARD, againRate: DEFAULT_AGAIN_RATE, measured: false };
  }
  const again = recent.filter((l) => l.grade === 1).length / recent.length;
  return {
    secondsPerCard: Math.max(1, median(timed.map((l) => l.elapsedMs)) / 1000),
    againRate: Math.min(0.9, again),
    measured: true,
  };
}

/** Estimated minutes to clear `cards` due cards at `pace` (each "again" adds more showings). */
export function reviewMinutes(cards: number, pace: Pace): number {
  if (cards <= 0) return 0;
  return (cards * (1 + SHOWINGS_PER_AGAIN * pace.againRate) * pace.secondsPerCard) / 60;
}

/** Minutes already spent on `grades` grades today at `pace` (repeats are separate grades). */
export function gradedMinutes(grades: number, pace: Pace): number {
  return grades > 0 ? (grades * pace.secondsPerCard) / 60 : 0;
}

/**
 * The day's review workload (`minutes`: graded today plus still due) uses the study time but a
 * lesson's worth: a new lesson is better left for tomorrow.
 */
export function isBusyReviewDay(minutes: number, studyMinutes: number = DAILY_BUDGET_MINUTES): boolean {
  return minutes > busyThresholdMinutes(studyMinutes);
}
