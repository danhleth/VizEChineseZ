// Tone / syllable drill (route /learn/foundation/:unitId/drill, US2; design.md §6, FR-012).
//
// A full-screen flow of DRILL_LENGTH questions drawn from the unit's pool (drill.ts). Each
// question plays its syllable by itself once the learner has interacted with the page (browser
// autoplay rules), with an 88 px "Play again" button; the learner picks by tap or keys 1–4 and
// gets immediate feedback. A correct answer moves on after 900 ms (Continue under reduced
// motion); a wrong one restates what was played and what was picked, with a play button for
// each option so they can be compared, and waits for Continue (Enter).
//
// "Can't listen now — skip" drops a question without penalty: skipped questions are not
// counted in the score. When the device can't play the recording, the prompt shows the
// unavailable state and "Skip this drill" moves on without a score.
//
// Nothing is written until the end: the score (correct of answered) is stored with recordDrill,
// which also marks the drill unit complete, before the result shows. Leaving part-way keeps
// nothing and needs no confirmation. The result offers the next course step, another round
// (new questions) and the way back to Learn.

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';
import { NotFoundScreen } from '@/app/NotFoundScreen';
import { to } from '@/app/paths';
import { useAudio } from '@/audio';
import { getFoundationUnit, getFoundationUnits, getSound, type FoundationUnit, type SoundUnit } from '@/content';
import { createRng } from '@/core/random';
import { recordDrill, requestPersistentStorage } from '@/db';
import { useLessonStatuses } from '@/db/hooks';
import { useLessonTitle } from '@/features/lesson/labels';
import { inLanguage, useContentLanguage } from '@/features/today/format';
import {
  AnswerFeedback,
  AudioButton,
  Button,
  ButtonLink,
  Icon,
  OptionPinyin,
  OptionTone,
  ProgressBar,
  QuizOption,
  QuizOptions,
  Seal,
  SectionLabel,
  SessionFrame,
  type QuizOptionState,
} from '@/ui';
import { lessonHref, nextAfterUnit } from './course';
import { buildDrill, drillScore, isDrillUnit, toneOf, type DrillAnswer, type DrillQuestion } from './drill';
import { hasUserActivation, prefersReducedMotion } from './hooks';
import styles from './Foundation.module.css';

const AUTO_ADVANCE_MS = 900;

export function DrillScreen() {
  const { unitId = '' } = useParams();
  const unit = getFoundationUnit(unitId);
  // The tones unit's practice is the tone drill.
  if (unit?.kind === 'tones') {
    const toneDrill = getFoundationUnits().find((u) => u.kind === 'tone-drill' && isDrillUnit(u));
    if (toneDrill) return <Navigate to={to.foundationDrill(toneDrill.id)} replace />;
  }
  if (!unit || !isDrillUnit(unit)) return <NotFoundScreen />;
  return <DrillFlow key={unit.id} unit={unit} />;
}

type SaveState = 'saved' | 'failed' | 'none';

function DrillFlow({ unit }: { unit: FoundationUnit }) {
  const { t } = useTranslation('foundation');
  const lang = useContentLanguage();
  const navigate = useNavigate();
  const statuses = useLessonStatuses();
  const feedbackId = useId();
  const reducedMotion = useMemo(prefersReducedMotion, []);

  const [round, setRound] = useState(0);
  // A new random round on mount and on "Try again".
  const questions = useMemo(() => buildDrill(unit, createRng(Math.floor(Math.random() * 2 ** 31))), [unit, round]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<readonly DrillAnswer[]>([]);
  const [answered, setAnswered] = useState<{ picked: string; correct: boolean } | null>(null);
  const [phase, setPhase] = useState<'question' | 'saving' | 'result'>('question');
  const [saved, setSaved] = useState<SaveState>('none');

  const title = inLanguage(unit.title, lang);
  useEffect(() => {
    document.title = `${title} · EChineseZ`;
  }, [title]);

  const exit = useCallback(() => void navigate(to.foundationUnit(unit.id)), [navigate, unit.id]);
  const question = questions[index];

  const finish = async (all: readonly DrillAnswer[]) => {
    const score = drillScore(all);
    if (score.total === 0) {
      setSaved('none');
      setPhase('result');
      return;
    }
    setPhase('saving');
    const firstEver = ![...statuses.values()].some((s) => s === 'completed');
    try {
      const result = await recordDrill(unit.id, unit.kind, score);
      if (result.progress && firstEver) void requestPersistentStorage();
      setSaved('saved');
    } catch {
      setSaved('failed');
    }
    setPhase('result');
  };

  const record = (answer: DrillAnswer) => {
    const all = [...answers, answer];
    setAnswers(all);
    setAnswered(null);
    if (index + 1 < questions.length) setIndex(index + 1);
    else void finish(all);
  };

  const pick = (soundId: string) => {
    if (answered || phase !== 'question' || !question) return;
    setAnswered({ picked: soundId, correct: soundId === question.target.id });
  };

  const proceed = () => {
    if (answered && question) record({ question, picked: answered.picked, correct: answered.correct });
  };
  const proceedRef = useRef(proceed);
  proceedRef.current = proceed;

  const skip = () => {
    if (answered || phase !== 'question' || !question) return;
    record({ question, picked: null, correct: false });
  };

  const again = () => {
    setRound((r) => r + 1);
    setIndex(0);
    setAnswers([]);
    setAnswered(null);
    setSaved('none');
    setPhase('question');
  };

  // Correct answers move on by themselves (not under reduced motion).
  useEffect(() => {
    if (!answered?.correct || reducedMotion) return;
    const timer = window.setTimeout(() => proceedRef.current(), AUTO_ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [answered, reducedMotion]);

  if (phase === 'result') {
    return <DrillResult unit={unit} answers={answers} saved={saved} onExit={exit} onAgain={again} />;
  }
  if (phase === 'saving' || !question) {
    return (
      <SessionFrame onExit={exit} exitLabel={t('drill.exit')} progress={<span>{t('drill.saving')}</span>}>
        {null}
      </SessionFrame>
    );
  }

  const picked = answered ? getSound(answered.picked) : undefined;
  const feedback = answered ? (
    answered.correct ? (
      <AnswerFeedback
        id={feedbackId}
        result="correct"
        compact={!reducedMotion}
        onContinue={reducedMotion ? proceed : undefined}
      />
    ) : (
      <AnswerFeedback
        id={feedbackId}
        result="wrong"
        onContinue={proceed}
        note={<Compare question={question} picked={answered.picked} />}
      >
        <AnswerText answer={question.target.pinyin} picked={picked?.pinyin ?? ''} i18nKey="drill.answer" />
      </AnswerFeedback>
    )
  ) : null;

  return (
    <SessionFrame
      onExit={exit}
      exitLabel={t('drill.exit')}
      progress={
        <ProgressBar value={index} max={questions.length} label={t('drill.progress', { current: index + 1, total: questions.length })} />
      }
      feedback={feedback}
    >
      <QuestionStep
        key={question.id}
        unit={unit}
        question={question}
        answered={answered}
        feedbackId={feedbackId}
        onPick={pick}
        onSkip={skip}
        onSkipDrill={() => {
          const next = nextAfterUnit(unit.id);
          void navigate(next ? lessonHref(next) : to.learn());
        }}
      />
    </SessionFrame>
  );
}

// ── One question ────────────────────────────────────────────────────────────────────────────

interface QuestionStepProps {
  unit: FoundationUnit;
  question: DrillQuestion;
  answered: { picked: string; correct: boolean } | null;
  feedbackId: string;
  onPick: (soundId: string) => void;
  onSkip: () => void;
  onSkipDrill: () => void;
}

function QuestionStep({ unit, question, answered, feedbackId, onPick, onSkip, onSkipDrill }: QuestionStepProps) {
  const { t } = useTranslation('foundation');
  const audio = useAudio({ kind: 'sound', audio: question.target.audio });
  const play = audio.play;
  useEffect(() => {
    if (hasUserActivation()) play();
  }, [question.id]); // once per question: `play` changes identity with the audio-speed setting
  const isTone = unit.kind === 'tone-drill';
  const unavailable = audio.status === 'unavailable';

  const optionState = (id: string): QuizOptionState => {
    if (!answered) return 'default';
    if (id === question.target.id) return 'correct';
    if (id === answered.picked) return 'wrong';
    return 'rest';
  };

  return (
    <div className={styles.question} data-testid="drill-question">
      <h1 className={styles.prompt}>{isTone ? t('drill.promptTone') : t('drill.promptSyllable')}</h1>
      <div className={styles.listen} data-testid="drill-prompt">
        {/* The accessible name must not give the answer away. */}
        <AudioButton status={audio.status} onPlay={audio.play} size="lg" label={t('drill.playAgain')} />
        {!unavailable && (
          <span className={styles.playAgain} aria-hidden="true">
            {t('drill.playAgain')}
          </span>
        )}
      </div>
      <QuizOptions
        layout="grid"
        label={t('drill.options')}
        onKeyPick={
          answered
            ? undefined
            : (i) => {
                const o = question.options[i];
                if (o) onPick(o.id);
              }
        }
      >
        {question.options.map((o, i) => (
          <QuizOption
            key={o.id}
            keyNumber={i + 1}
            testId="drill-option"
            state={optionState(o.id)}
            onSelect={() => onPick(o.id)}
            describedBy={answered && o.id === answered.picked ? feedbackId : undefined}
          >
            {/* Not tone-coloured: the mark and the shape carry the tone, colour must not hint. */}
            {isTone ? <OptionTone tone={toneOf(o.pinyin)} pinyin={o.pinyin} colored={false} /> : <OptionPinyin text={o.pinyin} />}
          </QuizOption>
        ))}
      </QuizOptions>
      {!answered && (
        <div className={styles.skip}>
          <Button variant="quiet" onClick={onSkip}>
            {t('drill.skip')}
          </Button>
          {unavailable && (
            <Button variant="quiet" onClick={onSkipDrill}>
              {t('drill.skipDrill')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** "You heard mǎ — you picked mā", with the pinyin tagged as pinyin. */
function AnswerText({ answer, picked, i18nKey }: { answer: string; picked: string; i18nKey: 'drill.answer' | 'result.missLine' }) {
  const { t } = useTranslation('foundation');
  return (
    <Trans
      t={t}
      i18nKey={i18nKey}
      values={{ answer, picked }}
      components={[<span key="a" lang="zh-Latn-pinyin" className={styles.py} />, <span key="p" lang="zh-Latn-pinyin" className={styles.py} />]}
      shouldUnescape
    />
  );
}

/** After a miss: every option with its own play button, so the learner can compare. */
function Compare({ question, picked }: { question: DrillQuestion; picked: string }) {
  const { t } = useTranslation('foundation');
  return (
    <span className={styles.compare}>
      <span className={styles.compareLabel}>{t('drill.compare')}</span>
      <span className={styles.chips}>
        {question.options.map((o) => (
          <SoundChip key={o.id} sound={o} mark={o.id === question.target.id ? 'correct' : o.id === picked ? 'wrong' : undefined} />
        ))}
      </span>
    </span>
  );
}

function SoundChip({ sound, mark, showText = true }: { sound: SoundUnit; mark?: 'correct' | 'wrong'; showText?: boolean }) {
  const { t } = useTranslation();
  const audio = useAudio({ kind: 'sound', audio: sound.audio });
  return (
    <span className={styles.chip}>
      <AudioButton status={audio.status} onPlay={audio.play} size="sm" label={t('ui.audio.play', { text: sound.pinyin })} />
      {showText && (
        <span lang="zh-Latn-pinyin" className={styles.chipPy}>
          {sound.pinyin}
        </span>
      )}
      {mark && <Icon name={mark === 'correct' ? 'check' : 'cross'} size="sm" className={styles.chipMark} />}
    </span>
  );
}

// ── Result ──────────────────────────────────────────────────────────────────────────────────

interface DrillResultProps {
  unit: FoundationUnit;
  answers: readonly DrillAnswer[];
  saved: SaveState;
  onExit: () => void;
  onAgain: () => void;
}

function DrillResult({ unit, answers, saved, onExit, onAgain }: DrillResultProps) {
  const { t } = useTranslation('foundation');
  const lang = useContentLanguage();
  const lessonTitle = useLessonTitle();
  const score = drillScore(answers);
  const skipped = answers.filter((a) => a.picked === null).length;
  const misses = answers.filter((a) => a.picked !== null && !a.correct);
  const next = nextAfterUnit(unit.id);
  const scored = score.total > 0;

  return (
    <SessionFrame
      onExit={onExit}
      exitLabel={t('drill.exit')}
      progress={<span>{inLanguage(unit.title, lang)}</span>}
      footer={
        <div className={styles.actions}>
          {next && (
            <ButtonLink to={lessonHref(next)} variant="primary" block>
              {t('result.next', { title: lessonTitle(next) })}
            </ButtonLink>
          )}
          <Button variant="secondary" block onClick={onAgain}>
            {t('result.tryAgain')}
          </Button>
          <ButtonLink to={to.learn()} variant="quiet" block>
            {t('result.backToLearn')}
          </ButtonLink>
        </div>
      }
    >
      <div className={styles.summary}>
        <Seal size="xl" stamp={scored} variant={scored ? 'filled' : 'empty'}>
          听
        </Seal>
        <h1 className={styles.title}>{t('result.title')}</h1>
        {scored && (
          <p className={styles.score}>
            <span data-testid="drill-score">{t('result.score', { correct: score.correct, total: score.total })}</span>{' '}
            <span className={styles.scoreWord}>{t('result.right')}</span>
          </p>
        )}
        {scored && skipped > 0 && <p className={styles.meta}>{t('result.skipped', { count: skipped })}</p>}
        <p className={styles.saved} role="status">
          {!scored ? t('result.nothing') : saved === 'saved' ? t('result.saved') : t('result.notSaved')}
        </p>
      </div>
      {scored && (
        <section aria-labelledby="drill-misses">
          <SectionLabel as="h2">
            <span id="drill-misses">{t('result.misses')}</span>
          </SectionLabel>
          {misses.length === 0 ? (
            <p className={styles.perfect}>{t('result.perfect')}</p>
          ) : (
            <ul className={styles.misses}>
              {misses.map((m) => (
                <li key={m.question.id} className={styles.miss} data-testid="drill-miss">
                  <SoundChip sound={m.question.target} showText={false} />
                  <span className={styles.missText}>
                    <AnswerText answer={m.question.target.pinyin} picked={getSound(m.picked!)?.pinyin ?? ''} i18nKey="result.missLine" />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </SessionFrame>
  );
}
