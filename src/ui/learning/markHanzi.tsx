// Mixed text — a lesson note, a Vietnamese gloss "một chút (trong 一点儿)", a memory hint —
// carries runs of Chinese characters inside English or Vietnamese. Tag each run
// lang="zh-Hans" so screen readers switch voice and the CJK font is chosen (design.md §7).

import { Fragment, type ReactNode } from 'react';

const HAN_RUN = /([\p{Script=Han}\u3000-\u303F\uFF01-\uFF0F\uFF1A-\uFF20？！，。；：、（）…]*\p{Script=Han}[\p{Script=Han}\u3000-\u303F\uFF01-\uFF0F\uFF1A-\uFF20？！，。；：、（）…]*)/u;

/** The text with every run of Chinese (and its full-width punctuation) wrapped in a zh-Hans span. */
export function markHanzi(text: string): ReactNode {
  if (!/\p{Script=Han}/u.test(text)) return text;
  const parts = text.split(new RegExp(HAN_RUN.source, 'gu'));
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <span key={i} lang="zh-Hans">
        {part}
      </span>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

/** markHanzi applied to the string pieces of a node (e.g. the output of highlightText). */
export function markHanziIn(node: ReactNode): ReactNode {
  if (typeof node === 'string') return markHanzi(node);
  if (Array.isArray(node)) return node.map((n, i) => (typeof n === 'string' ? <Fragment key={`h${i}`}>{markHanzi(n)}</Fragment> : n));
  return node;
}
