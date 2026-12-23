// Learn: the path overview (route /learn, US1/US2; design.md §6 "/learn Path overview").
// Two stages — the foundation units, then the HSK 1 lessons — in course order, each with its
// status. Nothing is ever locked. The recommended next row carries the ink rule and "Next"
// (on a first run, the first foundation unit says "Start here").

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { to } from '@/app/paths';
import { getLessons, type Lesson } from '@/content';
import type { LessonStatus } from '@/db';
import { useLessonStatuses, useTodaySummary } from '@/db/hooks';
import { Hanzi, ListRow, Page, PageHeader, RowList, RowMeta, Seal, SectionTitle, StatusSquare } from '@/ui';
import { useLessonTitle, wordsOf } from './labels';
import styles from './Path.module.css';

/** Seal glyph for a completed foundation unit, by theme. */
const foundationGlyph: Record<string, string> = { tones: '调', initials: '声', finals: '韵', drill: '听' };

export function PathScreen() {
  const { t } = useTranslation('lesson');
  const statuses = useLessonStatuses();
  const summary = useTodaySummary();
  const lessons = getLessons();
  const foundation = lessons.filter((l) => l.stage === 'foundation');
  const hsk = lessons.filter((l) => l.stage === 'hsk1');

  // First run: the first foundation unit is where to start. Otherwise the next HSK 1 lesson
  // (the one Today offers) is "Next".
  const startHereId = summary?.isFirstRun ? (summary.nextFoundation?.id ?? null) : null;
  const nextId = summary && !summary.isFirstRun ? (summary.nextLesson?.id ?? null) : null;

  useEffect(() => {
    document.title = `${t('path.title')} · EChineseZ`;
  }, [t]);

  const row = (lesson: Lesson) => (
    <PathRow
      key={lesson.id}
      lesson={lesson}
      status={statuses.get(lesson.id) ?? 'not-started'}
      marker={lesson.id === startHereId ? 'start' : lesson.id === nextId ? 'next' : null}
    />
  );

  return (
    <Page width="narrow">
      <PageHeader title={t('path.title')} />
      <section aria-labelledby="path-foundation" className={styles.stage}>
        <div id="path-foundation">
          <SectionTitle>{t('path.foundation')}</SectionTitle>
        </div>
        <RowList>{foundation.map(row)}</RowList>
      </section>
      <section aria-labelledby="path-hsk1" className={styles.stage}>
        <div id="path-hsk1">
          <SectionTitle>{t('path.hsk1')}</SectionTitle>
        </div>
        <RowList>{hsk.map(row)}</RowList>
      </section>
      <p className={styles.credits}>
        <Link to={to.credits()}>{t('path.credits')}</Link>
      </p>
    </Page>
  );
}

function PathRow({ lesson, status, marker }: { lesson: Lesson; status: LessonStatus; marker: 'start' | 'next' | null }) {
  const { t } = useTranslation('lesson');
  const title = useLessonTitle();
  const words = wordsOf(lesson);
  const isFoundation = lesson.stage === 'foundation';
  const href = isFoundation && lesson.unitId ? to.foundationUnit(lesson.unitId) : to.lesson(lesson.id);
  const statusText = status === 'completed' ? t('path.completed') : status === 'started' ? t('path.started') : t('path.notStarted');
  const sealGlyph = isFoundation ? (foundationGlyph[lesson.theme] ?? '音') : (words[0]?.hanzi.charAt(0) ?? '学');
  const leading =
    status === 'completed' ? (
      <Seal size="sm">{sealGlyph}</Seal>
    ) : (
      <StatusSquare status={status === 'started' ? 'learning' : 'not-started'} size="lg" decorative />
    );
  return (
    <ListRow to={href} leadingWidth="status" chevron emphasis={marker !== null} leading={leading} title={title(lesson)}>
      {words.length > 0 && <Hanzi className={styles.preview}>{words.map((w) => w.hanzi).join(' ')}</Hanzi>}
      {/* Status is always written out: the glyph alone never carries it. */}
      <RowMeta>
        {marker === 'start' ? `${t('path.startHere')} · ${statusText}` : marker === 'next' ? `${t('path.next')} · ${statusText}` : statusText}
      </RowMeta>
    </ListRow>
  );
}
