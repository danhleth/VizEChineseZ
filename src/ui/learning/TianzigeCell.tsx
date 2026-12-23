// Tianzige cell 田字格 (design.md §5 "Tianzige cell", §2.3, §2.4). A square with a 1.5 px frame
// and a dashed cross. Hero sizes draw the character as SVG from Hanzi Writer stroke data
// (consistent brush Kai on every device); while the stroke file loads, or when there is none,
// the character is set in the system Kai stack at 0.78 × the cell — same box, no layout shift.
// Mini sizes (36, 48) use the system CJK font. Every cell: role="img", lang="zh-Hans",
// aria-label = the character.

import type { CSSProperties } from 'react';
import { cx } from '../lib/cx';
import type { StrokeData } from '../types';
import { useStrokeData } from './strokes';
import styles from './TianzigeCell.module.css';

/** 1–4 = word-card hero for a word of that many characters (168/136/100/76 px);
 *  quiz = 96; first = 120 (Today first run); mini = 36 (previews); link = 48 (character link row). */
export type CellSize = '1' | '2' | '3' | '4' | 'quiz' | 'first' | 'mini' | 'link';

export interface TianzigeCellProps {
  char: string;
  size?: CellSize;
  /** Stroke file URL; null = no stroke data (draw with the Kai font); default /hanzi/<char>.json. */
  strokeSrc?: string | null;
  /** Stroke data supplied directly (skips fetching). */
  strokes?: StrokeData | null;
  /** Decorative cells (inside a labelled strip) are hidden from assistive tech. */
  decorative?: boolean;
  className?: string;
  style?: CSSProperties;
}

const isMini = (size: CellSize) => size === 'mini' || size === 'link';

export function TianzigeCell({ char, size = '2', strokeSrc, strokes, decorative = false, className, style }: TianzigeCellProps) {
  const mini = isMini(size);
  // Mini cells never draw strokes: pass `null` so nothing is fetched.
  const state = useStrokeData(char, mini ? null : strokeSrc, mini ? null : strokes);
  const a11y = decorative ? { 'aria-hidden': true as const } : { role: 'img', 'aria-label': char };
  return (
    <span
      className={cx(styles.cell, styles[`s${size}`], mini && styles.mini, className)}
      lang="zh-Hans"
      style={style}
      {...a11y}
    >
      {mini ? (
        <span className={styles.miniText} aria-hidden="true">
          {char}
        </span>
      ) : state.status === 'ready' ? (
        <svg className={styles.svg} viewBox="0 0 1024 1024" aria-hidden="true" focusable="false">
          <g transform="translate(0 900) scale(1 -1)">
            {state.data.strokes.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
        </svg>
      ) : (
        <span className={cx(styles.fallback, state.status === 'loading' && styles.loading)} aria-hidden="true">
          {char}
        </span>
      )}
    </span>
  );
}
