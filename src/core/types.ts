// Shared types for the learning core and on-device storage.
//
// Learner-state records follow data-model.md › "Learner state". All timestamps are epoch
// milliseconds (numbers) inside the app and in IndexedDB; the backup file encodes them as
// ISO-8601 strings (contracts/backup-format.md).
//
// Content types here are deliberately *structural minimums*: the core only needs these fields,
// and the generated content types in src/content/schema.ts are assignable to them. This keeps
// src/core independent of the content bundle.

// ── Scheduling vocabulary ───────────────────────────────────────────────────────────────────

/** Card direction: hanzi → meaning, audio → meaning, meaning → hanzi. */
export type Direction = 'recognition' | 'listening' | 'production';
export const directions: readonly Direction[] = ['recognition', 'listening', 'production'];

/** Review grade, as on the four buttons: 1 again, 2 hard, 3 good, 4 easy. */
export type Grade = 1 | 2 | 3 | 4;
export const grades: readonly Grade[] = [1, 2, 3, 4];

/** Scheduler card state (numeric values are the scheduler library's own). */
export const CardState = { New: 0, Learning: 1, Review: 2, Relearning: 3 } as const;
export type CardState = (typeof CardState)[keyof typeof CardState];

/**
 * The scheduler library's card memory state, stored verbatim except that its two Date fields
 * are held as epoch milliseconds (lossless) so the record is plain, indexable data.
 * Any further fields the library returns are kept at runtime too (the conversion spreads the
 * whole object); they are just not named in this type.
 */
export interface FsrsMemory {
  readonly cardId: string;
  readonly state: CardState;
  readonly scheduleStatus: string;
  readonly stability: number;
  readonly stabilityFast: number;
  readonly difficulty: number;
  readonly reps: number;
  readonly lapses: number;
  /** Interval in (fractional) days that the scheduler chose at the last review. */
  readonly scheduledDays: number;
  readonly learningStep: number;
  /** Epoch ms. */
  readonly dueAt: number;
  /** Epoch ms, or null before the first review. */
  readonly lastReviewAt: number | null;
}

// ── Learner-state records ───────────────────────────────────────────────────────────────────

export interface ReviewCard {
  /** `${wordId}:${direction}` */
  readonly id: string;
  readonly wordId: string;
  readonly direction: Direction;
  /** Epoch ms; indexed. Always equal to `fsrs.dueAt`. */
  readonly due: number;
  readonly fsrs: FsrsMemory;
  readonly createdAt: number;
}

export interface ReviewLogEntry {
  /** Auto-increment key; absent before insertion. */
  readonly id?: number;
  readonly cardId: string;
  readonly wordId: string;
  readonly direction: Direction;
  readonly reviewedAt: number;
  readonly grade: Grade;
  readonly stateBefore: CardState;
  readonly dueBefore: number;
  readonly dueAfter: number;
  /** Time the learner spent on the card before grading, in ms (0 when not measured). */
  readonly elapsedMs: number;
}

export interface QuizScore {
  readonly correct: number;
  readonly total: number;
}

export interface LessonProgress {
  readonly lessonId: string;
  readonly status: 'started' | 'completed';
  readonly startedAt: number;
  readonly completedAt: number | null;
  /** Best score over all completions; null until first completed. */
  readonly quizScore: QuizScore | null;
}

export interface CharacterPractice {
  readonly char: string;
  readonly timesPractised: number;
  readonly lastPractisedAt: number;
  readonly bestMistakes: number;
}

export interface DrillResult {
  readonly id?: number;
  readonly unitId: string;
  readonly kind: string;
  readonly takenAt: number;
  readonly correct: number;
  readonly total: number;
}

/** `YYYY-MM-DD` in the learner's local calendar. */
export type DayKey = string;

export interface DayActivity {
  readonly day: DayKey;
  readonly newWords: number;
  readonly reviews: number;
  readonly lessonsCompleted: number;
  /** True once a lesson, drill or foundation unit was completed, or a review graded, that day. */
  readonly active: boolean;
}

export type GlossLanguage = 'en' | 'vi';
export type UiLanguage = 'en' | 'vi';

export interface Settings {
  readonly glossLanguages: readonly GlossLanguage[];
  readonly uiLanguage: UiLanguage;
  readonly dailyNewWords: number;
  readonly showPinyin: boolean;
  readonly audioRate: number;
  readonly sessionSize: number;
  /** Daily study time the learner chose (minutes): sets when a day counts as busy (core/pace.ts). */
  readonly dailyStudyMinutes: StudyMinutes;
}

/** The daily study times offered in Settings; 15 is the default (SC-002). */
export const studyMinutesOptions = [15, 20, 30] as const;
export type StudyMinutes = (typeof studyMinutesOptions)[number];

export const settingsLimits = {
  dailyNewWords: { min: 1, max: 50 },
  audioRate: { min: 0.5, max: 1.25 },
  sessionSize: { min: 10, max: 100 },
} as const;

/**
 * The interface language for a fresh install: Vietnamese when the browser's language is
 * Vietnamese (navigator.language "vi", "vi-VN", …), otherwise English. Only used when no
 * settings are stored yet; a stored (chosen or imported) language always wins.
 */
export function browserUiLanguage(language: string | null | undefined): UiLanguage {
  return typeof language === 'string' && language.toLowerCase().startsWith('vi') ? 'vi' : 'en';
}

export const defaultSettings: Settings = {
  glossLanguages: ['en', 'vi'],
  uiLanguage: 'en',
  dailyNewWords: 10,
  showPinyin: true,
  audioRate: 1,
  sessionSize: 30,
  dailyStudyMinutes: 15,
};

export interface Meta {
  readonly schemaVersion: number;
  readonly contentVersion: string | null;
  readonly createdAt: number;
  readonly lastExportAt: number | null;
}

/** Every learner-state record: what an export contains and an import replaces. */
export interface LearnerSnapshot {
  readonly settings: Settings | null;
  readonly meta: Meta | null;
  readonly cards: readonly ReviewCard[];
  readonly reviewLogs: readonly ReviewLogEntry[];
  readonly lessonProgress: readonly LessonProgress[];
  readonly characterPractice: readonly CharacterPractice[];
  readonly drillResults: readonly DrillResult[];
  readonly dayActivity: readonly DayActivity[];
}

// ── Structural content inputs (compatible with src/content/schema.ts) ───────────────────────

export interface GlossLike {
  readonly text: readonly string[];
  readonly provenance: string;
}

export interface WordLike {
  readonly id: string;
  readonly hanzi: string;
  readonly pinyin: string;
  readonly pinyinNumeric: string;
  readonly pinyinPlain: string;
  readonly gloss: { readonly en: GlossLike; readonly vi: GlossLike };
  readonly chars: readonly string[];
  readonly audio: string | null;
  readonly syllableAudio: readonly string[];
  readonly lessonId: string;
}

export interface LessonLike {
  readonly id: string;
  readonly stage: 'foundation' | 'hsk1';
  readonly order: number;
  readonly wordIds: readonly string[];
  readonly unitId?: string | undefined;
}

export interface CharacterLike {
  readonly char: string;
}

export interface FoundationUnitLike {
  readonly id: string;
  readonly kind: string;
}

/** The content lookups the storage services need. src/db/content.ts adapts src/content. */
export interface ContentIndex {
  readonly contentVersion: string;
  readonly words: readonly WordLike[];
  /** Sorted by `order`. */
  readonly lessons: readonly LessonLike[];
  readonly characters: readonly CharacterLike[];
  readonly units: readonly FoundationUnitLike[];
  word(id: string): WordLike | undefined;
  lesson(id: string): LessonLike | undefined;
}

/** Ids that exist in the current content; used to drop stale records on import. */
export interface KnownContentIds {
  readonly wordIds: ReadonlySet<string>;
  readonly lessonIds: ReadonlySet<string>;
  readonly chars: ReadonlySet<string>;
  readonly unitIds: ReadonlySet<string>;
}
