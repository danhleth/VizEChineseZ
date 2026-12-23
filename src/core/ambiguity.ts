// Words a learner could not tell apart from what a card or quiz question shows (constitution:
// never mark a defensible answer wrong).
//
// - Listening cards (audio → meaning): course words with exactly the same pronunciation —
//   same pinyin including tones, e.g. 他/她 tā, 坐/做 zuò — cannot be told apart by ear. The
//   card says how many course words share the sound and reveals all of them.
// - Characters-recall cards (meaning → hanzi): when every sense the card displays (in the
//   learner's gloss languages) is also a sense of another course word — identical prompts, or
//   a prompt contained in another word's senses (年 "year" ⊂ 岁 "years of age; year") — the
//   card adds the lesson the word was taught in and lists the other word(s) on reveal.
// - Lesson quiz: two words are confusable when they share any sense in either gloss language
//   (whatever the learner shows) or sound exactly alike; confusable words are never options of
//   the same question.
//
// Groups are computed from the content, never hard-coded.

import type { GlossLanguage, WordLike } from './types';

/** Pronunciation key: NFC, lower case, letters and tone marks only (spaces/apostrophes dropped). */
export function pronunciationKey(pinyin: string): string {
  return pinyin.normalize('NFC').toLowerCase().replace(/[^\p{L}]/gu, '');
}

/**
 * Other course words pronounced exactly like `word` (same pinyin including tones), in course
 * order. Empty when the sound is unique.
 */
export function homophonesOf<W extends WordLike>(word: WordLike, words: readonly W[]): W[] {
  const key = pronunciationKey(word.pinyin);
  return words.filter((w) => w.id !== word.id && pronunciationKey(w.pinyin) === key);
}

/** Every group of two or more exact homophones in `words`, keyed by pronunciation. */
export function homophoneGroups<W extends WordLike>(words: readonly W[]): Map<string, W[]> {
  const byKey = new Map<string, W[]>();
  for (const w of words) {
    const key = pronunciationKey(w.pinyin);
    const list = byKey.get(key);
    if (list) list.push(w);
    else byKey.set(key, [w]);
  }
  for (const [key, list] of byKey) if (list.length < 2) byKey.delete(key);
  return byKey;
}

const ORDER: readonly GlossLanguage[] = ['en', 'vi'];
const normalise = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * One sense as compared: normalised (Unicode form, case, spacing), without end punctuation and,
 * in English, without the infinitive "to " ("to like" = "like").
 */
export function senseKey(sense: string, lang: GlossLanguage): string {
  const s = normalise(sense).replace(/[\s?!.。？！]+$/u, '');
  return lang === 'en' ? s.replace(/^to /, '') : s;
}

/** The senses of `word` in `lang`, as compared (a list item holding "a; b" counts as two). */
export function senseKeys(word: WordLike, lang: GlossLanguage): Set<string> {
  const keys = new Set<string>();
  for (const item of word.gloss[lang].text) {
    for (const part of item.split(/[;；]/)) {
      const key = senseKey(part, lang);
      if (key !== '') keys.add(key);
    }
  }
  return keys;
}

/** `a` and `b` share at least one sense in `lang`. */
export function shareSense(a: WordLike, b: WordLike, lang: GlossLanguage): boolean {
  const theirs = senseKeys(b, lang);
  for (const k of senseKeys(a, lang)) if (theirs.has(k)) return true;
  return false;
}

/** `a` and `b` sound exactly alike (same pinyin including tones). */
export function sameSound(a: WordLike, b: WordLike): boolean {
  return pronunciationKey(a.pinyin) === pronunciationKey(b.pinyin);
}

/**
 * Lesson quiz: could a learner defend picking `b` for `a` (or the reverse)? True for the same
 * word, a shared sense in either gloss language (whatever languages the learner shows: the
 * quiz must hold in every gloss mode), or the same sound. `pairs` lists extra word-id pairs
 * the content declares confusable.
 */
export function confusableWords(a: WordLike, b: WordLike, pairs?: ReadonlySet<string>): boolean {
  if (a.id === b.id || a.hanzi === b.hanzi) return true;
  if (sameSound(a, b)) return true;
  if (ORDER.some((l) => shareSense(a, b, l))) return true;
  return pairs !== undefined && (pairs.has(`${a.id}|${b.id}`) || pairs.has(`${b.id}|${a.id}`));
}

/**
 * The meaning prompt exactly as the review card shows it for `languages` (one line per shown
 * language, senses joined by "; "), normalised for comparison.
 */
export function displayedMeaning(word: WordLike, languages: readonly GlossLanguage[]): string {
  return ORDER.filter((l) => languages.includes(l))
    .map((l) => `${l}:${normalise(word.gloss[l].text.join('; '))}`)
    .join('\n');
}

/**
 * Other course words that also fit `word`'s characters-recall prompt in `languages`: for every
 * displayed language, each sense the card shows is also a sense of the other word (identical
 * prompts included). In course order; empty when the prompt identifies the word uniquely.
 */
export function meaningCollisions<W extends WordLike>(word: WordLike, words: readonly W[], languages: readonly GlossLanguage[]): W[] {
  const shown = ORDER.filter((l) => languages.includes(l)).map((l) => [l, senseKeys(word, l)] as const);
  if (shown.length === 0 || shown.some(([, keys]) => keys.size === 0)) return [];
  return words.filter((w) => {
    if (w.id === word.id) return false;
    return shown.every(([l, keys]) => {
      const theirs = senseKeys(w, l);
      for (const k of keys) if (!theirs.has(k)) return false;
      return true;
    });
  });
}
