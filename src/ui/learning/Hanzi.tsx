// Hanzi set in the system CJK stack (design.md §2.2), with lang="zh-Hans" on this element only.
// For the large brush-Kai hero use WordCells / TianzigeCell instead.

import type { ReactNode } from 'react';
import { cx } from '../lib/cx';
import styles from './Hanzi.module.css';

/** inline 1.15em (inside Latin text) · sentence 21 · row 30 (list rows) · option 40 (quiz options) ·
 *  display 48 Kai (character header). */
export type HanziSize = 'inline' | 'sentence' | 'row' | 'option' | 'display';

export interface HanziProps {
  children: ReactNode;
  size?: HanziSize;
  /** Use the Kai stack (display headers, seals). Default only for `display`. */
  kai?: boolean;
  className?: string;
}

export function Hanzi({ children, size = 'inline', kai, className }: HanziProps) {
  return (
    <span lang="zh-Hans" className={cx(styles.hz, styles[size], (kai ?? size === 'display') && styles.kai, className)}>
      {children}
    </span>
  );
}
