// Streak, daily new-word limit and progress statistics (FR-002, FR-003, FR-022).

import { isLearned, wordStatuses } from './cards';
import { addDays, dayDiff, isDayKey } from './day';
import { CardState, type CharacterPractice, type DayActivity, type DayKey, type ReviewCard, type ReviewLogEntry } from './types';

// ── Streak ──────────────────────────────────────────────────────────────────────────────────

export interface Streak {
  /** Consecutive active days ending today, or ending yesterday if today is not active yet. */
  readonly current: number;
  /** Longest run of consecutive active days ever. */
  readonly best: number;
  readonly activeToday: boolean;
}

/**
 * Streak from day-activity rows. Days are learner-local calendar days, so a DST change or a
 * different time zone never splits or merges days. Rows dated after `today` (a clock that was
 * set forward, then corrected) still count toward `best` but are ignored for `current`, so a
 * clock moving backwards never wipes a streak.
 */
export function computeStreak(days: readonly DayActivity[], today: DayKey): Streak {
  const active = new Set(days.filter((d) => d.active && isDayKey(d.day)).map((d) => d.day));
  const activeToday = active.has(today);
  let current = 0;
  let cursor = activeToday ? today : addDays(today, -1);
  while (active.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  let best = 0;
  let run = 0;
  let previous: DayKey | null = null;
  for (const day of [...active].sort()) {
    run = previous !== null && dayDiff(previous, day) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  return { current, best: Math.max(best, current), activeToday };
}

// ── Daily new-word limit ────────────────────────────────────────────────────────────────────

export interface NewWordLimit {
  readonly newWordsToday: number;
  readonly limit: number;
  /** Words still allowed today before the limit (never negative). */
  readonly remaining: number;
  /** The limit is reached: starting another lesson needs the learner's confirmation. */
  readonly reached: boolean;
  /** Taking `lessonNewWords` more would go over the limit (informational). */
  readonly wouldExceed: boolean;
}

export function newWordLimit(newWordsToday: number, limit: number, lessonNewWords = 0): NewWordLimit {
  const today = Math.max(0, newWordsToday);
  return {
    newWordsToday: today,
    limit,
    remaining: Math.max(0, limit - today),
    reached: today >= limit,
    wouldExceed: today + lessonNewWords > limit,
  };
}

// ── Statistics ──────────────────────────────────────────────────────────────────────────────

export interface ReviewAccuracy {
  /** Reviews of cards that were in Review state, graded hard or better. */
  readonly passed: number;
  /** Reviews of cards that were in Review state. */
  readonly total: number;
  /** passed / total, or null when there is no such review yet. */
  readonly ratio: number | null;
}

/** Accuracy = share of reviews graded ≥ 2 among reviews of cards in Review state. */
export function reviewAccuracy(logs: readonly ReviewLogEntry[]): ReviewAccuracy {
  let total = 0;
  let passed = 0;
  for (const log of logs) {
    if (log.stateBefore !== CardState.Review) continue;
    total++;
    if (log.grade >= 2) passed++;
  }
  return { passed, total, ratio: total === 0 ? null : passed / total };
}

export interface ProgressStats {
  readonly wordsLearned: number;
  readonly wordsWellKnown: number;
  readonly totalWords: number;
  /** wordsLearned / totalWords in [0, 1]. */
  readonly hskCompletion: number;
  readonly charactersPractised: number;
  readonly accuracy: ReviewAccuracy;
  readonly streak: Streak;
  readonly reviewsTotal: number;
}

export interface ProgressInput {
  readonly cards: readonly ReviewCard[];
  readonly logs: readonly ReviewLogEntry[];
  readonly characterPractice: readonly CharacterPractice[];
  readonly days: readonly DayActivity[];
  /** Ids of the course's HSK 1 words; only these count toward completion. */
  readonly hskWordIds: readonly string[];
  readonly today: DayKey;
  /** Epoch ms, for the well-known rule. */
  readonly now: number;
}

export function progressStats(input: ProgressInput): ProgressStats {
  const statuses = wordStatuses(input.cards, input.now);
  let wordsLearned = 0;
  let wordsWellKnown = 0;
  for (const id of new Set(input.hskWordIds)) {
    const status = statuses.get(id);
    if (status && isLearned(status)) wordsLearned++;
    if (status === 'well-known') wordsWellKnown++;
  }
  const totalWords = new Set(input.hskWordIds).size;
  return {
    wordsLearned,
    wordsWellKnown,
    totalWords,
    hskCompletion: totalWords === 0 ? 0 : wordsLearned / totalWords,
    charactersPractised: input.characterPractice.filter((c) => c.timesPractised > 0).length,
    accuracy: reviewAccuracy(input.logs),
    streak: computeStreak(input.days, input.today),
    reviewsTotal: input.logs.length,
  };
}
