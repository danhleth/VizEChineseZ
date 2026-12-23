// Sheet surfaces (design.md §4 Elevation). Level 1 = the one sheet holding the current task
// (word card, review card, Today's task). Flat = sheet colour + hairline, no shadow.
// Everything else sits directly on paper.

import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../lib/cx';
import styles from './Card.module.css';

export interface CardProps extends HTMLAttributes<HTMLElement> {
  /** `raised` (default, level 1) or `flat`. */
  elevation?: 'raised' | 'flat';
  /** Element to render: section (default), article or div. */
  as?: 'section' | 'article' | 'div';
  /** Padding: `normal` 24 × 16 (default) or `none`. */
  padding?: 'normal' | 'none';
  children?: ReactNode;
}

export function Card({ elevation = 'raised', as: Tag = 'section', padding = 'normal', className, children, ...rest }: CardProps) {
  return (
    <Tag
      className={cx(styles.card, elevation === 'flat' && styles.flat, padding === 'none' && styles.noPad, className)}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/** A hairline between sections of a sheet (24 px above and below). `dashed` = the review reveal divider. */
export function Divider({ dashed = false }: { dashed?: boolean }) {
  return <hr className={cx(styles.divider, dashed && styles.dashed)} />;
}

/** 14 px ink-2 label above a section ("Example", "Built from"). */
export function SectionLabel({ children, as: Tag = 'p' }: { children: ReactNode; as?: 'p' | 'h2' | 'h3' }) {
  return <Tag className={styles.sectionLabel}>{children}</Tag>;
}
