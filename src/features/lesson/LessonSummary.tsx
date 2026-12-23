// Lesson summary (design.md §6 Lesson flow step 4): the seal stamps the lesson's first
// character — the app's one orchestrated motion — then the score, the words, and when they come
// back. Primary: Back to Today. Secondary: Next lesson.

import { useTranslation } from 'react-i18next';
import { to } from '@/app/paths';
import type { Lesson, Word } from '@/content';
import type { QuizScore } from '@/core/types';
import type { CompleteLessonResult } from '@/db';
import { useSettings } from '@/db/hooks';
import { ButtonLink, RowList, Seal, SectionLabel, SessionFrame, WordRow } from '@/ui';
import { lessonNumber, nextHskLesson, useLessonTitle } from './labels';
import styles from './Lesson.module.css';

interface LessonSummaryProps {
  lesson: Lesson;
  words: readonly Word[];
  score: QuizScore;
  /** null when the completion could not be saved (storage unavailable). */
  result: CompleteLessonResult | null;
  onExit: () => void;
}

export function LessonSummary({ lesson, words, score, result, onExit }: LessonSummaryProps) {
  const { t } = useTranslation('lesson');
  const settings = useSettings();
  const title = useLessonTitle();
  const n = lessonNumber(lesson.id);
  const next = nextHskLesson(lesson.id);
  const heading = n == null ? t('summary.titleUnnumbered') : t('summary.title', { n });
  const firstChar = words[0]?.hanzi.charAt(0) ?? '学';

  return (
    <SessionFrame
      onExit={onExit}
      exitLabel={t('exit')}
      progress={<span>{title(lesson)}</span>}
      footer={
        <div className={styles.actions}>
          <ButtonLink to={to.today()} variant="primary" block>
            {t('summary.backToToday')}
          </ButtonLink>
          {next && (
            <ButtonLink to={to.lesson(next.id)} variant="secondary" block>
              {t('summary.nextLesson')}
            </ButtonLink>
          )}
        </div>
      }
    >
      <div className={styles.summary}>
        <Seal size="xl" stamp>
          {firstChar}
        </Seal>
        <h1 className={styles.title}>{heading}</h1>
        <p className={styles.meta}>{t('summary.score', { correct: score.correct, total: score.total })}</p>
        <p className={styles.comeBack} role="status">
          {result === null ? t('summary.notSaved') : result.newCards.length > 0 ? t('summary.comeBack') : t('summary.already')}
        </p>
      </div>
      <SectionLabel as="h2">{t('summary.learned')}</SectionLabel>
      <RowList>
        {words.map((w) => (
          <WordRow key={w.id} word={w} glossLanguages={settings.glossLanguages} to={to.word(w.id)} chevron testId="lesson-word" />
        ))}
      </RowList>
    </SessionFrame>
  );
}
