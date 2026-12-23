// End-of-lesson quiz (design.md §6 Lesson flow step 3; FR-009, FR-010).
//
// Mixed questions from src/core/quiz.ts — meaning, listening, pinyin/tone recall, character —
// answered on tap, with immediate feedback restating the answer. A wrong answer is re-asked a
// little later with reshuffled options; the quiz ends only when every item has been answered
// right. Correct answers move on by themselves after 900 ms (not under reduced motion, where
// Continue is shown). Listening questions can always be skipped without penalty, so a learner
// whose device can't play sound is never stuck. Keys 1–4 pick an option, Enter continues.

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAudio } from '@/audio';
import { getWords, type Lesson, type Word } from '@/content';
import {
  answerQuestion,
  createQuiz,
  currentQuestion,
  isQuizFinished,
  quizScore,
  skipQuestion,
  type QuizQuestion,
  type QuizState,
} from '@/core/quiz';
import { createRng, type Rng } from '@/core/random';
import type { QuizScore } from '@/core/types';
import { useSettings } from '@/db/hooks';
import {
  AnswerFeedback,
  AnswerLine,
  AudioButton,
  Button,
  GlossBlock,
  OptionGloss,
  OptionHanzi,
  OptionPinyin,
  ProgressBar,
  QuizOption,
  QuizOptions,
  SessionFrame,
  WordCells,
  type QuizOptionState,
} from '@/ui';
import { hasUserActivation, wordAudioSource } from './WordStep';
import styles from './Lesson.module.css';

const AUTO_ADVANCE_MS = 900;

interface Answered {
  question: QuizQuestion;
  picked: string;
  correct: boolean;
  next: QuizState;
}

interface LessonQuizProps {
  lesson: Lesson;
  words: readonly Word[];
  /** The final answer is being saved: keep the last question on screen, inert. */
  saving: boolean;
  onExit: () => void;
  onFinished: (score: QuizScore) => void;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

export function LessonQuiz({ words, saving, onExit, onFinished }: LessonQuizProps) {
  const { t } = useTranslation('lesson');
  const settings = useSettings();
  const feedbackId = useId();
  const pool = getWords();
  const rngRef = useRef<Rng | null>(null);
  rngRef.current ??= createRng(Math.floor(Math.random() * 2 ** 31));
  const [state, setState] = useState<QuizState>(() => createQuiz(words, pool, rngRef.current!));
  const [answered, setAnswered] = useState<Answered | null>(null);
  const finishedRef = useRef(false);
  const reducedMotion = useMemo(prefersReducedMotion, []);

  const question = answered?.question ?? currentQuestion(state);
  const byId = useMemo(() => new Map(pool.map((w) => [w.id, w])), [pool]);
  const target = question ? byId.get(question.wordId) : undefined;

  const advanceTo = (next: QuizState) => {
    setAnswered(null);
    setState(next);
    if (isQuizFinished(next) && !finishedRef.current) {
      finishedRef.current = true;
      onFinished(quizScore(next));
    }
  };

  const pick = (key: string) => {
    if (answered || !question || saving) return;
    const result = answerQuestion(state, key, { lessonWords: words, pool, rng: rngRef.current! });
    setAnswered({ question, picked: key, correct: result.correct, next: result.state });
  };

  const proceed = () => {
    if (answered) advanceTo(answered.next);
  };

  const skip = () => {
    if (answered || saving) return;
    advanceTo(skipQuestion(state));
  };

  // Correct answers move on by themselves.
  useEffect(() => {
    if (!answered?.correct || reducedMotion) return;
    const timer = window.setTimeout(() => advanceTo(answered.next), AUTO_ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [answered]); // advanceTo is recreated each render; the answer is what matters

  if (!question || !target) {
    return <SessionFrame onExit={onExit} exitLabel={t('exit')} progress={<span>{t('quiz.saving')}</span>}>{null}</SessionFrame>;
  }

  // The counter keeps the quiz's own size; re-asked items show separately ("1 to repeat"), as
  // in review, instead of growing the total after each miss.
  const total = state.totalItems;
  const freshLeft = state.queue.filter((q) => !q.retry).length;
  const current = Math.max(1, Math.min(total, total - freshLeft + (question.retry ? 0 : 1)));
  const settled = total - new Set(state.queue.map((q) => `${q.wordId}|${q.type}`)).size;
  const toRepeat = state.queue.filter((q) => q.retry).length;
  const optionState = (key: string): QuizOptionState => {
    if (!answered) return 'default';
    if (key === question.answerKey) return 'correct';
    if (key === answered.picked) return 'wrong';
    return 'rest';
  };

  const feedback = answered ? (
    <AnswerFeedback
      id={feedbackId}
      result={answered.correct ? 'correct' : 'wrong'}
      compact={answered.correct && !reducedMotion}
      onContinue={answered.correct && !reducedMotion ? undefined : saving ? undefined : proceed}
      note={answered.correct ? undefined : t('quiz.again')}
    >
      <AnswerLine
        hanzi={target.hanzi}
        syllables={target.syllables}
        pinyin={target.pinyin}
        gloss={target.gloss}
        languages={settings.glossLanguages}
        means={t('quiz.means')}
      />
    </AnswerFeedback>
  ) : null;

  return (
    <SessionFrame
      onExit={onExit}
      exitLabel={t('exit')}
      progress={
        <ProgressBar
          value={Math.max(0, settled)}
          max={total}
          label={t('quiz.progress', { current, total })}
          extra={toRepeat > 0 ? t('quiz.toRepeat', { count: toRepeat }) : undefined}
        />
      }
      feedback={feedback}
    >
      <div
        key={question.id}
        className={styles.question}
        data-testid="quiz-question"
        data-question-type={question.type}
        data-question-id={question.id}
      >
        <h1 className={styles.prompt}>{t(`quiz.${question.type}`)}</h1>
        <div className={styles.promptBody} data-testid="quiz-prompt">
          <Prompt question={question} word={target} />
        </div>
        <QuizOptions onKeyPick={answered || saving ? undefined : (i) => { const o = question.options[i]; if (o) pick(o.key); }}>
          {question.options.map((option, i) => {
            const word = option.wordId ? byId.get(option.wordId) : undefined;
            return (
              <QuizOption
                key={option.key}
                keyNumber={i + 1}
                state={optionState(option.key)}
                onSelect={() => pick(option.key)}
                describedBy={answered && option.key === answered.picked ? feedbackId : undefined}
              >
                {question.type === 'pinyin' ? (
                  <OptionPinyin text={option.pinyin ?? ''} />
                ) : !word ? null : question.type === 'meaning' ? (
                  <OptionGloss gloss={word.gloss} languages={settings.glossLanguages} />
                ) : question.type === 'listening' ? (
                  <OptionHanzi hanzi={word.hanzi} syllables={word.syllables} pinyin={word.pinyin} />
                ) : (
                  <OptionHanzi hanzi={word.hanzi} />
                )}
              </QuizOption>
            );
          })}
        </QuizOptions>
        {question.type === 'listening' && !answered && (
          <div className={styles.skip}>
            <Button variant="quiet" onClick={skip}>
              {t('quiz.cantListen')}
            </Button>
          </div>
        )}
      </div>
    </SessionFrame>
  );
}

function Prompt({ question, word }: { question: QuizQuestion; word: Word }) {
  const settings = useSettings();
  switch (question.type) {
    case 'meaning':
      return (
        <WordCells
          hanzi={word.hanzi}
          syllables={word.syllables}
          pinyinText={word.pinyin}
          size="quiz"
          pinyin={settings.showPinyin ? 'show' : 'hide'}
        />
      );
    case 'pinyin':
      // The pinyin is the answer: never shown in the prompt.
      return <WordCells hanzi={word.hanzi} size="quiz" pinyin="none" />;
    case 'character':
      return <GlossBlock gloss={word.gloss} languages={settings.glossLanguages} size="card" align="center" />;
    case 'listening':
      return <ListeningPrompt word={word} />;
  }
}

function ListeningPrompt({ word }: { word: Word }) {
  const { t } = useTranslation('lesson');
  const audio = useAudio(wordAudioSource(word));
  const play = audio.play;
  useEffect(() => {
    if (hasUserActivation()) play();
  }, [word.id]); // once per question: `play` changes with the audio-speed setting
  // The accessible name must not give the word away.
  return (
    <div className={styles.listen}>
      <AudioButton status={audio.status} onPlay={audio.play} size="lg" label={t('quiz.playPrompt')} />
    </div>
  );
}
