// Application services: every learner-state write goes through here.
//
// Each service resolves only after its IndexedDB transaction has committed, so the UI may
// advance as soon as the promise resolves (ui-routes.md › Persistence). Multi-table writes
// happen in one transaction: either all of it is stored or none of it.
//
// All services throw StorageUnavailableError when on-device storage cannot be used, and
// UnknownContentError when given an id that is not in the course.

import { cardIdOf, recognitionCardsFor, siblingToCreate } from '@/core/cards';
import { toDayKey } from '@/core/day';
import { newWordLimit, type NewWordLimit } from '@/core/progress';
import type { GradeOutcome } from '@/core/scheduler';
import { startSession, type SessionState } from '@/core/session';
import type { DayActivity, Grade, LessonProgress, QuizScore, ReviewCard, ReviewLogEntry, Settings } from '@/core/types';
import { setUiLanguage } from '@/i18n';
import { getServiceContext, type ServiceContext } from './context';
import { queryTodaySummary, type TodaySummary } from './queries';
import { addCards, getCard, getDueCards, putCard } from './repos/cards';
import { recordPractice } from './repos/characterPractice';
import { bumpDay } from './repos/dayActivity';
import { addDrillResult } from './repos/drillResults';
import { markLessonCompleted, markLessonStarted } from './repos/lessonProgress';
import { appendReviewLog } from './repos/reviewLogs';
import { readSettings, writeSettings } from './repos/settings';
import { assertStorageAvailable, setCachedSettings } from './storage';

export class UnknownContentError extends Error {
  override readonly name = 'UnknownContentError';
  constructor(
    readonly kind: 'lesson' | 'card' | 'unit',
    readonly id: string,
  ) {
    super(`Unknown ${kind}: ${id}`);
  }
}

function ctxOrDefault(ctx?: ServiceContext): ServiceContext {
  assertStorageAvailable();
  return ctx ?? getServiceContext();
}

// ── Lessons ─────────────────────────────────────────────────────────────────────────────────

/** Record that a lesson was opened (keeps `completed` if it already is). */
export async function startLesson(lessonId: string, ctx?: ServiceContext): Promise<LessonProgress> {
  const { db, clock, content } = ctxOrDefault(ctx);
  if (!content.lesson(lessonId)) throw new UnknownContentError('lesson', lessonId);
  return db.transaction('rw', db.lessonProgress, () => markLessonStarted(db, lessonId, clock.now()));
}

export interface CompleteLessonResult {
  readonly progress: LessonProgress;
  /** Recognition cards created now (0 when re-taking a lesson). */
  readonly newCards: readonly ReviewCard[];
  readonly firstCompletion: boolean;
  readonly day: DayActivity;
  readonly newWords: NewWordLimit;
}

/**
 * Complete a lesson: mark it completed (keeping the best quiz score), create the recognition
 * card of each word that has none, and count the new words and the completion for today.
 * Foundation lessons (no words) are completed the same way.
 */
export async function completeLesson(
  lessonId: string,
  quizScore: QuizScore | null,
  ctx?: ServiceContext,
): Promise<CompleteLessonResult> {
  const c = ctxOrDefault(ctx);
  const { db, clock, content } = c;
  const lesson = content.lesson(lessonId);
  if (!lesson) throw new UnknownContentError('lesson', lessonId);
  const scheduler = await c.scheduler();
  const now = clock.now();
  const tz = clock.timeZone();
  const today = toDayKey(now, tz);
  return db.transaction('rw', [db.cards, db.lessonProgress, db.dayActivity, db.settings], async () => {
    const existing = await db.cards.bulkGet(lesson.wordIds.map((w) => cardIdOf(w, 'recognition')));
    const existingIds = new Set(existing.filter((x): x is ReviewCard => x !== undefined).map((x) => x.id));
    const newCards = recognitionCardsFor(scheduler, lesson.wordIds, existingIds, now, tz);
    await addCards(db, newCards);
    const { record, firstCompletion } = await markLessonCompleted(db, lessonId, quizScore, now);
    const day = await bumpDay(db, today, { newWords: newCards.length, lessonsCompleted: 1, active: true });
    const settings = await readSettings(db);
    return { progress: record, newCards, firstCompletion, day, newWords: newWordLimit(day.newWords, settings.dailyNewWords) };
  });
}

// ── Reviews ─────────────────────────────────────────────────────────────────────────────────

/** Build a review session from the cards due now (session-sized, one card per word). */
export async function startReviewSession(ctx?: ServiceContext): Promise<SessionState> {
  const { db, clock } = ctxOrDefault(ctx);
  const now = clock.now();
  const tz = clock.timeZone();
  const [cards, settings] = await Promise.all([getDueCards(db, now, tz), readSettings(db)]);
  return startSession(cards, { now, timeZone: tz, size: settings.sessionSize });
}

/** The four grade outcomes (with interval labels) for a card, as of now. */
export async function previewGrades(cardId: string, ctx?: ServiceContext): Promise<readonly GradeOutcome[]> {
  const c = ctxOrDefault(ctx);
  const card = await getCard(c.db, cardId);
  if (!card) throw new UnknownContentError('card', cardId);
  const scheduler = await c.scheduler();
  return scheduler.preview(card.fsrs, c.clock.now(), c.clock.timeZone());
}

export interface GradeCardResult {
  readonly card: ReviewCard;
  readonly log: ReviewLogEntry;
  /** The sibling direction created because this card reached Review, if any. */
  readonly unlocked: ReviewCard | null;
}

/**
 * Grade a card: one transaction writes the updated card, a review-log entry, today's review
 * count and active flag (one graded review counts the day for the streak) and, if the card
 * has just reached Review, the next direction's card.
 */
export async function gradeCard(
  cardId: string,
  grade: Grade,
  options: { elapsedMs?: number } = {},
  ctx?: ServiceContext,
): Promise<GradeCardResult> {
  const result = await gradeCardIfUnchanged(cardId, grade, options, ctx);
  if (result.alreadyReviewed) throw new Error('unreachable: no expected review time given');
  return result;
}

export interface AlreadyReviewed {
  readonly alreadyReviewed: true;
  /** The card as stored (graded elsewhere, e.g. in another tab). */
  readonly card: ReviewCard;
}

/**
 * Grade a card that a review session showed. With `seenLastReviewAt` (the card's
 * `fsrs.lastReviewAt` when the session loaded it), the card is re-read inside the grading
 * transaction and nothing is written if it has been reviewed since — e.g. the same card graded
 * in another tab — so one appearance is never graded twice.
 */
export async function gradeCardIfUnchanged(
  cardId: string,
  grade: Grade,
  options: { elapsedMs?: number; seenLastReviewAt?: number | null } = {},
  ctx?: ServiceContext,
): Promise<(GradeCardResult & { readonly alreadyReviewed: false }) | AlreadyReviewed> {
  const c = ctxOrDefault(ctx);
  const { db, clock } = c;
  const scheduler = await c.scheduler();
  const now = clock.now();
  const tz = clock.timeZone();
  return db.transaction('rw', [db.cards, db.reviewLogs, db.dayActivity], async () => {
    const card = await getCard(db, cardId);
    if (!card) throw new UnknownContentError('card', cardId);
    if (options.seenLastReviewAt !== undefined && (card.fsrs.lastReviewAt ?? 0) > (options.seenLastReviewAt ?? 0)) {
      return { alreadyReviewed: true as const, card };
    }
    const outcome = scheduler.review(card.fsrs, grade, now);
    const updated: ReviewCard = { ...card, fsrs: outcome.memory, due: outcome.memory.dueAt };
    await putCard(db, updated);
    const entry: Omit<ReviewLogEntry, 'id'> = {
      cardId: card.id,
      wordId: card.wordId,
      direction: card.direction,
      reviewedAt: outcome.reviewedAt,
      grade,
      stateBefore: outcome.stateBefore,
      dueBefore: outcome.dueBefore,
      dueAfter: outcome.dueAfter,
      elapsedMs: Math.max(0, Math.round(options.elapsedMs ?? 0)),
    };
    const id = await appendReviewLog(db, entry);
    const siblingIds = new Set(
      (await db.cards.where('wordId').equals(card.wordId).primaryKeys()).map(String),
    );
    const unlocked = siblingToCreate(scheduler, updated, siblingIds, now, tz);
    if (unlocked) await addCards(db, [unlocked]);
    // Grading any review makes the day count for the streak (an abandoned session keeps it).
    await bumpDay(db, toDayKey(now, tz), { reviews: 1, active: true });
    return { alreadyReviewed: false as const, card: updated, log: { ...entry, id }, unlocked };
  });
}

/**
 * Mark today active at the end of a review session. Kept for callers; grading already marks
 * the day active, so this only matters for a session ended without any grade.
 */
export async function finishReviewSession(ctx?: ServiceContext): Promise<DayActivity> {
  const { db, clock } = ctxOrDefault(ctx);
  const day = toDayKey(clock.now(), clock.timeZone());
  return db.transaction('rw', db.dayActivity, () => bumpDay(db, day, { active: true }));
}

// ── Foundation ──────────────────────────────────────────────────────────────────────────────

function foundationLessonId(ctx: ServiceContext, unitId: string): string | null {
  return ctx.content.lessons.find((l) => l.unitId === unitId)?.id ?? null;
}

/** Mark a (non-drill) foundation unit completed: its foundation lesson becomes completed. */
export async function completeFoundationUnit(unitId: string, ctx?: ServiceContext): Promise<LessonProgress> {
  const c = ctxOrDefault(ctx);
  const lessonId = foundationLessonId(c, unitId);
  if (!lessonId) throw new UnknownContentError('unit', unitId);
  const result = await completeLesson(lessonId, null, c);
  return result.progress;
}

/**
 * Store a finished drill's score, complete its foundation unit, and count the day active —
 * all in one transaction.
 */
export async function recordDrill(
  unitId: string,
  kind: string,
  score: QuizScore,
  ctx?: ServiceContext,
): Promise<{ resultId: number; progress: LessonProgress | null }> {
  const c = ctxOrDefault(ctx);
  const { db, clock, content } = c;
  if (!content.units.some((u) => u.id === unitId) && !foundationLessonId(c, unitId)) {
    throw new UnknownContentError('unit', unitId);
  }
  const now = clock.now();
  const lessonId = foundationLessonId(c, unitId);
  const correct = Math.max(0, Math.floor(score.correct));
  const total = Math.max(correct, Math.floor(score.total));
  return db.transaction('rw', [db.drillResults, db.lessonProgress, db.dayActivity], async () => {
    const resultId = await addDrillResult(db, { unitId, kind, takenAt: now, correct, total });
    let progress: LessonProgress | null = null;
    let completedNow = false;
    if (lessonId) {
      const r = await markLessonCompleted(db, lessonId, { correct, total }, now);
      progress = r.record;
      completedNow = true;
    }
    await bumpDay(db, toDayKey(now, clock.timeZone()), { lessonsCompleted: completedNow ? 1 : 0, active: true });
    return { resultId, progress };
  });
}

// ── Characters ──────────────────────────────────────────────────────────────────────────────

export async function recordCharacterPractice(char: string, mistakes: number, ctx?: ServiceContext) {
  const { db, clock } = ctxOrDefault(ctx);
  return db.transaction('rw', db.characterPractice, () => recordPractice(db, char, mistakes, clock.now()));
}

// ── Settings and summaries ──────────────────────────────────────────────────────────────────

/**
 * Change settings (validated against the data-model ranges; throws InvalidSettingsError).
 * A changed interface language is applied immediately.
 */
export async function updateSettings(patch: Partial<Settings>, ctx?: ServiceContext): Promise<Settings> {
  const { db } = ctxOrDefault(ctx);
  const before = await readSettings(db);
  const next = await writeSettings(db, patch);
  setCachedSettings(next);
  if (next.uiLanguage !== before.uiLanguage) await setUiLanguage(next.uiLanguage);
  return next;
}

export async function getSettings(ctx?: ServiceContext): Promise<Settings> {
  return readSettings(ctxOrDefault(ctx).db);
}

export async function getTodaySummary(ctx?: ServiceContext): Promise<TodaySummary> {
  return queryTodaySummary(ctxOrDefault(ctx));
}
