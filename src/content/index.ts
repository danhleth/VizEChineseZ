// Typed loaders and lookups over the generated content in this directory.
// The JSON files are produced by `npm run content:build` — never edit them by hand.
// Owner: content engineer (Track B). Exported names are a stable interface — do not rename.

import charactersJson from './characters.json';
import creditsJson from './credits.json';
import foundationJson from './foundation.json';
import lessonsJson from './lessons.json';
import wordsJson from './words.json';
import {
  CharactersFileSchema,
  CreditsFileSchema,
  FoundationFileSchema,
  LessonsFileSchema,
  WordsFileSchema,
  type Character,
  type ContentVersion,
  type FoundationUnit,
  type Lesson,
  type SoundUnit,
  type Source,
  type Word,
} from './schema';

export * from './schema';

// Parsed once at module load: narrows JSON types to the schema types and fails loudly on a
// malformed bundle (content:validate should have caught it at build time).
const wordsFile = WordsFileSchema.parse(wordsJson);
const charactersFile = CharactersFileSchema.parse(charactersJson);
const lessonsFile = LessonsFileSchema.parse(lessonsJson);
const foundationFile = FoundationFileSchema.parse(foundationJson);
const creditsFile = CreditsFileSchema.parse(creditsJson);

const byId = <T, K extends keyof T>(items: readonly T[], key: K): ReadonlyMap<T[K], T> =>
  new Map(items.map((item) => [item[key], item]));

const wordMap = byId(wordsFile.words, 'id');
const wordByHanziMap = byId(wordsFile.words, 'hanzi');
const characterMap = byId(charactersFile.characters, 'char');
const orderedLessons: readonly Lesson[] = [...lessonsFile.lessons].sort((a, b) => a.order - b.order);
const lessonMap = byId(orderedLessons, 'id');
const unitMap = byId(foundationFile.units, 'id');
const soundMap = byId(foundationFile.sounds, 'id');
const sourceMap = byId(creditsFile.sources, 'id');

/** Date-based content version (`YYYY.MM.DD-n`), stored in learner-state Meta. */
export const contentVersion: ContentVersion = wordsFile.contentVersion;

// ── Words ───────────────────────────────────────────────────────────────────────────────────

/** All HSK 1 words, in source-list order. */
export function getWords(): readonly Word[] {
  return wordsFile.words;
}

/** Word by id (`w-爱`), or undefined. */
export function getWord(id: string): Word | undefined {
  return wordMap.get(id);
}

/** Word by simplified hanzi (`爱`), or undefined. */
export function getWordByHanzi(hanzi: string): Word | undefined {
  return wordByHanziMap.get(hanzi);
}

/** The words a lesson introduces, in the lesson's teaching order. Empty for unknown ids. */
export function getWordsByLesson(lessonId: string): readonly Word[] {
  const lesson = lessonMap.get(lessonId);
  if (!lesson) return [];
  return lesson.wordIds.map((id) => wordMap.get(id)).filter((w): w is Word => w !== undefined);
}

// ── Characters ──────────────────────────────────────────────────────────────────────────────

export function getCharacters(): readonly Character[] {
  return charactersFile.characters;
}

/** Character by the character itself (`爱`), or undefined. */
export function getCharacter(char: string): Character | undefined {
  return characterMap.get(char);
}

// ── Lessons ─────────────────────────────────────────────────────────────────────────────────

/** All lessons sorted by `order` (foundation lessons first). */
export function getLessons(): readonly Lesson[] {
  return orderedLessons;
}

export function getLesson(id: string): Lesson | undefined {
  return lessonMap.get(id);
}

// ── Pinyin foundation ───────────────────────────────────────────────────────────────────────

export function getFoundationUnits(): readonly FoundationUnit[] {
  return foundationFile.units;
}

export function getFoundationUnit(id: string): FoundationUnit | undefined {
  return unitMap.get(id);
}

export function getSounds(): readonly SoundUnit[] {
  return foundationFile.sounds;
}

export function getSound(id: string): SoundUnit | undefined {
  return soundMap.get(id);
}

/** The sounds of a foundation unit, in teaching order. Empty for unknown ids. */
export function getSoundsByUnit(unitId: string): readonly SoundUnit[] {
  const unit = unitMap.get(unitId);
  if (!unit) return [];
  return unit.soundIds.map((id) => soundMap.get(id)).filter((s): s is SoundUnit => s !== undefined);
}

// ── Credits ─────────────────────────────────────────────────────────────────────────────────

export function getCredits(): readonly Source[] {
  return creditsFile.sources;
}

export function getSource(id: string): Source | undefined {
  return sourceMap.get(id);
}
