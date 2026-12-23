// Read models for screens. Each is a plain async function over the service context, used by
// the live-query hooks in hooks.ts (which re-run them whenever the tables they read change)
// and directly by tests.

import { isDue, isWellKnown, wordStatus, wordStatuses, type WordStatus } from '@/core/cards';
import { startOfDay, startOfNextDay, toDayKey } from '@/core/day';
import { gradedMinutes, isBusyReviewDay, learnerPace, PACE_WINDOW, reviewMinutes } from '@/core/pace';
import { primaryActionOf, todayState, type TodayState } from '@/core/today';
import { computeStreak, newWordLimit, progressStats, type NewWordLimit, type ProgressStats, type Streak } from '@/core/progress';
import { selectSessionCards } from '@/core/session';
import {
  CardState,
  directions,
  type CharacterPractice,
  type DayKey,
  type Direction,
  type LessonLike,
  type LessonProgress,
  type ReviewCard,
} from '@/core/types';
import type { ServiceContext } from './context';
import { getAllCards, getCardsOfWord, getDueCards } from './repos/cards';
import { getCharacterPractice, getAllCharacterPractice } from './repos/characterPractice';
import { getAllDays, getDay } from './repos/dayActivity';
import { getAllLessonProgress, getLessonProgress } from './repos/lessonProgress';
import { getAllReviewLogs } from './repos/reviewLogs';
import { readSettings } from './repos/settings';

export type LessonStatus = 'not-started' | 'started' | 'completed';

/** The instant a not-yet-due card becomes due (day-based cards: the start of their local day). */
export function becomesDueAt(card: ReviewCard, timeZone: string): number {
  const s = card.fsrs.state;
  if (s === CardState.Learning || s === CardState.Relearning) return card.due;
  return Math.min(card.due, startOfDay(card.due, timeZone));
}

export interface TodaySummary {
  readonly today: DayKey;
  /** Every card due now — the honest backlog, however large. */
  readonly dueCount: number;
  /** Cards the next review session will hold (≤ session size; siblings well apart or deferred). */
  readonly nextSessionSize: number;
  /** More is due than one session holds (dueCount > settings.sessionSize). */
  readonly backlog: boolean;
  /** Cards due at any time today (due now, plus learning steps that fall due later today). */
  readonly dueTodayCount: number;
  /** Estimated minutes for the reviews still due today, at the learner's own pace (core/pace.ts). */
  readonly reviewMinutes: number;
  /** Grades given today (repeats included). */
  readonly gradedToday: number;
  /** The day's review workload in minutes: graded today plus still due today. */
  readonly dayReviewMinutes: number;
  /** The learner's daily study time (Settings). */
  readonly dailyStudyMinutes: number;
  /**
   * The day's review workload leaves no room for a lesson in the study time: the lesson is
   * optional while reviews are due, and once they are cleared the day is done.
   */
  readonly busyReviewDay: boolean;
  /** When nothing is due: the instant the next card becomes due; null if no cards at all. */
  readonly nextDueAt: number | null;
  readonly reviewsDoneToday: number;
  readonly streak: Streak;
  readonly newWords: NewWordLimit;
  /** First vocabulary (HSK 1) lesson not completed, in order. */
  readonly nextLesson: LessonLike | null;
  /** First foundation lesson not completed, in order. */
  readonly nextFoundation: LessonLike | null;
  /** The recommended next step: the first lesson (foundation first) not completed. */
  readonly recommended: LessonLike | null;
  /** Today's state (core/today.ts) and the single primary action it offers. */
  readonly state: TodayState;
  readonly primaryAction: 'review' | 'learn' | 'none';
  /** At least one vocabulary lesson is completed (foundation units are then a revisit). */
  readonly vocabularyStarted: boolean;
  /** Every vocabulary lesson is completed (celebrate; reviews continue). */
  readonly allLessonsComplete: boolean;
  /** No learner state at all yet (fresh install, or storage was cleared). */
  readonly isFirstRun: boolean;
}

export async function queryTodaySummary(ctx: ServiceContext): Promise<TodaySummary> {
  const { db, clock, content } = ctx;
  const now = clock.now();
  const tz = clock.timeZone();
  const today = toDayKey(now, tz);
  const [settings, cards, progress, days, todayRow, logCount, drillCount, recentLogs, gradedToday] = await Promise.all([
    readSettings(db),
    getAllCards(db),
    getAllLessonProgress(db),
    getAllDays(db),
    getDay(db, today),
    db.reviewLogs.count(),
    db.drillResults.count(),
    db.reviewLogs.orderBy('reviewedAt').reverse().limit(PACE_WINDOW).toArray(),
    db.reviewLogs.where('reviewedAt').aboveOrEqual(startOfDay(now, tz)).count(),
  ]);
  const due = cards.filter((c) => isDue(c, now, tz));
  const endOfToday = startOfNextDay(now, tz) - 1;
  const dueTodayCount = cards.filter((c) => isDue(c, endOfToday, tz)).length;
  const pace = learnerPace(recentLogs);
  const minutes = reviewMinutes(dueTodayCount, pace);
  const dayMinutes = gradedMinutes(gradedToday, pace) + minutes;
  let nextDueAt: number | null = null;
  if (due.length === 0) {
    for (const c of cards) {
      const at = becomesDueAt(c, tz);
      if (nextDueAt === null || at < nextDueAt) nextDueAt = at;
    }
  }
  const completed = new Set(progress.filter((p) => p.status === 'completed').map((p) => p.lessonId));
  const pending = content.lessons.filter((l) => !completed.has(l.id));
  const nextLesson = pending.find((l) => l.stage === 'hsk1') ?? null;
  const nextFoundation = pending.find((l) => l.stage === 'foundation') ?? null;
  const recommended = pending[0] ?? null;
  const hskLessons = content.lessons.filter((l) => l.stage === 'hsk1');
  const cardIds = new Set(cards.map((c) => c.id));
  const lessonNewWords = nextLesson ? nextLesson.wordIds.filter((w) => !cardIds.has(`${w}:recognition`)).length : 0;
  const allLessonsComplete = hskLessons.length > 0 && hskLessons.every((l) => completed.has(l.id));
  const isFirstRun = cards.length === 0 && progress.length === 0 && logCount === 0 && drillCount === 0;
  const newWords = newWordLimit(todayRow?.newWords ?? 0, settings.dailyNewWords, lessonNewWords);
  const busyReviewDay = nextLesson !== null && isBusyReviewDay(dayMinutes, settings.dailyStudyMinutes);
  const state = todayState({
    firstRun: isFirstRun,
    hasNextLesson: nextLesson !== null,
    dueCount: due.length,
    allLessonsComplete,
    limitReached: newWords.reached,
    busyDay: busyReviewDay,
  });
  return {
    today,
    dueCount: due.length,
    nextSessionSize: selectSessionCards(due, { now, timeZone: tz, size: settings.sessionSize }).length,
    backlog: due.length > settings.sessionSize,
    dueTodayCount,
    reviewMinutes: minutes,
    gradedToday,
    dayReviewMinutes: dayMinutes,
    dailyStudyMinutes: settings.dailyStudyMinutes,
    busyReviewDay,
    nextDueAt,
    reviewsDoneToday: todayRow?.reviews ?? 0,
    streak: computeStreak(days, today),
    newWords,
    nextLesson,
    nextFoundation,
    recommended,
    state,
    primaryAction: primaryActionOf(state),
    vocabularyStarted: hskLessons.some((l) => completed.has(l.id)),
    allLessonsComplete,
    isFirstRun,
  };
}

export async function queryDueCount(ctx: ServiceContext): Promise<number> {
  const due = await getDueCards(ctx.db, ctx.clock.now(), ctx.clock.timeZone());
  return due.length;
}

/** The daily new-word limit state, given how many new words a lesson would add. */
export async function queryNewWordLimit(ctx: ServiceContext, lessonId?: string): Promise<NewWordLimit> {
  const { db, clock, content } = ctx;
  const today = toDayKey(clock.now(), clock.timeZone());
  const [settings, row] = await Promise.all([readSettings(db), getDay(db, today)]);
  let lessonNewWords = 0;
  const lesson = lessonId ? content.lesson(lessonId) : undefined;
  if (lesson && lesson.wordIds.length > 0) {
    const existing = await db.cards.bulkGet(lesson.wordIds.map((w) => `${w}:recognition`));
    lessonNewWords = existing.filter((c) => c === undefined).length;
  }
  return newWordLimit(row?.newWords ?? 0, settings.dailyNewWords, lessonNewWords);
}

// ── Lessons ─────────────────────────────────────────────────────────────────────────────────

export async function queryLessonStatuses(ctx: ServiceContext): Promise<ReadonlyMap<string, LessonStatus>> {
  const progress = await getAllLessonProgress(ctx.db);
  const byId = new Map(progress.map((p) => [p.lessonId, p.status] as const));
  const out = new Map<string, LessonStatus>();
  for (const l of ctx.content.lessons) out.set(l.id, byId.get(l.id) ?? 'not-started');
  return out;
}

export async function queryLessonProgress(ctx: ServiceContext, lessonId: string): Promise<LessonProgress | null> {
  return (await getLessonProgress(ctx.db, lessonId)) ?? null;
}

// ── Words ───────────────────────────────────────────────────────────────────────────────────

export interface DirectionStatus {
  readonly direction: Direction;
  /** Null when this direction has no card yet. */
  readonly card: {
    readonly state: CardState;
    readonly due: number;
    readonly isDue: boolean;
    readonly intervalDays: number;
    readonly reps: number;
    readonly lapses: number;
    readonly lastReviewAt: number | null;
    /** This direction's card meets the well-known rule (core/cards.ts › isWellKnown). */
    readonly wellKnown: boolean;
  } | null;
}

export interface WordStatusDetail {
  readonly wordId: string;
  readonly status: WordStatus;
  readonly learned: boolean;
  /** One entry per direction, in recognition / listening / production order. */
  readonly directions: readonly DirectionStatus[];
}

export async function queryWordStatus(ctx: ServiceContext, wordId: string): Promise<WordStatusDetail> {
  const cards = await getCardsOfWord(ctx.db, wordId);
  const now = ctx.clock.now();
  const tz = ctx.clock.timeZone();
  const status = wordStatus(cards, now);
  return {
    wordId,
    status,
    learned: status !== 'not-started',
    directions: directions.map((direction) => {
      const card = cards.find((c) => c.direction === direction);
      return {
        direction,
        card: card
          ? {
              state: card.fsrs.state,
              due: card.due,
              isDue: isDue(card, now, tz),
              intervalDays: card.fsrs.scheduledDays,
              reps: card.fsrs.reps,
              lapses: card.fsrs.lapses,
              lastReviewAt: card.fsrs.lastReviewAt,
              wellKnown: isWellKnown(card, now),
            }
          : null,
      };
    }),
  };
}

/** Status of every course word (words without cards are `not-started`). */
export async function queryWordStatuses(ctx: ServiceContext): Promise<ReadonlyMap<string, WordStatus>> {
  const statuses = wordStatuses(await getAllCards(ctx.db), ctx.clock.now());
  const out = new Map<string, WordStatus>();
  for (const w of ctx.content.words) out.set(w.id, statuses.get(w.id) ?? 'not-started');
  return out;
}

// ── Progress ────────────────────────────────────────────────────────────────────────────────

export async function queryProgressStats(ctx: ServiceContext): Promise<ProgressStats> {
  const { db, clock, content } = ctx;
  const [cards, logs, characterPractice, days] = await Promise.all([
    getAllCards(db),
    getAllReviewLogs(db),
    getAllCharacterPractice(db),
    getAllDays(db),
  ]);
  return progressStats({
    cards,
    logs,
    characterPractice,
    days,
    hskWordIds: content.words.map((w) => w.id),
    today: toDayKey(clock.now(), clock.timeZone()),
    now: clock.now(),
  });
}

export async function queryCharacterPractice(ctx: ServiceContext, char: string): Promise<CharacterPractice | null> {
  return (await getCharacterPractice(ctx.db, char)) ?? null;
}

export async function queryAllCharacterPractice(ctx: ServiceContext): Promise<ReadonlyMap<string, CharacterPractice>> {
  const all = await getAllCharacterPractice(ctx.db);
  return new Map(all.map((c) => [c.char, c]));
}

/** Whether any learner state exists (import must then ask the learner to confirm replacing it). */
export async function queryHasLearnerState(ctx: ServiceContext): Promise<boolean> {
  const { db } = ctx;
  const counts = await Promise.all([
    db.cards.count(),
    db.reviewLogs.count(),
    db.lessonProgress.count(),
    db.characterPractice.count(),
    db.drillResults.count(),
    db.dayActivity.count(),
  ]);
  return counts.some((n) => n > 0);
}
