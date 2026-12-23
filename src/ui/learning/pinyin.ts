// Pinyin helpers shared by PinyinText and WordCells.

import type { Syllable, Tone } from '../types';

export function toTone(n: number): Tone {
  return n === 1 || n === 2 || n === 3 || n === 4 ? n : 5;
}

/** A piece of a pinyin display string: either a syllable (with tone) or the text between them. */
export type PinyinPiece = { kind: 'syllable'; text: string; tone: Tone } | { kind: 'gap'; text: string };

/**
 * Lay the syllables over the display string so spaces, capitals and punctuation survive
 * ("bú kèqi", "Xièxie nǐ!"). Falls back to the syllables joined without gaps when the string
 * does not contain them in order.
 */
export function splitPinyin(syllables: readonly Syllable[], display?: string): PinyinPiece[] {
  const plain = (): PinyinPiece[] => syllables.map((s) => ({ kind: 'syllable', text: s.text, tone: toTone(s.tone) }));
  if (!display) return plain();
  const lower = display.toLocaleLowerCase();
  const pieces: PinyinPiece[] = [];
  let at = 0;
  for (const s of syllables) {
    const idx = lower.indexOf(s.text.toLocaleLowerCase(), at);
    if (idx < 0) return plain();
    if (idx > at) pieces.push({ kind: 'gap', text: display.slice(at, idx) });
    pieces.push({ kind: 'syllable', text: display.slice(idx, idx + s.text.length), tone: toTone(s.tone) });
    at = idx + s.text.length;
  }
  if (at < display.length) pieces.push({ kind: 'gap', text: display.slice(at) });
  return pieces;
}
