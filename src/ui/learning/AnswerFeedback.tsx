// Answer feedback sheet (design.md §5 "Answer feedback"): level 2, 3 px top border in the
// state colour, announced through SessionFrame's permanent role="status" slot. Heading "✕ Not quite" / "✓ Correct", a line restating the answer,
// the re-ask note when wrong, and a full-width Continue (Enter). `compact` = the short
// "✓ Correct" bar used while a correct answer auto-advances (900 ms; the screen owns the timer
// and shows Continue instead under reduced motion).
// Place it in SessionFrame's `footer` slot; on wide screens that sits inline under the options.

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { cx } from '../lib/cx';
import type { Glosses, GlossLanguage, Syllable } from '../types';
import { glossText } from './GlossBlock';
import { PinyinText } from './PinyinText';
import { isTyping } from './QuizOption';
import styles from './AnswerFeedback.module.css';

export interface AnswerFeedbackProps {
  result: 'correct' | 'wrong';
  /** Override the heading ("Not quite" / "Correct"). */
  title?: ReactNode;
  /** The answer restated, e.g. <AnswerLine …/>. */
  children?: ReactNode;
  /** e.g. "You'll get this one again before the lesson ends." */
  note?: ReactNode;
  /** Omit for the compact auto-advance bar without a button. */
  onContinue?: () => void;
  continueLabel?: string;
  /** Short "✓ Correct" bar (correct answers auto-advance). */
  compact?: boolean;
  /** Enter triggers Continue (default true when onContinue is given). */
  enterKey?: boolean;
  /** id for aria-describedby on the chosen option. */
  id?: string;
  /** Default "quiz-feedback". */
  testId?: string;
}

export function AnswerFeedback({
  result,
  title,
  children,
  note,
  onContinue,
  continueLabel,
  compact = false,
  enterKey = true,
  id,
  testId = 'quiz-feedback',
}: AnswerFeedbackProps) {
  const { t } = useTranslation();
  const ok = result === 'correct';
  const ref = useRef<HTMLDivElement>(null);
  const textId = useId();
  // Focus lands on Continue when the sheet opens; its description reads the feedback out.
  const describedBy = [`${textId}-t`, !compact && children != null && `${textId}-a`, !compact && note != null && `${textId}-n`]
    .filter(Boolean)
    .join(' ');
  const hasButton = onContinue != null;

  // A sheet that waits for Continue takes the focus when it opens (design.md §9), so Tab and
  // screen readers start from the feedback, not from the top of the page or the now-disabled
  // options. Enter works either way.
  useEffect(() => {
    if (!hasButton) return;
    ref.current?.querySelector<HTMLButtonElement>('[data-feedback-continue]')?.focus({ preventScroll: true });
  }, [hasButton]);

  useEffect(() => {
    if (!onContinue || !enterKey) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.repeat || isTyping(event.target)) return;
      // A focused button handles Enter itself.
      if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement) return;
      event.preventDefault();
      onContinue();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onContinue, enterKey]);

  return (
    <div ref={ref} id={id} className={cx(styles.feedback, ok ? styles.ok : styles.bad, compact && styles.compact)} data-testid={testId}>
      <h2 className={styles.title} id={`${textId}-t`}>
        <Icon name={ok ? 'check' : 'cross'} />
        {title ?? (ok ? t('ui.quiz.feedbackCorrect') : t('ui.quiz.feedbackWrong'))}
      </h2>
      {!compact && children != null && (
        <p className={styles.answer} id={`${textId}-a`}>
          {children}
        </p>
      )}
      {!compact && note != null && (
        <p className={styles.note} id={`${textId}-n`}>
          {note}
        </p>
      )}
      {onContinue && (
        <Button
          variant="primary"
          block
          onClick={onContinue}
          keyHint={t('ui.keys.enter')}
          className={styles.continue}
          data-feedback-continue=""
          aria-describedby={describedBy}
        >
          {continueLabel ?? t('actions.continue')}
        </Button>
      )}
    </div>
  );
}

export interface AnswerLineProps {
  hanzi: string;
  syllables: readonly Syllable[];
  pinyin?: string;
  gloss: Glosses;
  languages: readonly GlossLanguage[];
  /** The connecting word in the UI language: "means" / "nghĩa là". */
  means: string;
}

/** "再见 zàijiàn means goodbye / tạm biệt" — one line restating the answer. */
export function AnswerLine({ hanzi, syllables, pinyin, gloss, languages, means }: AnswerLineProps) {
  const shown = (['en', 'vi'] as const).filter((l) => languages.includes(l) && gloss[l] != null);
  return (
    <>
      <span className={styles.zh} lang="zh-Hans">
        {hanzi}
      </span>{' '}
      <PinyinText syllables={syllables} text={pinyin} /> {means}{' '}
      {shown.map((lang, i) => (
        <span key={lang}>
          {i > 0 && ' / '}
          <i lang={lang}>{glossText(gloss[lang]!)}</i>
        </span>
      ))}
    </>
  );
}
