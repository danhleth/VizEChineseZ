// Marks matches of a search query inside a gloss, ignoring case and diacritics/tone marks
// ("hoc" marks "học"), as the search does (design.md §5 Search field). Like the search
// (src/core/search.ts), only matches that start a word are marked.

import type { ReactNode } from 'react';

/** Lower-case, mark-free form of each character, index-aligned with the input. */
function fold(text: string): string {
  let out = '';
  for (const ch of text) {
    let base = ch.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
    if (ch === 'đ' || ch === 'Đ') base = 'd';
    // Keep one output unit per input code unit so indices stay aligned.
    out += base.length === ch.length ? base : ch.toLocaleLowerCase().padEnd(ch.length, ' ').slice(0, ch.length);
  }
  return out;
}

export function highlightText(text: string, query: string | undefined): ReactNode {
  const q = query ? fold(query.trim()) : '';
  if (!q) return text;
  const hay = fold(text);
  const parts: ReactNode[] = [];
  let at = 0;
  const wordStart = (i: number) => i === 0 || !/[\p{L}\p{N}]/u.test(hay[i - 1]!);
  for (let idx = hay.indexOf(q); idx >= 0; idx = hay.indexOf(q, idx + 1)) {
    if (idx < at || !wordStart(idx)) continue;
    if (idx > at) parts.push(text.slice(at, idx));
    parts.push(<mark key={idx}>{text.slice(idx, idx + q.length)}</mark>);
    at = idx + q.length;
  }
  if (parts.length === 0) return text;
  if (at < text.length) parts.push(text.slice(at));
  return parts;
}
