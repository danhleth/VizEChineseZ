// Status glyph (design.md §3.3): fill amount only — empty □ not started, half ◩ learning,
// full ■ well known — in ink. Never colour alone.

import { useTranslation } from 'react-i18next';
import { cx } from '../lib/cx';
import type { WordStatus } from '../types';
import styles from './StatusSquare.module.css';

export interface StatusSquareProps {
  status: WordStatus;
  /** 14 (meter), 16 (rows, default), 22 (Learn path). */
  size?: 'sm' | 'md' | 'lg';
  /** Hide from assistive tech when the status is written out next to it (chips, legends). */
  decorative?: boolean;
  /** Override the accessible name (defaults to "Not started" / "Learning" / "Well known"). */
  label?: string;
}

const key = { 'not-started': 'ui.status.notStarted', learning: 'ui.status.learning', known: 'ui.status.known' } as const;

export function StatusSquare({ status, size = 'md', decorative = false, label }: StatusSquareProps) {
  const { t } = useTranslation();
  return (
    <span
      className={cx(styles.st, styles[size], status === 'learning' && styles.learning, status === 'known' && styles.known)}
      {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label ?? t(key[status]) })}
    />
  );
}
