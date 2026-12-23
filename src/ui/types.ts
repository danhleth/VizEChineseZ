// Structural prop types for the design system. They mirror data-model.md so real content from
// src/content drops straight in, but they are declared here (not imported) so src/ui never
// depends on the content or database layers. A content `Word` is assignable to `WordLike`.

/** A language the learner can read meanings in, and the interface language. */
export type GlossLanguage = 'en' | 'vi';

/** 1–4 = the four Mandarin tones, 5 = neutral tone. */
export type Tone = 1 | 2 | 3 | 4 | 5;

export type Provenance = 'source' | 'mt' | 'authored';

/** One spoken syllable: tone-marked text, tone number and the character(s) it covers.
 *  `chars` is one character, or more for erhua (哪儿 → { text: 'nǎr', tone: 3, chars: '哪儿' }). */
export interface Syllable {
  text: string;
  tone: number;
  chars: string;
}

/** A meaning in one language. `text` holds 1–3 senses (joined with "; ") or a single string. */
export interface GlossLike {
  text: readonly string[] | string;
  provenance?: Provenance | string;
}

/** Meanings by language. Missing or null languages are skipped. */
export type Glosses = Partial<Record<GlossLanguage, GlossLike | null | undefined>>;

/** An example sentence (data-model.md Example). */
export interface ExampleLike {
  zh: string;
  pinyin: string;
  en: string | null;
  vi: string | null;
  provenance?: Provenance | string;
}

/** The fields of a content Word that the learning components read. */
export interface WordLike {
  hanzi: string;
  pinyin: string;
  syllables: readonly Syllable[];
  gloss: Glosses;
  chars?: readonly string[];
  examples?: readonly ExampleLike[];
}

/** Hanzi Writer character data (hanzi-writer-data / public/hanzi/<char>.json). Only `strokes`
 *  is needed to draw the character. */
export interface StrokeData {
  strokes: readonly string[];
}

/** Learning status of a word (data-model.md "Rules that span entities"). */
export type WordStatus = 'not-started' | 'learning' | 'known';

/** State of an audio control. */
export type AudioStatus = 'idle' | 'playing' | 'unavailable';
