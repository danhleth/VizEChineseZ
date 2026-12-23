// Character (route /character/:char, US3; design.md §6 "/character/:char", §2.5, §5 "Writing
// practice area"). Watch the strokes animate in order, then write the character stroke by stroke
// (Hanzi Writer, see Writer.tsx); see what it is built from and the course words that use it.
//
// - First visit (never practised): the animation runs once by itself, then Write is suggested —
//   unless the learner prefers reduced motion, where nothing moves until they press Watch.
// - A completed quiz is recorded with recordCharacterPractice (times practised, best mistakes).
// - No stroke data: the character is still shown, with "stroke order not available".
// - Keyboard and screen-reader users cannot draw; they get the named Watch control, the live
//   status line (stroke count, progress) and the components as text.

import { useCallback, useEffect, useId, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { NotFoundScreen } from '@/app/NotFoundScreen';
import { to } from '@/app/paths';
import type { Character } from '@/content';
import { recordCharacterPractice } from '@/db';
import { useCharacterPractice, useSettings } from '@/db/hooks';
import { useContentLanguage } from '@/features/today/format';
import {
  Button,
  CharacterHeader,
  ComponentChip,
  ComponentChips,
  Divider,
  IconButton,
  markHanzi,
  MtMarker,
  Page,
  RowList,
  SectionLabel,
  WordRow,
  WriterFrame,
  WriterStatus,
  WriterTools,
  useStrokeData,
} from '@/ui';
import { builtFrom, characterFromParam, readingsOf, wordsUsing, type ComponentInfo } from './data';
import { Writer, type WriterControls, type WriterEvent } from './Writer';
import styles from './Character.module.css';

export function CharacterScreen() {
  const { char: param } = useParams();
  const character = characterFromParam(param);
  if (!character) return <NotFoundScreen />;
  // A fresh screen per character: writer, quiz and status never carry over.
  return <CharacterView key={character.char} character={character} />;
}

// ── Writing state ───────────────────────────────────────────────────────────────────────────

type Phase =
  | { kind: 'loading' }
  | { kind: 'unavailable' }
  | { kind: 'idle' }
  | { kind: 'watching'; stroke: number }
  | { kind: 'watched' }
  | { kind: 'writing'; stroke: number; mistakes: number; onStroke: number; last: 'none' | 'right' | 'wrong' | 'backwards' }
  | { kind: 'done'; mistakes: number };

interface State {
  phase: Phase;
  total: number;
  /** Bumped on every rejected stroke (frame feedback). */
  misses: number;
}

function reducer(state: State, event: WriterEvent): State {
  const { phase } = state;
  switch (event.type) {
    case 'ready':
      return { ...state, total: event.strokes, phase: { kind: 'idle' } };
    case 'failed':
      return { ...state, phase: { kind: 'unavailable' } };
    case 'watch-stroke':
      return { ...state, phase: { kind: 'watching', stroke: event.stroke } };
    case 'watch-end':
      return { ...state, phase: { kind: 'watched' } };
    case 'quiz-start':
      return { ...state, phase: { kind: 'writing', stroke: 1, mistakes: 0, onStroke: 0, last: 'none' } };
    case 'quiz-stroke':
      if (phase.kind !== 'writing') return state;
      return event.correct
        ? {
            ...state,
            phase: { kind: 'writing', stroke: Math.min(event.stroke + 1, event.total), mistakes: event.totalMistakes, onStroke: 0, last: 'right' },
          }
        : {
            ...state,
            misses: state.misses + 1,
            phase: {
              kind: 'writing',
              stroke: event.stroke,
              mistakes: event.totalMistakes,
              onStroke: event.mistakesOnStroke,
              last: event.backwards ? 'backwards' : 'wrong',
            },
          };
    case 'quiz-complete':
      return { ...state, phase: { kind: 'done', mistakes: event.totalMistakes } };
  }
}

const HINT_AFTER_MISSES = 3;

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// ── The screen ──────────────────────────────────────────────────────────────────────────────

function CharacterView({ character }: { character: Character }) {
  const { t } = useTranslation('character');
  const { t: tc } = useTranslation();
  const lang = useContentLanguage();
  const settings = useSettings();
  const practice = useCharacterPractice(character.char);
  const navigate = useNavigate();
  const location = useLocation();
  const { char } = character;

  const words = wordsUsing(character);
  const readings = readingsOf(character, words);
  const parts = builtFrom(character);
  const strokes = useStrokeData(char, character.strokeData);

  const controls = useRef<WriterControls>(null);
  const [state, dispatch] = useReducer(reducer, { phase: { kind: 'loading' }, total: character.strokeCount ?? 0, misses: 0 });
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const { phase, total } = state;
  const unavailable = strokes.status === 'missing' || phase.kind === 'unavailable';

  const builtId = useId();
  const wordsId = useId();
  const noteId = useId();

  useEffect(() => {
    document.title = `${char} · ${t('title')} · EChineseZ`;
  }, [char, t]);

  // Back to wherever the learner came from; a deep link goes to the word that uses it.
  const goBack = useCallback(() => {
    if (location.key !== 'default') void navigate(-1);
    else void navigate(words[0] ? to.word(words[0].id) : to.words());
  }, [location.key, navigate, words]);

  const onEvent = useCallback(
    (event: WriterEvent) => {
      dispatch(event);
      if (event.type === 'quiz-start') setSaved('idle');
      if (event.type === 'quiz-complete') {
        setSaved('saving');
        recordCharacterPractice(char, event.totalMistakes).then(
          () => setSaved('saved'),
          () => setSaved('failed'),
        );
      }
    },
    [char],
  );

  // First visit: play the stroke order once, as soon as the writer is ready and we know the
  // character has never been practised. Never under reduced motion.
  const autoPlayed = useRef(false);
  useEffect(() => {
    if (autoPlayed.current || phase.kind !== 'idle' || practice === undefined) return;
    autoPlayed.current = true;
    if (practice === null && !prefersReducedMotion()) controls.current?.watch();
  }, [phase.kind, practice]);

  // Brief frame feedback for a rejected stroke.
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (state.misses === 0) return;
    setFlash(true);
    const id = window.setTimeout(() => setFlash(false), 700);
    return () => window.clearTimeout(id);
  }, [state.misses]);

  const status = statusText(phase, total, t);
  const writing = phase.kind === 'writing';
  const ready = phase.kind !== 'loading' && !unavailable;

  return (
    <Page width="narrow">
      <div className={styles.top}>
        <IconButton icon="back" label={tc('actions.back')} onClick={goBack} />
        <h1 className={styles.title}>
          {t('title')}
          <span className={styles.srOnly}>
            {' '}
            <span lang="zh-Hans">{char}</span>
          </span>
        </h1>
      </div>

      <div className={styles.head}>
        <CharacterHeader
          char={char}
          syllables={readings}
          meta={
            <>
              {character.strokeCount != null && tc('ui.word.strokes', { count: character.strokeCount })}
              {parts.isRadical && <span className={styles.isRadical}>{withHanzi(t('isRadical', { char: '\u0000' }), char)}</span>}
            </>
          }
        />
      </div>

      <div className={styles.writerArea}>
        {unavailable ? (
          <>
            <WriterFrame label={t('area', { char })}>
              <span className={styles.fallback} lang="zh-Hans" aria-hidden="true">
                {char}
              </span>
            </WriterFrame>
            <WriterStatus>{t('status.unavailable')}</WriterStatus>
          </>
        ) : (
          <>
            <div className={styles.frame} data-feedback={flash ? 'wrong' : phase.kind === 'done' ? 'done' : undefined}>
              {strokes.status === 'ready' && character.strokeData ? (
                <Writer ref={controls} char={char} src={character.strokeData} label={t('area', { char })} onEvent={onEvent} />
              ) : (
                <WriterFrame label={t('area', { char })} />
              )}
            </div>
            <WriterStatus detail={status.detail}>{status.main}</WriterStatus>
            <WriterTools>
              <Button size="sm" icon="play" variant={phase.kind === 'watching' ? 'primary' : 'secondary'} pressed={phase.kind === 'watching'} disabled={!ready} onClick={() => controls.current?.watch()}>
                {t('watch')}
              </Button>
              <Button
                size="sm"
                icon="pen"
                variant={writing || phase.kind === 'watched' ? 'primary' : 'secondary'}
                pressed={writing}
                disabled={!ready}
                aria-describedby={noteId}
                onClick={() => controls.current?.write()}
              >
                {t('write')}
              </Button>
              <Button
                size="sm"
                icon="replay"
                disabled={!ready}
                onClick={() => (writing || phase.kind === 'done' ? controls.current?.write() : controls.current?.watch())}
              >
                {t('restart')}
              </Button>
            </WriterTools>
            <p id={noteId} className={styles.srOnly}>
              {t('drawNote')}
            </p>
          </>
        )}
        {!(unavailable && !practice) && <p className={styles.practice}>{practiceText(practice, saved, t)}</p>}
        {phase.kind === 'done' && (
          <Button variant="primary" block className={styles.continue} onClick={goBack}>
            {tc('actions.continue')}
          </Button>
        )}
      </div>

      {(parts.components.length > 0 || parts.hint) && (
        <>
          <Divider />
          <section aria-labelledby={builtId} className={styles.section}>
            {/* No components (一, 人…): the section is only the memory hint, and says so. */}
            <SectionLabel as="h2">
              <span id={builtId}>{parts.components.length > 0 ? t('builtFrom') : t('hintTitle')}</span>
            </SectionLabel>
            {parts.components.length > 0 && (
              <ComponentChips>
                {parts.components.map((c) => (
                  <Component key={c.hanzi} info={c} lang={lang} />
                ))}
              </ComponentChips>
            )}
            {parts.hint && !(parts.hintMeans && lang === 'en') && (
              <p className={styles.hint}>
                {parts.components.length > 0 && (
                  <>
                    <span className={styles.hintLabel}>
                      {parts.hintMeans ? withHanzi(t('means', { char: '\u0000' }), parts.hintMeans) : t('hint')}
                    </span>{' '}
                  </>
                )}
                <span lang="en">{markHanzi(parts.hint)}</span>
                {lang !== 'en' && <span className={styles.hintLang}> {t('inEnglish')}</span>}
              </p>
            )}
          </section>
        </>
      )}

      {words.length > 0 && (
        <>
          <Divider />
          <section aria-labelledby={wordsId} className={styles.section}>
            <SectionLabel as="h2">
              <span id={wordsId}>{withHanzi(t('wordsWith', { char: '\u0000' }), char)}</span>
            </SectionLabel>
            <RowList>
              {words.map((w) => (
                <WordRow key={w.id} word={w} glossLanguages={settings.glossLanguages} showPinyin={settings.showPinyin} to={to.word(w.id)} chevron testId="character-word" />
              ))}
            </RowList>
          </section>
        </>
      )}
    </Page>
  );
}

// ── Pieces ──────────────────────────────────────────────────────────────────────────────────

/** A translated string with the hanzi (marked as Chinese) where the \u0000 placeholder was. */
function withHanzi(text: string, char: string) {
  const [before, after] = text.split('\u0000');
  return (
    <>
      {before}
      <span lang="zh-Hans">{char}</span>
      {after}
    </>
  );
}

type T = ReturnType<typeof useTranslation<'character'>>['t'];

function statusText(phase: Phase, total: number, t: T): { main: string; detail?: string } {
  switch (phase.kind) {
    case 'loading':
      return { main: t('status.loading') };
    case 'unavailable':
      return { main: t('status.unavailable') };
    case 'idle':
      return { main: t('status.ready') };
    case 'watching':
      return { main: t('status.watching', { n: phase.stroke, total }) };
    case 'watched':
      return { main: t('status.watched') };
    case 'writing': {
      const at = { n: phase.stroke, total };
      const main =
        phase.onStroke >= HINT_AFTER_MISSES
          ? t('status.hint', at)
          : phase.last === 'backwards'
            ? t('status.backwards', at)
            : phase.last === 'wrong'
              ? t('status.wrong', at)
              : t('status.write', at);
      return { main, detail: t('mistakesSoFar', { count: phase.mistakes }) };
    }
    case 'done':
      return { main: t('status.done', { count: phase.mistakes }) };
  }
}

function practiceText(
  practice: { timesPractised: number; bestMistakes: number } | null | undefined,
  saved: 'idle' | 'saving' | 'saved' | 'failed',
  t: T,
): string {
  if (saved === 'failed') return t('practice.notSaved');
  if (!practice) return practice === null ? t('practice.never') : '\u00a0';
  return t('practice.summary', {
    times: t('practice.times', { count: practice.timesPractised }),
    best: t('practice.best', { count: practice.bestMistakes }),
  });
}

function Component({ info, lang }: { info: ComponentInfo; lang: 'en' | 'vi' }) {
  const { t } = useTranslation('character');
  const gloss = info.gloss?.[lang] ?? null;
  const role = info.role === 'part' ? null : t(`role.${info.role}`);
  // A course gloss in the interface language; else, in English only, the source's meaning.
  const meaning = gloss ? gloss.text[0] : lang === 'en' ? info.sourceMeaning : null;
  const chip = (
    <ComponentChip hanzi={info.hanzi} radical={info.role === 'radical'}>
      {meaning && (
        <span lang={gloss ? lang : 'en'}>
          {meaning}
          {gloss?.provenance === 'mt' && <MtMarker interactive={false} />}
        </span>
      )}
      {meaning && role && ' '}
      {role && <span className={styles.role}>{meaning ? `(${role})` : role}</span>}
    </ComponentChip>
  );
  if (!info.inCourse) return chip;
  return (
    <Link to={to.character(info.hanzi)} className={styles.chipLink}>
      {chip}
    </Link>
  );
}
