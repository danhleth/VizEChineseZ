// Progress (route /progress, US4; design.md §6 "/progress", FR-022).
//
// Every figure comes from the core's progress statistics (src/core/progress.ts via
// useProgressStats) and word statuses (src/core/cards.ts via useWordStatuses); nothing is
// recomputed here beyond rounding for display.
// - The HSK sheet: "31% of HSK 1", "46 of 150 words learned, 20 of them well known", then one
//   cell per course word in lesson order, filling with ink (□ not started, ◩ learning,
//   ■ well known), and its legend.
// - Stat tiles: current streak (as the seal), best streak, review accuracy ("—" until a card in
//   Review state has been reviewed), characters practised.
// - First run: the empty sheet says how to start filling it, with a link to Lesson 1.

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { to } from '@/app/paths';
import { progressStats, type ProgressStats } from '@/core/progress';
import { useProgressStats, useStorageStatus, useWordStatuses } from '@/db/hooks';
import { StorageNotice } from '@/features/today/StorageNotice';
import { useLessonTitle } from '@/features/lesson/labels';
import { courseWords, hskLessons, uiStatus } from '@/features/words/course';
import { ButtonLink, Page, PageHeader, ProgressLegend, ProgressSheet, Seal, StatGrid, StatTile, type SealVariant } from '@/ui';
import styles from './Progress.module.css';

/** While fewer words than this are well known, Progress says how a word gets there (m-20). */
const WELL_KNOWN_HINT_BELOW = 10;

/** Nothing stored (storage unavailable): an empty sheet, like a first run. */
const emptyStats = progressStats({
  cards: [],
  logs: [],
  characterPractice: [],
  days: [],
  hskWordIds: courseWords.map((w) => w.id),
  today: '1970-01-01',
  now: 0,
});

/** Whole percent for display; never "0%" once something is learned. */
function percentText(ratio: number): string {
  const pct = Math.round(ratio * 100);
  return ratio > 0 && pct === 0 ? '<1' : String(pct);
}

export function ProgressScreen() {
  const { t } = useTranslation('progress');
  const stats = useProgressStats();
  const unavailable = useStorageStatus().state === 'unavailable';

  useEffect(() => {
    document.title = `${t('title')} · EChineseZ`;
  }, [t]);

  return (
    <Page>
      <PageHeader title={t('title')} />
      {unavailable && <StorageNotice />}
      {stats ? <ProgressBody stats={stats} /> : unavailable ? <ProgressBody stats={emptyStats} /> : null}
    </Page>
  );
}

function ProgressBody({ stats }: { stats: ProgressStats }) {
  const { t } = useTranslation('progress');
  const statuses = useWordStatuses();
  const lessonTitle = useLessonTitle();
  const firstLesson = hskLessons[0];
  const sheet = courseWords.map((w) => uiStatus(statuses.get(w.id) ?? 'not-started'));
  const firstRun = stats.wordsLearned === 0;

  const { current, best, activeToday } = stats.streak;
  const sealVariant: SealVariant = activeToday ? 'filled' : current > 0 ? 'pending' : 'empty';

  const accuracy = stats.accuracy;
  const accuracyLabel =
    accuracy.ratio !== null
      ? t('accuracy', { count: accuracy.total })
      : stats.reviewsTotal === 0
        ? t('accuracyNone')
        : t('accuracyPending');

  return (
    <>
      <section aria-labelledby="progress-hsk" className={styles.sheetCard}>
        <h2 id="progress-hsk" className={styles.pct}>
          <span className={styles.pctNumber}>{percentText(stats.hskCompletion)}%</span> <span className={styles.pctOf}>{t('ofHsk')}</span>
        </h2>
        <p className={styles.sub}>{t('learned', { learned: stats.wordsLearned, total: stats.totalWords, known: stats.wordsWellKnown })}</p>
        {stats.wordsLearned > 0 && stats.wordsWellKnown < WELL_KNOWN_HINT_BELOW && (
          <p className={styles.sub} data-testid="progress-well-known-hint">
            {t('wellKnownHint')}
          </p>
        )}
        <div className={styles.sheet}>
          <ProgressSheet statuses={sheet} />
        </div>
        <ProgressLegend />
        {firstRun && (
          <div className={styles.firstRun}>
            <p>{t('firstRun')}</p>
            {firstLesson && (
              <ButtonLink to={to.lesson(firstLesson.id)} variant="secondary">
                {t('startLesson', { lesson: lessonTitle(firstLesson) })}
              </ButtonLink>
            )}
          </div>
        )}
      </section>
      <div className={styles.stats}>
        <StatGrid>
          <div className={styles.statCell} data-testid="progress-stat">
            <StatTile
              value={
                <Seal size="lg" variant={sealVariant} label={String(current)}>
                  {current}
                </Seal>
              }
              label={t('currentStreak')}
            />
          </div>
          <div className={styles.statCell} data-testid="progress-stat">
            <StatTile value={best} label={t('bestStreak')} />
          </div>
          <div className={styles.statCell} data-testid="progress-stat">
            {accuracy.ratio !== null ? (
              <StatTile value={percentText(accuracy.ratio)} unit="%" label={accuracyLabel} />
            ) : (
              <StatTile value="—" label={accuracyLabel} />
            )}
          </div>
          <div className={styles.statCell} data-testid="progress-stat">
            <StatTile value={stats.charactersPractised} label={t('characters')} />
          </div>
        </StatGrid>
      </div>
    </>
  );
}
