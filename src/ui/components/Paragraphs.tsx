// Authored text (unit explanations, lesson notes) separates paragraphs with a blank line inside
// one string. Render each as its own <p> so the gaps survive and screen readers move by paragraph.

import type { ReactNode } from 'react';
import { markHanzi } from '../learning/markHanzi';

/** "One.\n\nTwo." → ["One.", "Two."]; surrounding blank space dropped, empty parts skipped. */
export function splitParagraphs(text: string): string[] {
  return text
    .split(/\n[ \t]*\n/)
    .map((p) => p.trim())
    .filter((p) => p !== '');
}

/** One <p className> per paragraph of a string (Chinese runs tagged zh-Hans); any other node is wrapped in a single <p>. */
export function Paragraphs({ children, className, lang }: { children: ReactNode; className?: string; lang?: string }) {
  if (typeof children !== 'string') {
    return (
      <p className={className} lang={lang}>
        {children}
      </p>
    );
  }
  return (
    <>
      {splitParagraphs(children).map((p, i) => (
        <p key={i} className={className} lang={lang}>
          {markHanzi(p)}
        </p>
      ))}
    </>
  );
}
