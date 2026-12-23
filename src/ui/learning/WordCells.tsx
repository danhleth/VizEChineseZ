// The practice-square display (design.md §5 Word card items 1–2): a word's characters in joined
// tianzige cells, with tone-coloured pinyin under the character(s) each syllable covers.
//
// Alignment uses Word.syllables: each syllable is centred under the cells of its `chars`, so
// 谢谢 → xiè | xie, and erhua 哪儿 → one "nǎr" centred under both cells. If the syllables do
// not add up to the word (bad data), the whole pinyin is centred under the strip, coloured by
// the first syllable's tone (design.md §5 alignment fallback).

import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../lib/cx';
import type { StrokeData, Syllable } from '../types';
import { toTone } from './pinyin';
import { RevealPinyinButton, useToneDescription } from './PinyinText';
import { TianzigeCell, type CellSize } from './TianzigeCell';
import styles from './WordCells.module.css';

export interface WordCellsProps {
  /** The word in simplified characters. */
  hanzi: string;
  /** Word.syllables. Omit (or pinyin="none") for a prompt with no pinyin row. */
  syllables?: readonly Syllable[];
  /** Display pinyin used by the fallback when syllables don't line up (Word.pinyin). */
  pinyinText?: string;
  /** auto = by character count (168/136/100/76); quiz = 96 (quiz prompt); first = 120 (Today first run). */
  size?: 'auto' | 'quiz' | 'first';
  /** show (default) | hide = "Show pinyin" button in the same space, reveals on tap | none = no row. */
  pinyin?: 'show' | 'hide' | 'none';
  /** Called when hidden pinyin is revealed. */
  onRevealPinyin?: () => void;
  /** Tone-colour the pinyin (default true). */
  toneColors?: boolean;
  /** Stroke data by character, when already loaded (otherwise fetched from /hanzi/<char>.json). */
  strokes?: Readonly<Record<string, StrokeData | null>>;
  /** Stroke file URL per character; return null for characters without stroke data. */
  strokeSrc?: (char: string) => string | null | undefined;
}

interface Placed {
  text: string;
  tone: number;
  span: number;
}

function place(chars: string[], syllables: readonly Syllable[]): Placed[] | null {
  const placed: Placed[] = [];
  let joined = '';
  for (const s of syllables) {
    const span = Array.from(s.chars).length;
    if (span === 0) return null;
    placed.push({ text: s.text, tone: s.tone, span });
    joined += s.chars;
  }
  return joined === chars.join('') ? placed : null;
}

function autoSize(n: number): CellSize {
  return n <= 1 ? '1' : n === 2 ? '2' : n === 3 ? '3' : '4';
}

export function WordCells({
  hanzi,
  syllables,
  pinyinText,
  size = 'auto',
  pinyin = 'show',
  onRevealPinyin,
  toneColors = true,
  strokes,
  strokeSrc,
}: WordCellsProps) {
  const { t } = useTranslation();
  const describe = useToneDescription();
  const [revealed, setRevealed] = useState(false);
  const chars = Array.from(hanzi);
  const cellSize: CellSize = size === 'auto' ? autoSize(chars.length) : size;
  const placed = syllables ? place(chars, syllables) : null;
  const showRow = pinyin !== 'none' && syllables != null && syllables.length > 0;
  const hidden = pinyin === 'hide' && !revealed;
  const toneClass = (tone: number) => (toneColors ? styles[`t${toTone(tone)}`] : undefined);

  return (
    <div
      className={cx(styles.strip, size === 'quiz' && styles.quiz)}
      style={{ '--n': chars.length } as CSSProperties}
    >
      {chars.map((char, i) => (
        <TianzigeCell
          key={i}
          char={char}
          size={cellSize}
          strokes={strokes ? (strokes[char] ?? null) : undefined}
          strokeSrc={strokeSrc ? strokeSrc(char) : undefined}
          className={i > 0 ? styles.joined : undefined}
        />
      ))}
      {showRow &&
        (hidden ? (
          <span className={styles.full}>
            <RevealPinyinButton
              label={t('ui.pinyin.show')}
              onClick={() => {
                setRevealed(true);
                onRevealPinyin?.();
              }}
            />
          </span>
        ) : placed ? (
          placed.map((p, i) => (
            <span
              key={i}
              className={cx(styles.py, toneClass(p.tone))}
              style={{ gridColumn: `span ${p.span}` }}
              lang="zh-Latn-pinyin"
              aria-hidden="true"
            >
              {p.text}
            </span>
          ))
        ) : (
          <span className={cx(styles.py, styles.full, toneClass(syllables[0]?.tone ?? 5))} lang="zh-Latn-pinyin" aria-hidden="true">
            {pinyinText ?? syllables.map((s) => s.text).join('')}
          </span>
        ))}
      {showRow && !hidden && (
        <span className={styles.srOnly} lang="zh-Latn-pinyin">
          {describe(syllables)}
        </span>
      )}
    </div>
  );
}
