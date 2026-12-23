// Lesson progress: started / completed, best quiz score. Completion is never revoked.

import type { LessonProgress, QuizScore } from '@/core/types';
import type { EChineseDB } from '../schema';

export function getLessonProgress(db: EChineseDB, lessonId: string): Promise<LessonProgress | undefined> {
  return db.lessonProgress.get(lessonId);
}

export function getAllLessonProgress(db: EChineseDB): Promise<LessonProgress[]> {
  return db.lessonProgress.toArray();
}

/** Better of two scores: higher ratio wins; equal ratio → more items wins. */
export function bestScore(a: QuizScore | null, b: QuizScore | null): QuizScore | null {
  if (!a) return b;
  if (!b) return a;
  const ra = a.total === 0 ? 0 : a.correct / a.total;
  const rb = b.total === 0 ? 0 : b.correct / b.total;
  if (rb > ra || (rb === ra && b.total > a.total)) return b;
  return a;
}

/** Mark a lesson started (no-op if it already has progress). */
export async function markLessonStarted(db: EChineseDB, lessonId: string, now: number): Promise<LessonProgress> {
  const existing = await db.lessonProgress.get(lessonId);
  if (existing) return existing;
  const record: LessonProgress = { lessonId, status: 'started', startedAt: now, completedAt: null, quizScore: null };
  await db.lessonProgress.put(record);
  return record;
}

/** Mark a lesson completed, keeping the first completion time and the best score. */
export async function markLessonCompleted(
  db: EChineseDB,
  lessonId: string,
  score: QuizScore | null,
  now: number,
): Promise<{ record: LessonProgress; firstCompletion: boolean }> {
  const existing = await db.lessonProgress.get(lessonId);
  const record: LessonProgress = {
    lessonId,
    status: 'completed',
    startedAt: existing?.startedAt ?? now,
    completedAt: existing?.completedAt ?? now,
    quizScore: bestScore(existing?.quizScore ?? null, score),
  };
  await db.lessonProgress.put(record);
  return { record, firstCompletion: existing?.status !== 'completed' };
}
