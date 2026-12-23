// Progress indicators (design.md §5 "Progress indicators"). The bar is decorative; the text
// ("5 of 13", "Word 3 of 6") is always present and is what assistive tech reads.

import type { ReactNode } from 'react';
import { cx } from '../lib/cx';
import styles from './ProgressBar.module.css';

export interface ProgressBarProps {
  /** Items done so far. */
  value: number;
  max: number;
  /** Visible count text, e.g. t('ui.progress.count', { current: 5, total: 13 }). */
  label: ReactNode;
  /** Optional extra line after the count, e.g. "2 to repeat". */
  extra?: ReactNode;
}

/** Continuous 8 px bar + count (quiz, review, drill). */
export function ProgressBar({ value, max, label, extra }: ProgressBarProps) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className={styles.wrap}>
      <div className={styles.bar} aria-hidden="true">
        <i style={{ width: `${pct}%` }} />
      </div>
      <span className={styles.count}>
        {label}
        {extra != null && <span className={styles.extra}>{extra}</span>}
      </span>
    </div>
  );
}

export interface StepProgressProps {
  /** Number of steps (words in the lesson). */
  total: number;
  /** 1-based current step. Steps before it are done. */
  current: number;
  /** Visible text, e.g. "Word 3 of 6". */
  label: ReactNode;
}

/** One 8 px segment per step: done = ink, current = ink-3, upcoming = sunk (lesson word cards). */
export function StepProgress({ total, current, label }: StepProgressProps) {
  return (
    <div className={styles.wrap}>
      <div className={styles.steps} aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <i key={i} className={cx(i + 1 < current && styles.done, i + 1 === current && styles.now)} />
        ))}
      </div>
      <span className={styles.count}>{label}</span>
    </div>
  );
}
