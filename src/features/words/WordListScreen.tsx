// Words: the word list (route /words, US4; design.md §6 "/words", contracts/ui-routes.md).
//
// Search as you type over every course word — hanzi, pinyin with or without tones, tone
// numbers or spaces, English or Vietnamese with or without diacritics (src/core/search.ts) —
// plus a status filter. The query (`q`) and filter (`status`) live in the URL, so reload, back
// and the word detail's back link all return to the same list.
//
// - No query: every word in course order, grouped by the lesson that teaches it.
// - A query: best matches first. When no single word matches but the query is made of course
//   words (HSK 1 teaches 你好 as 你 + 好), those words are listed, saying so.
// - Lessons whose title matches ("hello", "xin chào" → Lesson 1: Hello!) follow the words.

import { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigationType, useSearchParams } from 'react-router';
import { to } from '@/app/paths';
import type { Lesson, Word } from '@/content';
import { matchesStatusFilter, type WordStatus, type WordStatusFilter } from '@/core/cards';
import { foldLatin, searchWordParts, searchWords } from '@/core/search';
import { useSettings, useWordStatuses } from '@/db/hooks';
import { useLessonTitle, wordsOf } from '@/features/lesson/labels';
import {
  Button,
  ButtonLink,
  EmptyState,
  FilterChip,
  FilterChips,
  Hanzi,
  ListRow,
  Page,
  PageHeader,
  RowList,
  SearchField,
  SectionTitle,
  StatusSquare,
  WordRow,
  type WordStatus as UiWordStatus,
} from '@/ui';
import { courseWords, hskLessons, rememberListSearch, uiStatus } from './course';
import styles from './Words.module.css';

const FILTERS = ['all', 'not-started', 'learned', 'learning', 'well-known'] as const satisfies readonly WordStatusFilter[];

const filterLabel = {
  all: 'filter.all',
  'not-started': 'filter.notStarted',
  learned: 'filter.learned',
  learning: 'filter.learning',
  'well-known': 'filter.wellKnown',
} as const;

const filterGlyph: Partial<Record<WordStatusFilter, UiWordStatus>> = {
  'not-started': 'not-started',
  learning: 'learning',
  'well-known': 'known',
};

function parseFilter(value: string | null): WordStatusFilter {
  return (FILTERS as readonly string[]).includes(value ?? '') ? (value as WordStatusFilter) : 'all';
}

const hanPattern = /\p{Script=Han}/u;

/** Lesson titles (either language) containing the query; at least 3 letters, no hanzi. */
function lessonsMatching(query: string): Lesson[] {
  const q = foldLatin(query);
  if (q.length < 3 || hanPattern.test(q)) return [];
  return hskLessons.filter((l) => foldLatin(l.title.en).includes(q) || foldLatin(l.title.vi).includes(q));
}

export function WordListScreen() {
  const { t } = useTranslation('words');
  const { t: tc } = useTranslation();
  const settings = useSettings();
  const statuses = useWordStatuses();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigationType = useNavigationType();
  const countId = useId();

  const urlQuery = params.get('q') ?? '';
  const filter = parseFilter(params.get('status'));

  // The input is local state (so typing — including IME composition — never waits for the
  // router); each change is written to the URL with `replace`. Back/forward and links (any
  // navigation that is not our own replace) bring the URL's query back into the input.
  // `latest` holds the parameters as last written, because the router applies a replace
  // asynchronously: a keystroke right after a filter tap must not write back the old filter.
  const [query, setQuery] = useState(urlQuery);
  const [pinyinShown, setPinyinShown] = useState(false);
  const latest = useRef(params);
  useEffect(() => {
    if (navigationType !== 'REPLACE') {
      latest.current = params;
      setQuery(urlQuery);
    }
    // Only when the location itself changes, not on every keystroke.
  }, [location.key]);

  useEffect(() => {
    rememberListSearch(location.search);
  }, [location.search]);

  useEffect(() => {
    document.title = `${t('title')} · EChineseZ`;
  }, [t]);

  const writeParams = useCallback(
    (next: { q?: string; status?: WordStatusFilter }) => {
      const out = new URLSearchParams(latest.current);
      if (next.q !== undefined) {
        if (next.q === '') out.delete('q');
        else out.set('q', next.q);
      }
      if (next.status !== undefined) {
        if (next.status === 'all') out.delete('status');
        else out.set('status', next.status);
      }
      latest.current = out;
      setParams(out, { replace: true, preventScrollReset: true });
    },
    [setParams],
  );

  const onQuery = (value: string) => {
    setQuery(value);
    writeParams({ q: value });
  };

  // ── Results ─────────────────────────────────────────────────────────────────────────────
  const deferred = useDeferredValue(query);
  const trimmed = deferred.trim();
  const loaded = statuses.size > 0;
  const statusOf = useCallback((id: string): WordStatus => statuses.get(id) ?? 'not-started', [statuses]);

  const matches = useMemo(() => searchWords(courseWords, deferred, { statusOf }), [deferred, statusOf]);
  const parts = useMemo(
    () => (trimmed !== '' && matches.length === 0 ? searchWordParts(courseWords, trimmed, { statusOf }) : []),
    [trimmed, matches, statusOf],
  );
  const usingParts = parts.length > 0;
  const pool = usingParts ? parts : matches;
  const results = useMemo(() => pool.filter((w) => matchesStatusFilter(statusOf(w.id), filter)), [pool, filter, statusOf]);
  const counts = useMemo(() => {
    const out = {} as Record<WordStatusFilter, number>;
    for (const f of FILTERS) out[f] = pool.filter((w) => matchesStatusFilter(statusOf(w.id), f)).length;
    return out;
  }, [pool, statusOf]);
  const lessonHits = useMemo(() => lessonsMatching(trimmed), [trimmed]);

  const highlight = trimmed !== '' && !hanPattern.test(trimmed) ? trimmed.normalize('NFKC') : undefined;
  // With pinyin hidden, rows are links and cannot hold a reveal button: one list-level control
  // shows the pinyin of every row for this visit (the setting itself is unchanged).
  const row = (word: Word) => (
    <WordRow
      key={word.id}
      word={word}
      glossLanguages={settings.glossLanguages}
      showPinyin={settings.showPinyin || pinyinShown}
      status={uiStatus(statusOf(word.id))}
      to={to.word(word.id)}
      highlight={highlight}
    />
  );

  let resultLine = '';
  if (loaded) {
    if (trimmed === '') resultLine = t('results.all', { count: results.length });
    else if (usingParts && results.length > 0) resultLine = t('results.parts', { query: trimmed });
    else if (results.length > 0) resultLine = t('results.match', { count: results.length, query: trimmed });
    else if (pool.length > 0) resultLine = t('results.noneInFilter', { query: trimmed });
    else resultLine = t('results.none', { query: trimmed });
  }

  let body = null;
  if (!loaded) body = null;
  else if (results.length > 0) {
    body = trimmed === '' ? <LessonGroups words={results} row={row} /> : <RowList aria-label={resultLine}>{results.map(row)}</RowList>;
  } else if (trimmed !== '' && pool.length > 0) {
    body = (
      <div className={styles.emptyAction}>
        <Button variant="secondary" onClick={() => writeParams({ status: 'all' })}>
          {t('results.showAll')}
        </Button>
      </div>
    );
  } else if (trimmed !== '') {
    body = <p className={styles.hint}>{t('results.noneHint')}</p>;
  } else {
    body = <EmptyFilter filter={filter} />;
  }

  return (
    <Page width="narrow">
      <PageHeader title={t('title')} aside={t('total', { count: courseWords.length })} />
      <div className={styles.searchBar}>
        <SearchField value={query} onChange={onQuery} label={t('search.label')} placeholder={t('search.placeholder')} describedBy={countId} />
      </div>
      <FilterChips label={t('filter.label')}>
        {FILTERS.map((f) => {
          const glyph = filterGlyph[f];
          return (
            <FilterChip
              key={f}
              pressed={filter === f}
              onClick={() => writeParams({ status: f })}
              glyph={glyph ? <StatusSquare status={glyph} decorative /> : undefined}
            >
              {t(filterLabel[f])}{' '}
              <span className={styles.count}>{loaded ? counts[f] : ''}</span>
            </FilterChip>
          );
        })}
      </FilterChips>
      <div className={styles.resultBar}>
        <p id={countId} className={styles.resultLine} aria-live="polite">
          {resultLine}
        </p>
        {!settings.showPinyin && (
          <Button variant="quiet" pressed={pinyinShown} onClick={() => setPinyinShown((v) => !v)} data-testid="words-show-pinyin">
            {tc('ui.pinyin.show')}
          </Button>
        )}
      </div>
      {body}
      {lessonHits.length > 0 && <LessonHits lessons={lessonHits} />}
    </Page>
  );
}

/** Rows grouped under the lesson that teaches them, in course order. */
function LessonGroups({ words, row }: { words: readonly Word[]; row: (w: Word) => ReactNode }) {
  const title = useLessonTitle();
  const byLesson = new Map<string, Word[]>();
  for (const w of words) {
    const list = byLesson.get(w.lessonId);
    if (list) list.push(w);
    else byLesson.set(w.lessonId, [w]);
  }
  const taught = new Set(hskLessons.map((l) => l.id));
  const rest = words.filter((w) => !taught.has(w.lessonId));
  return (
    <>
      {hskLessons.map((lesson) => {
        const list = byLesson.get(lesson.id);
        if (!list) return null;
        const id = `words-${lesson.id}`;
        return (
          <section key={lesson.id} aria-labelledby={id} className={styles.group}>
            <h2 id={id} className={styles.groupTitle}>
              {title(lesson)}
            </h2>
            <RowList>{list.map(row)}</RowList>
          </section>
        );
      })}
      {rest.length > 0 && <RowList>{rest.map(row)}</RowList>}
    </>
  );
}

function LessonHits({ lessons }: { lessons: readonly Lesson[] }) {
  const { t } = useTranslation('words');
  const title = useLessonTitle();
  const id = useId();
  return (
    <section aria-labelledby={id} className={styles.lessonHits}>
      <div id={id}>
        <SectionTitle>{t('lessonHits')}</SectionTitle>
      </div>
      <RowList>
        {lessons.map((lesson) => (
          <ListRow key={lesson.id} to={to.lesson(lesson.id)} chevron title={title(lesson)}>
            <Hanzi className={styles.preview}>{wordsOf(lesson).map((w) => w.hanzi).join(' ')}</Hanzi>
          </ListRow>
        ))}
      </RowList>
    </section>
  );
}

function EmptyFilter({ filter }: { filter: WordStatusFilter }) {
  const { t } = useTranslation('words');
  if (filter === 'well-known') {
    return <EmptyState align="start" title={t('empty.wellKnown.title')}>{t('empty.wellKnown.body')}</EmptyState>;
  }
  if (filter === 'not-started') {
    return <EmptyState align="start" title={t('empty.notStarted.title')}>{t('empty.notStarted.body')}</EmptyState>;
  }
  return (
    <EmptyState
      align="start"
      title={t('empty.learned.title')}
      action={
        <ButtonLink to={to.learn()} variant="secondary">
          {t('empty.toLessons')}
        </ButtonLink>
      }
    >
      {t('empty.learned.body')}
    </EmptyState>
  );
}
