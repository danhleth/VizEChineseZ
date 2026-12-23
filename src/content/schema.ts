// Zod schemas and inferred types for all generated content (data-model.md › Content,
// contracts/content-schema.md). Shared by the build pipeline (scripts/content/) and the app.
// Owner: content engineer (Track B). Names exported here are a stable interface — do not rename.

import { z } from 'zod';

// ── Shared ──────────────────────────────────────────────────────────────────────────────────

/** Where a piece of text came from. "mt" = machine-translated and MUST be marked to the learner. */
export const ProvenanceSchema = z.enum(['source', 'mt', 'authored']);
export type Provenance = z.infer<typeof ProvenanceSchema>;

/** A pair of English and Vietnamese strings. */
export const BilingualSchema = z.object({
  en: z.string().min(1),
  vi: z.string().min(1),
});
export type Bilingual = z.infer<typeof BilingualSchema>;

/** Team-written bilingual text (lesson notes, foundation explanations). */
export const AuthoredTextSchema = BilingualSchema.extend({
  provenance: z.literal('authored'),
});
export type AuthoredText = z.infer<typeof AuthoredTextSchema>;

/** `YYYY.MM.DD-n` */
export const ContentVersionSchema = z.string().regex(/^\d{4}\.\d{2}\.\d{2}-\d+$/);
export type ContentVersion = z.infer<typeof ContentVersionSchema>;

// ── Word ────────────────────────────────────────────────────────────────────────────────────

export const GlossSchema = z.object({
  /** 1–3 short senses. */
  text: z.array(z.string().min(1)).min(1).max(3),
  provenance: ProvenanceSchema,
  /** Id of an entry in credits.json. */
  sourceId: z.string().min(1),
});
export type Gloss = z.infer<typeof GlossSchema>;

export const ExampleSchema = z.object({
  zh: z.string().min(1),
  pinyin: z.string().min(1),
  en: z.string().min(1).nullable(),
  vi: z.string().min(1).nullable(),
  provenance: ProvenanceSchema,
  sourceId: z.string().min(1),
  /** Source sentence id (Tatoeba sentence number of the Mandarin sentence), for attribution. */
  ref: z.string().min(1),
});
export type Example = z.infer<typeof ExampleSchema>;

export const ToneSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]);
export type Tone = z.infer<typeof ToneSchema>;

/** One spoken syllable of a word, aligned to the character(s) it covers. */
export const SyllableSchema = z.object({
  /** Tone-marked syllable as taught, lower-case (e.g. `xiè`, `xie`, `nǎr`). */
  text: z.string().min(1),
  /** 1–4, or 5 for the neutral tone. */
  tone: ToneSchema,
  /** The character(s) this syllable covers: one, or two for erhua (`哪儿`). */
  chars: z.string().min(1),
});
export type Syllable = z.infer<typeof SyllableSchema>;

export const WordSchema = z.object({
  /** `w-` + simplified hanzi, e.g. `w-爱`. Stable, never renumbered. */
  id: z.string().regex(/^w-.+$/),
  hanzi: z.string().min(1),
  /** Tone marks, as taught (e.g. `bú kèqi`). */
  pinyin: z.string().min(1),
  /** Tone numbers (`bu2 ke4 qi5`). */
  pinyinNumeric: z.string().min(1),
  /** Lower-case, no tones, no spaces — for search. */
  pinyinPlain: z.string().regex(/^[a-zü]+$/),
  /** Per-syllable alignment; the `chars` concatenated equal `hanzi`. */
  syllables: z.array(SyllableSchema).min(1),
  gloss: z.object({ en: GlossSchema, vi: GlossSchema }),
  pos: z.array(z.string()),
  hsk: z.number().int().min(1),
  chars: z.array(z.string().length(1)).min(1),
  /** Path of the recorded MP3 (e.g. `/audio/words/爱.mp3`), or null → fallback chain. */
  audio: z.string().startsWith('/audio/').nullable(),
  /** Per-syllable recordings in order, for fallback playback. */
  syllableAudio: z.array(z.string().startsWith('/audio/')),
  examples: z.array(ExampleSchema).max(2),
  lessonId: z.string().min(1),
});
export type Word = z.infer<typeof WordSchema>;

export const WordsFileSchema = z.object({
  contentVersion: ContentVersionSchema,
  words: z.array(
    WordSchema.refine((w) => w.syllables.map((s) => s.chars).join('') === w.hanzi, {
      message: 'syllables[].chars must concatenate to hanzi',
    }),
  ),
});
export type WordsFile = z.infer<typeof WordsFileSchema>;

// ── Character ───────────────────────────────────────────────────────────────────────────────

export const EtymologySchema = z.object({
  /** e.g. "ideographic", "pictographic", "pictophonetic" (Make Me a Hanzi). */
  type: z.string().min(1),
  hint: z.string().nullable(),
  semantic: z.string().nullable(),
  phonetic: z.string().nullable(),
});
export type Etymology = z.infer<typeof EtymologySchema>;

export const CharacterSchema = z.object({
  char: z.string().length(1),
  /** Path under `/hanzi/` (e.g. `/hanzi/爱.json`), null if no stroke data exists. */
  strokeData: z.string().startsWith('/hanzi/').nullable(),
  strokeCount: z.number().int().positive().nullable(),
  radical: z.string().nullable(),
  /** Ideographic description sequence. */
  decomposition: z.string().nullable(),
  etymology: EtymologySchema.nullable(),
  /** Word ids using this character. */
  words: z.array(z.string()).min(1),
});
export type Character = z.infer<typeof CharacterSchema>;

export const CharactersFileSchema = z.object({
  characters: z.array(CharacterSchema),
});
export type CharactersFile = z.infer<typeof CharactersFileSchema>;

// ── Lesson ──────────────────────────────────────────────────────────────────────────────────

export const LessonStageSchema = z.enum(['foundation', 'hsk1']);
export type LessonStage = z.infer<typeof LessonStageSchema>;

export const LessonSchema = z.object({
  id: z.string().min(1),
  stage: LessonStageSchema,
  /** Contiguous from 1; foundation lessons first. */
  order: z.number().int().positive(),
  title: BilingualSchema,
  theme: z.string().min(1),
  /** Vocabulary lessons: 5–8 word ids. Foundation lessons: empty. */
  wordIds: z.array(z.string()),
  /** Foundation lessons: the FoundationUnit they present. */
  unitId: z.string().optional(),
  note: AuthoredTextSchema.optional(),
});
export type Lesson = z.infer<typeof LessonSchema>;

export const LessonsFileSchema = z.object({
  lessons: z.array(LessonSchema),
});
export type LessonsFile = z.infer<typeof LessonsFileSchema>;

// ── Pinyin foundation ───────────────────────────────────────────────────────────────────────

export const SoundKindSchema = z.enum(['initial', 'final', 'tone', 'syllable']);
export type SoundKind = z.infer<typeof SoundKindSchema>;

export const SoundUnitSchema = z.object({
  id: z.string().min(1),
  kind: SoundKindSchema,
  /** What is being taught: `zh`, `ang`, `3rd tone`, `mǎ` … */
  label: z.string().min(1),
  /** The syllable actually heard in the recording, with tone marks (e.g. `zhī`). */
  pinyin: z.string().min(1),
  /** Path of the recording, e.g. `/audio/syllables/zhi1.mp3`. */
  audio: z.string().startsWith('/audio/'),
  hint: BilingualSchema.optional(),
});
export type SoundUnit = z.infer<typeof SoundUnitSchema>;

/** One drill question: play `target`, learner picks it among target + distractors (SoundUnit ids). */
export const DrillItemSchema = z.object({
  id: z.string().min(1),
  target: z.string().min(1),
  distractors: z.array(z.string().min(1)).min(1),
});
export type DrillItem = z.infer<typeof DrillItemSchema>;

export const FoundationKindSchema = z.enum([
  'initials',
  'finals',
  'tones',
  'tone-drill',
  'syllable-drill',
]);
export type FoundationKind = z.infer<typeof FoundationKindSchema>;

export const FoundationUnitSchema = z.object({
  id: z.string().min(1),
  kind: FoundationKindSchema,
  title: BilingualSchema,
  body: AuthoredTextSchema,
  /** SoundUnit ids presented in this unit, in teaching order. */
  soundIds: z.array(z.string().min(1)),
  drillPool: z.array(DrillItemSchema).optional(),
});
export type FoundationUnit = z.infer<typeof FoundationUnitSchema>;

export const FoundationFileSchema = z.object({
  units: z.array(FoundationUnitSchema),
  sounds: z.array(SoundUnitSchema),
});
export type FoundationFile = z.infer<typeof FoundationFileSchema>;

// ── Credits ─────────────────────────────────────────────────────────────────────────────────

export const SourceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** Project home page; null only for content written by the EChineseZ team itself. */
  url: z.string().url().nullable(),
  license: z.string().min(1),
  licenseUrl: z.string().url(),
  attribution: z.string().min(1),
  usedFor: BilingualSchema,
  /** True when the shipped data is an extract or transformation of the upstream data. */
  modified: z.boolean(),
});
export type Source = z.infer<typeof SourceSchema>;

export const CreditsFileSchema = z.object({
  sources: z.array(SourceSchema),
});
export type CreditsFile = z.infer<typeof CreditsFileSchema>;

// ── Coverage report (backs SC-003, SC-004) ──────────────────────────────────────────────────

const ProvenanceCountsSchema = z.object({
  source: z.number().int().nonnegative(),
  mt: z.number().int().nonnegative(),
  authored: z.number().int().nonnegative(),
});

export const CoverageSchema = z.object({
  contentVersion: ContentVersionSchema,
  /** sha256 of the generated content + shipped assets; a new hash gets a new contentVersion. */
  contentHash: z.string().regex(/^[0-9a-f]{64}$/),
  words: z.object({
    total: z.number().int().nonnegative(),
    inLessons: z.number().int().nonnegative(),
    withRecordedAudio: z.number().int().nonnegative(),
    withFallbackAudioOnly: z.number().int().nonnegative(),
    fallbackWords: z.array(z.string()),
    withAtLeastOneExample: z.number().int().nonnegative(),
  }),
  characters: z.object({
    total: z.number().int().nonnegative(),
    withStrokeData: z.number().int().nonnegative(),
    withoutStrokeData: z.array(z.string()),
    strokeDataPercent: z.number().nonnegative(),
  }),
  examples: z.object({
    total: z.number().int().nonnegative(),
    withEn: z.number().int().nonnegative(),
    withVi: z.number().int().nonnegative(),
    withBoth: z.number().int().nonnegative(),
  }),
  glosses: z.object({
    en: ProvenanceCountsSchema,
    vi: ProvenanceCountsSchema,
  }),
  assets: z.object({
    audioFiles: z.number().int().nonnegative(),
    audioBytes: z.number().int().nonnegative(),
    hanziFiles: z.number().int().nonnegative(),
    hanziBytes: z.number().int().nonnegative(),
    totalBytes: z.number().int().nonnegative(),
    budgetBytes: z.number().int().positive(),
  }),
});
export type Coverage = z.infer<typeof CoverageSchema>;
