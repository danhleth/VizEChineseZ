// State chip (design.md §3.3): text on its state background — "Due today", "New",
// "Next: 4 Jan". The text always carries the meaning; colour only reinforces it.
// Used in Word detail next to the text. (Status in lists uses StatusSquare, never colour.)

import type { ReactNode } from 'react';
import { cx } from '../lib/cx';
import styles from './Badge.module.css';

export type BadgeTone = 'due' | 'new' | 'learning' | 'known' | 'neutral';

export interface BadgeProps {
  tone?: BadgeTone;
  /** Leading dot (default true for coloured tones). */
  dot?: boolean;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', dot, children }: BadgeProps) {
  const showDot = dot ?? tone !== 'neutral';
  return (
    <span className={cx(styles.chip, styles[tone])}>
      {showDot && <span className={styles.dot} aria-hidden="true" />}
      {children}
    </span>
  );
}
