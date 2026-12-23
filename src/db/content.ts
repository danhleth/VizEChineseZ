// Adapts the generated content (src/content) to the core's ContentIndex shape.

import {
  contentVersion,
  getCharacters,
  getFoundationUnits,
  getLesson,
  getLessons,
  getWord,
  getWords,
} from '@/content';
import type { ContentIndex, KnownContentIds } from '@/core/types';

export function bundledContent(): ContentIndex {
  return {
    contentVersion,
    words: getWords(),
    lessons: getLessons(),
    characters: getCharacters(),
    units: getFoundationUnits(),
    word: getWord,
    lesson: getLesson,
  };
}

/** Build a ContentIndex from plain arrays (tests, fixtures). Lessons are sorted by order. */
export function contentFromArrays(input: {
  contentVersion?: string;
  words: ContentIndex['words'];
  lessons: ContentIndex['lessons'];
  characters?: ContentIndex['characters'];
  units?: ContentIndex['units'];
}): ContentIndex {
  const words = new Map(input.words.map((w) => [w.id, w]));
  const lessons = [...input.lessons].sort((a, b) => a.order - b.order);
  const lessonMap = new Map(lessons.map((l) => [l.id, l]));
  return {
    contentVersion: input.contentVersion ?? '0000.00.00-0',
    words: input.words,
    lessons,
    characters: input.characters ?? [],
    units: input.units ?? [],
    word: (id) => words.get(id),
    lesson: (id) => lessonMap.get(id),
  };
}

export function knownContentIds(content: ContentIndex): KnownContentIds {
  return {
    wordIds: new Set(content.words.map((w) => w.id)),
    lessonIds: new Set(content.lessons.map((l) => l.id)),
    chars: new Set(content.characters.map((c) => c.char)),
    unitIds: new Set(content.units.map((u) => u.id)),
  };
}
