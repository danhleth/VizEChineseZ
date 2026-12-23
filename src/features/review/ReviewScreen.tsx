// Review session (route /review, US1; design.md §6 "/review", FR-013–FR-017).
//
// Prompt by direction (hanzi → meaning, audio → meaning, meaning → hanzi) → Show answer →
// four grades, each showing when the card would come back. useReviewSession persists every
// grade before moving on; "again" cards return later in the same session; leaving at any
// point keeps every grade given. Keyboard: Space reveals, 1–4 grade, Enter = Good, Esc ends.
//
// One right answer per card (core/ambiguity.ts): a listening card whose sound is shared by
// other course words (他/她 tā) says so and reveals all of them, the card's own word first; a
// characters-recall card whose meaning, as displayed, matches another course word's adds the
// lesson it was taught in and names the other word(s) on reveal.

import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { to } from '@/app/paths';
import { useAudio } from '@/audio';
import { getLesson, getWord, getWords, type Word } from '@/content';
import { homophonesOf, meaningCollisions } from '@/core/ambiguity';
import type { Grade, ReviewCard as Card } from '@/core/types';
import { useReviewSession, useSettings, useTodaySummary } from '@/db/hooks';
import {
  AudioButton,
  Button,
  ButtonLink,
  EmptyState,
  ExampleBlock,
  GlossBlock,
  GradeButtons,
  PinyinText,
  ProgressBar,
  RevealButton,
  RevealLine,
  ReviewCard,
  SessionFrame,
  WordCells,
} from '@/ui';
import { useFormatWhen } from '@/features/today/format';
import { useLessonTitle } from '@/features/lesson/labels';
import { useGradeIntervals } from './intervals';
import styles from './Review.module.css';

export function ReviewScreen() {
  // A new navigation to /review (e.g. "Review 30 more") starts a fresh session.
  const location = useLocation();
  return <ReviewSession key={location.key} />;
}

function hasUserActivation(): boolean {
  const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return activation ? activation.hasBeenActive : true;
}

function ReviewSession() {
  const { t } = useTranslation('review');
  const navigate = useNavigate();
  const session = useReviewSession();
  const settings = useSettings();
  const summary = useTodaySummary();
  const when = useFormatWhen();

  /** Which card appearance is revealed (a card graded "again" comes back unrevealed). */
  const appearance = session.card ? `${session.card.id}#${session.gradesGiven}` : null;
  const [revealedFor, setRevealedFor] = useState<string | null>(null);
  const revealed = appearance !== null && revealedFor === appearance;
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const [toRepeat, setToRepeat] = useState<ReadonlySet<string>>(new Set());
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  /** Distinct cards shown so far, for "3 of 6" (an "again" card coming back is not a new one). */
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const cardId = session.card?.id ?? null;
  useEffect(() => {
    if (cardId) setSeen((s) => (s.has(cardId) ? s : new Set(s).add(cardId)));
  }, [cardId]);

  useEffect(() => {
    document.title = `${t('heading')} · EChineseZ`;
  }, [t]);

  const active = session.phase === 'active';
  const exit = useCallback(() => {
    void navigate(to.today(), active && session.gradesGiven > 0 ? { state: { toast: 'reviewExit' } } : undefined);
  }, [navigate, active, session.gradesGiven]);

  const grade = useCallback(
    async (g: Grade) => {
      const card = session.card;
      if (!card || session.busy || !revealed) return;
      await session.grade(g);
      if (g === 1) {
        setFailed((s) => new Set(s).add(card.id));
        setToRepeat((s) => new Set(s).add(card.id));
      } else {
        setToRepeat((s) => {
          const next = new Set(s);
          next.delete(card.id);
          return next;
        });
      }
    },
    [session, revealed],
  );

  const skip = useCallback(() => {
    const card = session.card;
    if (!card) return;
    setSkipped((s) => new Set(s).add(card.id));
    setToRepeat((s) => {
      const next = new Set(s);
      next.delete(card.id);
      return next;
    });
    session.skip();
  }, [session]);

  const reveal = useCallback(() => {
    if (appearance) setRevealedFor(appearance);
  }, [appearance]);

  const intervals = useGradeIntervals(session.previews);

  // ── Finished, empty, error, loading ──
  if (session.phase === 'finished') {
    const notHere = new Set([...skipped, ...session.gradedElsewhere]);
    const reviewed = session.progress.done - notHere.size;
    const recalled = reviewed - [...failed].filter((id) => !notHere.has(id)).length;
    const more = summary && summary.dueCount > 0 ? summary.nextSessionSize : 0;
    return (
      <SessionFrame
        onExit={exit}
        exitLabel={t('exit')}
        footer={
          <div className={styles.actions}>
            <ButtonLink to={to.today()} variant="primary" block>
              {t('summary.backToToday')}
            </ButtonLink>
            {more > 0 && (
              <ButtonLink to={to.review()} replace variant="secondary" block>
                {t('summary.more', { count: more })}
              </ButtonLink>
            )}
          </div>
        }
      >
        <div className={styles.summary}>
          <h1 className={styles.title}>{t('summary.title')}</h1>
          <p className={styles.result}>{t('summary.result', { reviewed, recalled })}</p>
          {skipped.size > 0 && <p className={styles.meta}>{t('summary.skipped', { count: skipped.size })}</p>}
          {summary?.nextDueAt != null && summary.dueCount === 0 && (
            <p className={styles.meta}>{t('summary.next', { when: when(summary.nextDueAt) })}</p>
          )}
        </div>
      </SessionFrame>
    );
  }

  if (session.phase === 'empty' || session.phase === 'error') {
    const error = session.phase === 'error';
    return (
      <SessionFrame onExit={exit} exitLabel={t('exit')}>
        <EmptyState
          glyph={error ? undefined : '好'}
          headingLevel={1}
          title={error ? t('error.title') : t('empty.title')}
          action={
            <ButtonLink to={to.today()} variant="primary" block>
              {error ? t('error.backToToday') : t('empty.backToToday')}
            </ButtonLink>
          }
        >
          {error
            ? t('error.body')
            : summary?.nextDueAt != null
              ? t('empty.next', { when: when(summary.nextDueAt) })
              : t('empty.noCards')}
        </EmptyState>
      </SessionFrame>
    );
  }

  const { total, done } = session.progress;
  const word = session.card ? (getWord(session.card.wordId) ?? null) : null;
  return (
    <SessionFrame
      onExit={exit}
      exitLabel={t('exit')}
      progress={
        total > 0 ? (
          <ProgressBar
            value={done}
            max={total}
            label={t('progress', { current: Math.min(total, Math.max(1, seen.size)), total })}
            extra={toRepeat.size > 0 ? t('toRepeat', { count: toRepeat.size }) : undefined}
          />
        ) : null
      }
      footer={
        !session.card || !word ? null : revealed ? (
          <GradeButtons intervals={intervals} onGrade={(g) => void grade(g)} disabled={session.busy || !session.previews} />
        ) : (
          <RevealButton onReveal={reveal} />
        )
      }
    >
      <h1 className={styles.srOnly}>{t('heading')}</h1>
      {session.card && word && (
        <ReviewItem
          key={appearance}
          card={session.card}
          word={word}
          revealed={revealed}
          showPinyin={settings.showPinyin}
          onSkip={skip}
        />
      )}
    </SessionFrame>
  );
}

// ── One card ────────────────────────────────────────────────────────────────────────────────

interface ReviewItemProps {
  card: Card;
  word: Word;
  revealed: boolean;
  showPinyin: boolean;
  onSkip: () => void;
}

function ReviewItem({ card, word, revealed, showPinyin, onSkip }: ReviewItemProps) {
  const { t } = useTranslation('review');
  const settings = useSettings();
  const langs = settings.glossLanguages;
  const audio = useAudio({ kind: 'word', hanzi: word.hanzi, audio: word.audio, syllableAudio: word.syllableAudio });
  const example = word.examples[0];
  const direction = card.direction;
  const play = audio.play;

  // Listening cards play on appearance; the others play when the answer is revealed.
  useEffect(() => {
    if (direction === 'listening' && hasUserActivation()) play();
  }, [direction]); // once per appearance (the item is keyed by it)
  useEffect(() => {
    if (revealed && direction !== 'listening' && hasUserActivation()) play();
  }, [revealed]); // once, on reveal

  const lessonTitle = useLessonTitle();
  const lessonOf = (w: Word) => {
    const lesson = getLesson(w.lessonId);
    return lesson ? lessonTitle(lesson) : '';
  };
  const homophones = direction === 'listening' ? homophonesOf(word, getWords()) : [];
  const collisions = direction === 'production' ? meaningCollisions(word, getWords(), langs) : [];

  const exampleBlock = example ? (
    <div className={styles.example}>
      <ExampleBlock example={example} target={word.hanzi} glossLanguages={langs} label={false} size="compact" />
    </div>
  ) : null;

  let prompt;
  let answer;
  if (direction === 'recognition') {
    // Hidden pinyin is revealed in place under the hanzi with the answer (shown once).
    prompt = (
      <WordCells hanzi={word.hanzi} syllables={word.syllables} pinyinText={word.pinyin} pinyin={showPinyin || revealed ? 'show' : 'hide'} />
    );
    answer = (
      <>
        <RevealLine>
          <AudioButton size="sm" status={audio.status} onPlay={audio.play} text={word.hanzi} />
        </RevealLine>
        <GlossBlock gloss={word.gloss} languages={langs} className={styles.gloss} />
        {exampleBlock}
      </>
    );
  } else if (direction === 'listening') {
    prompt = (
      <div className={styles.listen}>
        {/* The accessible name must not give the word away. */}
        <AudioButton size="lg" status={audio.status} onPlay={audio.play} label={revealed ? t('playAgain') : t('playPrompt')} />
        {homophones.length > 0 && (
          <p className={styles.note} data-testid="review-homophone-note">
            {t('ambiguity.sharedSound', { count: homophones.length + 1 })}
          </p>
        )}
        {!revealed && (
          <Button variant="quiet" onClick={onSkip}>
            {t('cantListen')}
          </Button>
        )}
      </div>
    );
    answer =
      homophones.length > 0 ? (
        <>
          <p className={styles.note}>{t('ambiguity.allCount')}</p>
          <ul className={styles.alternatives} data-testid="review-homophones">
            {[word, ...homophones].map((w) => (
              <li key={w.id} className={styles.alternative} data-word-id={w.id}>
                <WordCells hanzi={w.hanzi} syllables={w.syllables} pinyinText={w.pinyin} size="auto" />
                <GlossBlock gloss={w.gloss} languages={langs} className={styles.altGloss} />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <WordCells hanzi={word.hanzi} syllables={word.syllables} pinyinText={word.pinyin} />
          <GlossBlock gloss={word.gloss} languages={langs} className={styles.gloss} />
          {exampleBlock}
        </>
      );
  } else {
    prompt = (
      <>
        <GlossBlock gloss={word.gloss} languages={langs} size="card" align="center" />
        {collisions.length > 0 && (
          <p className={styles.context} data-testid="review-meaning-context">
            {t('ambiguity.fromLesson', { lesson: lessonOf(word) })}
          </p>
        )}
      </>
    );
    answer = (
      <>
        <WordCells hanzi={word.hanzi} syllables={word.syllables} pinyinText={word.pinyin} />
        <RevealLine>
          <AudioButton size="sm" status={audio.status} onPlay={audio.play} text={word.hanzi} />
        </RevealLine>
        {collisions.length > 0 && (
          <div className={styles.others} data-testid="review-meaning-others">
            <p className={styles.note}>{t('ambiguity.sameMeaning', { count: collisions.length })}</p>
            <ul className={styles.otherList}>
              {collisions.map((w) => (
                <li key={w.id} data-word-id={w.id}>
                  <span lang="zh-Hans" className={styles.otherHanzi}>
                    {w.hanzi}
                  </span>{' '}
                  <PinyinText syllables={w.syllables} text={w.pinyin} />{' '}
                  <span className={styles.otherLesson}>{t('ambiguity.taughtIn', { lesson: lessonOf(w) })}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {exampleBlock}
      </>
    );
  }

  return (
    <div data-testid="review-card" data-direction={direction}>
      <ReviewCard direction={direction} revealed={revealed} prompt={<div data-testid="review-prompt">{prompt}</div>} answer={answer} />
    </div>
  );
}
