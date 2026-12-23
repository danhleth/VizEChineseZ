// Where a foundation unit sits in the course: its lesson, and what comes after it.

import { to } from '@/app/paths';
import { getLessons, type Lesson } from '@/content';

/** The foundation lesson that presents `unitId`. */
export function lessonOfUnit(unitId: string): Lesson | undefined {
  return getLessons().find((l) => l.stage === 'foundation' && l.unitId === unitId);
}

/** The course step after `unitId` (the next unit, or the first HSK 1 lesson), or null. */
export function nextAfterUnit(unitId: string): Lesson | null {
  const lessons = getLessons();
  const i = lessons.findIndex((l) => l.stage === 'foundation' && l.unitId === unitId);
  return i < 0 ? null : (lessons[i + 1] ?? null);
}

/** Link to a course step: a foundation unit or a vocabulary lesson. */
export function lessonHref(lesson: Lesson): string {
  return lesson.stage === 'foundation' && lesson.unitId ? to.foundationUnit(lesson.unitId) : to.lesson(lesson.id);
}
