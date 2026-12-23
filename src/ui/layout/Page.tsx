// Page containers and headers for tab screens (design.md §4, §6).
//   Page       — max 72 rem (`wide`, Today / Progress) or 640 px (`narrow`: lists and sequences).
//   PageHeader — Charis 24 h1, optional right-hand note ("150 in HSK 1"), optional back link.
//   DateHeading — Today's quiet 14 px h1 date line.

import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { Paragraphs } from '../components/Paragraphs';
import { cx } from '../lib/cx';
import styles from './Page.module.css';

export function Page({ width = 'wide', children }: { width?: 'wide' | 'narrow'; children: ReactNode }) {
  return <div className={cx(styles.page, width === 'narrow' && styles.narrow)}>{children}</div>;
}

export interface PageHeaderProps {
  title: ReactNode;
  /** Right-aligned note next to the title. */
  aside?: ReactNode;
  /** Back link above the title ("‹ Learn"). */
  back?: { to: string; label: string };
  /** Intro under the title (Charis 18, ink-2, max 34 em). A string may hold several paragraphs, separated by a blank line. */
  intro?: ReactNode;
}

export function PageHeader({ title, aside, back, intro }: PageHeaderProps) {
  return (
    <header className={styles.header}>
      {back && (
        <Link to={back.to} className={styles.back}>
          <Icon name="back" size="sm" />
          {back.label}
        </Link>
      )}
      <div className={styles.titleRow}>
        <h1 className={styles.title}>{title}</h1>
        {aside != null && <span className={styles.aside}>{aside}</span>}
      </div>
      {intro != null && <Paragraphs className={styles.intro}>{intro}</Paragraphs>}
    </header>
  );
}

/** Today's date line, the screen's h1: "Today, Tuesday 22 December". */
export function DateHeading({ children }: { children: ReactNode }) {
  return <h1 className={styles.date}>{children}</h1>;
}

/** Section title inside a screen (Charis 21 bold): "Sounds of Mandarin", "HSK 1". */
export function SectionTitle({ children, as: Tag = 'h2' }: { children: ReactNode; as?: 'h2' | 'h3' }) {
  return <Tag className={styles.section}>{children}</Tag>;
}
