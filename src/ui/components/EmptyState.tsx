// Empty, first-run and not-found states (design.md §5): always say what happens next and offer
// one action. The optional `glyph` sits in a large tianzige cell (Not found: 无).

import type { ReactNode } from 'react';
import { TianzigeCell } from '../learning/TianzigeCell';
import styles from './EmptyState.module.css';

export interface EmptyStateProps {
  /** One character shown in a 168 px cell, e.g. "无" for not found. */
  glyph?: string;
  /** Heading level for the title (1 on a full screen such as Not found, else 2). */
  headingLevel?: 1 | 2 | 3;
  title: ReactNode;
  /** What happens next. */
  children?: ReactNode;
  /** One action (a Button or ButtonLink). */
  action?: ReactNode;
  /** `center` (full-screen states) or `start` (inline in a list). */
  align?: 'center' | 'start';
}

export function EmptyState({ glyph, headingLevel = 2, title, children, action, align = 'center' }: EmptyStateProps) {
  const H = `h${headingLevel}` as const;
  return (
    <div className={styles.empty} data-align={align}>
      {glyph && <TianzigeCell char={glyph} size="1" />}
      <H className={styles.title}>{title}</H>
      {children != null && <div className={styles.body}>{children}</div>}
      {action != null && <div className={styles.action}>{action}</div>}
    </div>
  );
}
