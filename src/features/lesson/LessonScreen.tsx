// The lesson flow (route /learn/lesson/:lessonId, US1; design.md §6 "Lesson flow").
//
//   intro → word cards one at a time → mixed quiz (missed items re-asked) → summary
//
// Persistence: pressing Start records the lesson as started (startLesson) before the first card
// shows; finishing the quiz records completion and schedules the words (completeLesson) before
// the summary shows. Nothing else is written, so quitting part-way leaves nothing half-done and
// the lesson simply starts again from its intro. Lessons are never locked; when the daily
// new-word limit is reached — or this lesson would go past it — starting one that adds new
// words says so and asks first (FR-003).

import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { NotFoundScreen } from '@/app/NotFoundScreen';
import { to } from '@/app/paths';
import { getLesson, type Lesson, type Word } from '@/content';
import type { QuizScore } from '@/core/types';
import { completeLesson, requestPersistentStorage, startLesson, type CompleteLessonResult } from '@/db';
import { useLessonStatuses, useNewWordLimit, useWordStatuses } from '@/db/hooks';
import { Button, Dialog, LessonNote, MiniWordStrip, SessionFrame } from '@/ui';
import { inLanguage, useContentLanguage } from '@/features/today/format';
import { useLessonTitle, wordsOf } from './labels';
import { LessonQuiz } from './LessonQuiz';
import { LessonSummary } from './LessonSummary';
import { WordStep } from './WordStep';
import styles from './Lesson.module.css';

export type LessonStep =
  | { kind: 'intro' }
  | { kind: 'word'; index: number }
  | { kind: 'quiz'; attempt: number }
  | { kind: 'saving' }
  | { kind: 'summary'; score: QuizScore; result: CompleteLessonResult | null };

export function LessonScreen() {
  const { lessonId = '' } = useParams();
  const lesson = getLesson(lessonId);
  if (!lesson) return <NotFoundScreen />;
  if (lesson.stage === 'foundation' && lesson.unitId) return <Navigate to={to.foundationUnit(lesson.unitId)} replace />;
  return <LessonFlow key={lesson.id} lesson={lesson} />;
}

function LessonFlow({ lesson }: { lesson: Lesson }) {
  const navigate = useNavigate();
  const title = useLessonTitle();
  const words = wordsOf(lesson);
  const statuses = useLessonStatuses();
  const [step, setStep] = useState<LessonStep>({ kind: 'intro' });

  useEffect(() => {
    document.title = `${title(lesson)} · EChineseZ`;
  }, [title, lesson]);

  const exit = useCallback(() => {
    const finished = step.kind === 'summary';
    void navigate(to.today(), finished ? undefined : { state: { toast: 'lessonExit' } });
  }, [navigate, step.kind]);

  const finish = useCallback(
    async (score: QuizScore) => {
      setStep({ kind: 'saving' });
      // Was any lesson completed before this one? (persistent storage is asked for once, after
      // the learner's first completed lesson — never at start-up)
      const firstEver = ![...statuses.values()].some((s) => s === 'completed');
      let result: CompleteLessonResult | null = null;
      try {
        result = await completeLesson(lesson.id, score);
        if (result.firstCompletion && firstEver) void requestPersistentStorage();
      } catch {
        result = null; // storage unavailable: the summary says the lesson could not be saved
      }
      setStep({ kind: 'summary', score, result });
    },
    [lesson.id, statuses],
  );

  switch (step.kind) {
    case 'intro':
      return <LessonIntro lesson={lesson} words={words} onExit={exit} onStart={() => setStep({ kind: 'word', index: 0 })} />;
    case 'word':
      return (
        <WordStep
          lesson={lesson}
          words={words}
          index={step.index}
          onExit={exit}
          onBack={() => setStep(step.index === 0 ? { kind: 'intro' } : { kind: 'word', index: step.index - 1 })}
          onNext={() => setStep(step.index + 1 < words.length ? { kind: 'word', index: step.index + 1 } : { kind: 'quiz', attempt: 1 })}
        />
      );
    case 'quiz':
    case 'saving':
      return <LessonQuiz lesson={lesson} words={words} saving={step.kind === 'saving'} onExit={exit} onFinished={finish} />;
    case 'summary':
      return <LessonSummary lesson={lesson} words={words} score={step.score} result={step.result} onExit={exit} />;
  }
}

// ── Intro ───────────────────────────────────────────────────────────────────────────────────

function LessonIntro({ lesson, words, onExit, onStart }: { lesson: Lesson; words: readonly Word[]; onExit: () => void; onStart: () => void }) {
  const { t } = useTranslation('lesson');
  const lang = useContentLanguage();
  const title = useLessonTitle();
  const location = useLocation();
  const navigate = useNavigate();
  const statuses = useLessonStatuses();
  const wordStatuses = useWordStatuses();
  const limit = useNewWordLimit(lesson.id);
  const [asking, setAsking] = useState(false);
  const [starting, setStarting] = useState(false);

  const acknowledged = (location.state as { limitAcknowledged?: boolean } | null)?.limitAcknowledged === true;
  const newWords = words.filter((w) => (wordStatuses.get(w.id) ?? 'not-started') === 'not-started').length;
  const completed = statuses.get(lesson.id) === 'completed';
  const note = lesson.note ? inLanguage(lesson.note, lang) : null;

  const begin = async () => {
    setAsking(false);
    setStarting(true);
    try {
      await startLesson(lesson.id);
    } catch {
      // Storage unavailable: the lesson can still be taken; Today already says nothing is kept.
    }
    onStart();
  };

  // Already at the limit, or this lesson's new words would take the learner past it.
  const overLimit = newWords > 0 && (limit.reached || limit.newWordsToday + newWords > limit.limit);
  const start = () => {
    if (overLimit && !acknowledged) setAsking(true);
    else void begin();
  };

  return (
    <SessionFrame
      onExit={onExit}
      exitLabel={t('exit')}
      escapeExits={!asking}
      footer={
        <Button variant="primary" block onClick={start} disabled={starting} data-testid="lesson-start">
          {starting ? t('intro.starting') : t('intro.start')}
        </Button>
      }
    >
      <div className={styles.intro}>
        <h1 className={styles.title}>{title(lesson)}</h1>
        <p className={styles.meta}>
          {completed ? t('intro.words', { count: words.length }) : t('intro.newWords', { count: newWords || words.length })}
        </p>
        <div className={styles.introWords}>
          <MiniWordStrip words={words.map((w) => w.hanzi)} oneLine={false} />
        </div>
        {completed && <p className={styles.retake}>{t('intro.retake')}</p>}
        {note && <LessonNote>{note}</LessonNote>}
      </div>
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title={limit.reached ? t('limit.title') : t('limit.wouldExceedTitle')}
        actions={
          <>
            <Button variant="secondary" block onClick={() => void begin()}>
              {t('limit.continue')}
            </Button>
            <Button variant="primary" block onClick={() => void navigate(to.today())}>
              {t('limit.stop')}
            </Button>
          </>
        }
      >
        <p>
          {limit.reached
            ? t('limit.body', { count: limit.newWordsToday, limit: limit.limit })
            : t('limit.wouldExceedBody', { count: newWords, remaining: limit.remaining, limit: limit.limit })}
        </p>
      </Dialog>
    </SessionFrame>
  );
}

