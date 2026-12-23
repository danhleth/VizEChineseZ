// Review footer controls (design.md §5 "Review card + grade buttons").
//  RevealButton — before reveal: one primary "Show answer" (Space), data-testid="review-reveal".
//  GradeButtons — after reveal: "How well did you remember?" + four equal 64 px buttons in one
//    row, label (16 bold) over the next interval (14): Again (wrong colour) · Hard · Good (ink,
//    default, Enter) · Easy. Keys 1–4 (badges on fine pointers). data-testid="review-grade-1…4".

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { cx } from '../lib/cx';
import { isTyping } from './QuizOption';
import styles from './GradeButtons.module.css';

export type Grade = 1 | 2 | 3 | 4;

export interface GradeButtonsProps {
  /** Localised next intervals from the scheduler preview, in grade order: ["<1 min", "10 min", "2 days", "4 days"]. */
  intervals: readonly [string, string, string, string];
  onGrade: (grade: Grade) => void;
  /** Keyboard 1–4 and Enter (= Good). Default true. */
  keyboard?: boolean;
  disabled?: boolean;
  /** Override "How well did you remember?". */
  question?: string;
}

const GRADES = [
  { grade: 1, key: 'ui.review.again', cls: 'again' },
  { grade: 2, key: 'ui.review.hard', cls: 'hard' },
  { grade: 3, key: 'ui.review.good', cls: 'good' },
  { grade: 4, key: 'ui.review.easy', cls: 'easy' },
] as const;

export function GradeButtons({ intervals, onGrade, keyboard = true, disabled = false, question }: GradeButtonsProps) {
  const { t } = useTranslation();

  useEffect(() => {
    if (!keyboard || disabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || isTyping(event.target)) return;
      const n = Number(event.key);
      if (n >= 1 && n <= 4) {
        event.preventDefault();
        onGrade(n as Grade);
      } else if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement)) {
        event.preventDefault();
        onGrade(3);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keyboard, disabled, onGrade]);

  const questionText = question ?? t('ui.review.question');
  return (
    <div className={styles.wrap}>
      <p className={styles.question}>{questionText}</p>
      <div className={styles.grades} role="group" aria-label={questionText}>
        {GRADES.map(({ grade, key, cls }, i) => {
          const label = t(key);
          return (
            <button
              key={grade}
              type="button"
              className={cx(styles.grade, styles[cls])}
              data-testid={`review-grade-${grade}`}
              aria-label={`${label}, ${intervals[i]}`}
              disabled={disabled}
              onClick={() => onGrade(grade)}
            >
              <span className={styles.k} aria-hidden="true">
                {grade}
              </span>
              <span className={styles.label}>{label}</span>
              <small className={styles.interval}>{intervals[i]}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface RevealButtonProps {
  onReveal: () => void;
  /** Space reveals (default true). */
  keyboard?: boolean;
  label?: string;
}

export function RevealButton({ onReveal, keyboard = true, label }: RevealButtonProps) {
  const { t } = useTranslation();
  useEffect(() => {
    if (!keyboard) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== ' ' || event.repeat || isTyping(event.target)) return;
      // Space on a focused button activates that button natively.
      if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement) return;
      event.preventDefault();
      onReveal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keyboard, onReveal]);
  return (
    <Button variant="primary" block onClick={onReveal} keyHint={t('ui.keys.space')} data-testid="review-reveal">
      {label ?? t('ui.review.showAnswer')}
    </Button>
  );
}
