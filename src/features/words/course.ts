// Course order and status mapping shared by the word list, word detail and progress screens.

import { getLessons, getWord, getWords, type Lesson, type Word } from '@/content';
import type { WordStatus } from '@/core/cards';
import type { WordStatus as UiWordStatus } from '@/ui';

/** HSK 1 lessons in course order. */
export const hskLessons: readonly Lesson[] = getLessons().filter((l) => l.stage === 'hsk1');

/**
 * Every course word in the order the lessons teach it (the content file itself is in
 * source-list order). Words no lesson teaches — none today — follow at the end.
 */
export const courseWords: readonly Word[] = (() => {
  const taught = hskLessons.flatMap((l) => l.wordIds.map((id) => getWord(id)).filter((w): w is Word => w !== undefined));
  const seen = new Set(taught.map((w) => w.id));
  return [...taught, ...getWords().filter((w) => !seen.has(w.id))];
})();

/** The core's status as the design system names it (well-known → known). */
export function uiStatus(status: WordStatus): UiWordStatus {
  return status === 'well-known' ? 'known' : status;
}

// The word list's last search (`?q=…&status=…`), so the word detail's back link returns to it
// even when the detail was opened from elsewhere in between.
let lastListSearch = '';

export function rememberListSearch(search: string): void {
  lastListSearch = search;
}

export function listSearch(): string {
  return lastListSearch;
}
