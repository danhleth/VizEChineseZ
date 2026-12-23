// What the character screen derives from the course content (no learner state here):
// its readings, what it is built from, and the course words that use it.

import { getCharacter, getWord, getWordByHanzi, type Character, type Gloss, type Syllable, type Word } from '@/content';

/** Ideographic description characters (⿰ ⿱ … ⿻) and the "unknown component" marks. */
const STRUCTURE = /[\u2FF0-\u2FFF？?]/u;

export type ComponentRole = 'radical' | 'meaning' | 'sound' | 'part';

export interface ComponentInfo {
  hanzi: string;
  role: ComponentRole;
  /** The component is itself a course character: link to its page. */
  inCourse: boolean;
  /** Gloss of the component when it is a one-character course word. */
  gloss: { en: Gloss; vi: Gloss } | null;
  /** English meaning from the etymology (the meaning part of a pictophonetic character). */
  sourceMeaning: string | null;
}

export interface BuiltFrom {
  components: ComponentInfo[];
  /** The character is its own radical (一, 人, 八…). */
  isRadical: boolean;
  /** Source memory hint (Make Me a Hanzi; English only). */
  hint: string | null;
  /** The hint is the meaning of this component (pictophonetic characters: 谢 → 讠 "speech"). */
  hintMeans: string | null;
}

/**
 * Radical and components: the parts named in the decomposition (in writing order), with the
 * radical first and marked. The etymology marks pictophonetic parts as meaning or sound.
 */
export function builtFrom(c: Character): BuiltFrom {
  const parts = [...(c.decomposition ?? '')].filter((ch) => !STRUCTURE.test(ch) && ch !== c.char && ch.trim() !== '');
  const unique = [...new Set(parts)];
  const radical = c.radical && c.radical !== c.char ? c.radical : null;
  const ordered = radical ? [radical, ...unique.filter((p) => p !== radical)] : unique;
  const roleOf = (hanzi: string): ComponentRole => {
    if (hanzi === radical) return 'radical';
    if (c.etymology?.semantic === hanzi) return 'meaning';
    if (c.etymology?.phonetic === hanzi) return 'sound';
    return 'part';
  };
  const hint = c.etymology?.hint?.replace(/\s+/g, ' ').trim() || null;
  // For a pictophonetic character the source's hint is the meaning of its semantic part.
  const semantic = c.etymology?.type === 'pictophonetic' ? (c.etymology.semantic ?? null) : null;
  const hintMeans = hint && semantic && ordered.includes(semantic) ? semantic : null;
  const components = ordered.map((hanzi) => {
    const word = getWordByHanzi(hanzi);
    return {
      hanzi,
      role: roleOf(hanzi),
      inCourse: getCharacter(hanzi) !== undefined,
      gloss: word ? word.gloss : null,
      sourceMeaning: hanzi === hintMeans ? hint : null,
    };
  });
  return { components, isRadical: c.radical === c.char, hint, hintMeans };
}

/**
 * How the character is read in the course words that use it, without duplicates. A neutral-tone
 * reading (谢谢 xiè·xie) is dropped when the character also has a toned one.
 */
export function readingsOf(c: Character, words: readonly Word[]): Syllable[] {
  const seen = new Map<string, Syllable>();
  for (const w of words) {
    for (const s of w.syllables) {
      if (s.chars === c.char && !seen.has(s.text)) seen.set(s.text, { ...s });
    }
  }
  const all = [...seen.values()];
  const toned = all.filter((s) => s.tone !== 5);
  return toned.length > 0 ? toned : all;
}

/** The course words that use the character, in course order. */
export function wordsUsing(c: Character): Word[] {
  return c.words.map((id) => getWord(id)).filter((w): w is Word => w !== undefined);
}

/** The route parameter must be exactly one character of the course. */
export function characterFromParam(param: string | undefined): Character | undefined {
  if (!param || [...param].length !== 1) return undefined;
  return getCharacter(param);
}
