// Lesson naming shared by Today, the Learn path and the lesson flow:
// HSK 1 lessons are numbered in course order ("Lesson 4: Family" / "Bài 4: Gia đình");
// foundation units keep their own title.

import { useTranslation } from 'react-i18next';
import { getLesson, getLessons, getWord, type Lesson, type Word } from '@/content';
import { inLanguage, useContentLanguage } from '@/features/today/format';

const hskLessons = getLessons().filter((l) => l.stage === 'hsk1');
const numberOf = new Map(hskLessons.map((l, i) => [l.id, i + 1]));

/** 1-based number of an HSK 1 lesson in course order; null for foundation lessons. */
export function lessonNumber(lessonId: string): number | null {
  return numberOf.get(lessonId) ?? null;
}

/** The HSK 1 lesson after `lessonId`, in course order. */
export function nextHskLesson(lessonId: string): Lesson | null {
  const n = numberOf.get(lessonId);
  return n == null ? null : (hskLessons[n] ?? null);
}

/** The lesson's words, in teaching order. */
export function wordsOf(lesson: { wordIds: readonly string[] }): Word[] {
  return lesson.wordIds.map((id) => getWord(id)).filter((w): w is Word => w !== undefined);
}

/** Full content lesson for an id (summaries hand back the core's slimmer shape). */
export function fullLesson(lesson: { id: string } | null | undefined): Lesson | null {
  return lesson ? (getLesson(lesson.id) ?? null) : null;
}

/** "Lesson 4: Family" for HSK 1 lessons, the unit title for foundation lessons. */
export function useLessonTitle(): (lesson: Lesson) => string {
  const { t } = useTranslation('lesson');
  const lang = useContentLanguage();
  return (lesson) => {
    const title = inLanguage(lesson.title, lang);
    const n = lessonNumber(lesson.id);
    return n == null ? title : t('lessonTitle', { n, title });
  };
}
