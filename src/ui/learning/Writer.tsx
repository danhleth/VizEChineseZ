// Writing practice pieces (design.md §2.5, §5 "Writing practice area", §6 /character).
//  WriterFrame   — the 米字格 square (cross + both diagonals) up to min(100%, 20rem), 2 px frame,
//                  touch-action: none. Mount Hanzi Writer into the element passed to `targetRef`.
//  WriterStatus  — live status line ("Stroke 8 of 12: …") with the mistake count under it.
//  WriterTools   — three equal buttons (Watch / Write / Restart).
//  hanziWriterOptions() — colours and motion options read from the tokens (re-create the writer
//                  when the colour scheme changes).
//  CharacterHeader — 48 px Kai character, tone-coloured pinyin, "12 strokes".
//  ComponentChip — "Built from" chip: component hanzi + meaning.

import type { ReactNode, Ref } from 'react';
import { cx } from '../lib/cx';
import type { Syllable } from '../types';
import { Hanzi } from './Hanzi';
import { PinyinText } from './PinyinText';
import styles from './Writer.module.css';

export interface WriterFrameProps {
  /** The element Hanzi Writer renders into (HanziWriter.create(el, char, hanziWriterOptions(size))). */
  targetRef?: Ref<HTMLDivElement>;
  /** Accessible name, e.g. "Writing area for 谢". */
  label: string;
  /** Static content (e.g. a preview SVG) when no writer is mounted. */
  children?: ReactNode;
}

export function WriterFrame({ targetRef, label, children }: WriterFrameProps) {
  return (
    <div className={styles.writer} role="group" aria-label={label}>
      <svg className={styles.guide} viewBox="0 0 1024 1024" aria-hidden="true" focusable="false">
        <line x1="0" y1="512" x2="1024" y2="512" />
        <line x1="512" y1="0" x2="512" y2="1024" />
        <line x1="0" y1="0" x2="1024" y2="1024" />
        <line x1="1024" y1="0" x2="0" y2="1024" />
      </svg>
      <div ref={targetRef} className={styles.target} data-testid="writer-target">
        {children}
      </div>
    </div>
  );
}

export function WriterStatus({ children, detail }: { children: ReactNode; detail?: ReactNode }) {
  return (
    <p className={styles.status} aria-live="polite">
      {children}
      {detail != null && <small>{detail}</small>}
    </p>
  );
}

export function WriterTools({ children }: { children: ReactNode }) {
  return <div className={styles.tools}>{children}</div>;
}

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Hanzi Writer options from the design tokens (design.md §2.5). Pass the rendered size in px. */
export function hanziWriterOptions(size: number) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    width: size,
    height: size,
    padding: Math.round(size * 0.06),
    strokeColor: cssVar('--hw-stroke'),
    outlineColor: cssVar('--hw-outline'),
    drawingColor: cssVar('--hw-drawing'),
    highlightColor: cssVar('--hw-highlight'),
    radicalColor: cssVar('--hw-radical'),
    drawingWidth: 22,
    showHintAfterMisses: 3,
    highlightOnComplete: !reduced,
    strokeAnimationSpeed: reduced ? 0.6 : 1,
    delayBetweenStrokes: 250,
  };
}

export interface CharacterHeaderProps {
  char: string;
  syllables: readonly Syllable[];
  /** e.g. "12 strokes". */
  meta?: ReactNode;
}

export function CharacterHeader({ char, syllables, meta }: CharacterHeaderProps) {
  return (
    <div className={styles.head}>
      <Hanzi size="display">{char}</Hanzi>
      <span className={styles.headText}>
        <PinyinText syllables={syllables} size="xl" />
        {meta != null && <span className={styles.meta}>{meta}</span>}
      </span>
    </div>
  );
}

export interface ComponentChipProps {
  /** The component or radical, e.g. "讠". */
  hanzi: string;
  /** Its meaning in the UI language, e.g. "speech (radical)". */
  children: ReactNode;
  /** Mark the radical. */
  radical?: boolean;
}

export function ComponentChip({ hanzi, children, radical = false }: ComponentChipProps) {
  return (
    <span className={cx(styles.comp, radical && styles.radical)}>
      <Hanzi size="sentence">{hanzi}</Hanzi>
      <span>{children}</span>
    </span>
  );
}

export function ComponentChips({ children }: { children: ReactNode }) {
  return <div className={styles.comps}>{children}</div>;
}
