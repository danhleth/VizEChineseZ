// Word search (FR-021): hanzi, pinyin with or without tone marks / tone numbers / spaces,
// English and Vietnamese meanings with diacritic-insensitive matching, plus a status filter.
// Meanings match from word starts only (no matches inside a word, except the second half of an
// English compound: "bye" → goodbye), simple English plurals find the singular, a multi-word
// query also finds a meaning it contains ("thank you" → "to thank"), and pinyin of one or two
// letters matches only from a syllable start. Input is NFKC-normalised (full-width "ＸＵＥ").

import { matchesStatusFilter, type WordStatus, type WordStatusFilter } from './cards';
import type { WordLike } from './types';

/** Lower-case, strip diacritics (tone marks, Vietnamese marks, ü→u, đ→d), collapse spaces. */
export function foldLatin(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const hanPattern = /\p{Script=Han}/u;

/** Pinyin search key: folded, no tone digits, no spaces/apostrophes/hyphens, v → u. */
export function pinyinKey(text: string): string {
  return foldLatin(text).replace(/[0-9\s'’·-]/g, '').replace(/v/g, 'u');
}

/** Toned key for exact-tone ranking: NFC, lower-case, no spaces/apostrophes. */
function tonedKey(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/[\s'’·-]/g, '');
}

function numericKey(text: string): string {
  return text.toLowerCase().replace(/[\s'’·-]/g, '').replace(/v/g, 'ü').replace(/u:/g, 'ü');
}

const hasToneMarks = (s: string) => /[\u0304\u0301\u030c\u0300]/.test(s.normalize('NFD'));

export interface SearchOptions {
  /** Status of a word (default: everything not started). */
  readonly statusOf?: (wordId: string) => WordStatus;
  readonly filter?: WordStatusFilter;
}

interface Ranked<W> {
  readonly word: W;
  readonly rank: number;
  readonly index: number;
}

/** Words of a folded gloss or query: letters and digits, split at anything else. */
function tokens(folded: string): string[] {
  return folded.split(/[^\p{L}\p{N}]+/u).filter((t) => t !== '');
}

/**
 * Does the query run along the sense's words from some word start? Every query word but the last
 * must equal a sense word; the last may be the start of one (search as you type), except where
 * `lastWhole` says it must be whole.
 */
function wordRun(sense: readonly string[], query: readonly string[], lastWhole: boolean, vocab: ReadonlySet<string>): boolean {
  const last = query.length - 1;
  for (let i = 0; i + last < sense.length; i++) {
    let ok = true;
    for (let j = 0; j <= last && ok; j++) {
      const w = sense[i + j]!;
      const q = query[j]!;
      ok = (j < last || lastWhole ? w === q : w.startsWith(q)) || compoundTail(w, q, vocab);
    }
    if (ok) return true;
  }
  return false;
}

/**
 * Is `q` the second half of the compound `w`, whose first half is itself a word of the course's
 * English meanings ("bye" in goodbye: good + bye)? "ater" in water is not (no word "w").
 */
function compoundTail(w: string, q: string, vocab: ReadonlySet<string>): boolean {
  return q.length >= 3 && w.length > q.length + 1 && w.endsWith(q) && vocab.has(w.slice(0, -q.length));
}

/**
 * Where a multi-word query contains the whole sense (minus a leading "to ") as a run of words:
 * the query word it starts at, or -1.
 */
function senseInQuery(sense: readonly string[], query: readonly string[]): number {
  const core = sense[0] === 'to' && sense.length > 1 ? sense.slice(1) : sense;
  if (query.length < 2 || core.length === 0 || core.length >= query.length) return -1;
  for (let i = 0; i + core.length <= query.length; i++) {
    if (core.every((w, j) => query[i + j] === w)) return i;
  }
  return -1;
}

/**
 * Rank of the best sense for a folded query: 3 whole sense, 3.5 whole sense minus a leading
 * "to " (English verbs), 5 a run of whole words from a word start. Matches inside a word don't
 * count. English: the last word may be a word's start ("teach" → teacher), but a one-letter query
 * must be a whole word. Vietnamese words are syllables, so "ta" must not find "tạm biệt": a
 * single-syllable query must be a whole syllable; in a longer query the last syllable may be
 * still being typed ("cam o" → cảm ơn).
 */
function glossRank(senses: readonly string[], q: string, language: 'en' | 'vi', vocab: ReadonlySet<string> = noVocab): number {
  const qTokens = tokens(q);
  if (qTokens.length === 0) return Infinity;
  const lastWhole = language === 'vi' ? qTokens.length === 1 : qTokens.length === 1 && qTokens[0]!.length === 1;
  let best = Infinity;
  for (const sense of senses) {
    const s = foldLatin(sense);
    if (s === q) return 3;
    const sTokens = tokens(s);
    if (language === 'en' && s.replace(/^to /, '') === q) best = Math.min(best, 3.5);
    else if (wordRun(sTokens, qTokens, lastWhole, language === 'en' ? vocab : noVocab)) best = Math.min(best, 5);
    else {
      // "thank you" → "to thank" (from 5.5, after meanings the query runs along); a sense found
      // nearer the start of the query ranks first (谢谢 before 你 "you").
      const at = senseInQuery(sTokens, qTokens);
      if (at >= 0) best = Math.min(best, 5.5 + Math.min(at, 4) * 0.1);
    }
  }
  return best;
}

const noVocab: ReadonlySet<string> = new Set();
const vocabCache = new WeakMap<readonly WordLike[], ReadonlySet<string>>();

/** Every word of the course's English meanings (for compound tails). */
function englishVocab(words: readonly WordLike[]): ReadonlySet<string> {
  let vocab = vocabCache.get(words);
  if (!vocab) {
    const set = new Set<string>();
    for (const w of words) for (const sense of w.gloss.en.text) for (const t of tokens(foldLatin(sense))) if (t.length >= 2) set.add(t);
    vocab = set;
    vocabCache.set(words, vocab);
  }
  return vocab;
}

/** Singular of a simple English plural ("teachers" → teacher, "classes" → class, "cities" → city). */
function englishSingulars(q: string): string[] {
  if (q.length < 4 || !/[a-z]s$/.test(q) || /ss$/.test(q)) return [];
  const out = [q.slice(0, -1)];
  if (/(s|x|z|ch|sh)es$/.test(q)) out.push(q.slice(0, -2));
  if (/[^aeiou]ies$/.test(q)) out.push(`${q.slice(0, -3)}y`);
  return out;
}

/** Folded pinyin of each syllable (from the space-separated numeric pinyin). */
function syllableKeys(word: WordLike): string[] {
  return word.pinyinNumeric.split(/\s+/).map(pinyinKey).filter((k) => k !== '');
}

/** Query letters below which pinyin must start on a syllable ("a" finds ài, not every -an). */
const SHORT_PINYIN = 3;

function rankWord(word: WordLike, raw: string, vocab: ReadonlySet<string>): number {
  const query = raw.normalize('NFKC').trim();
  let best = Infinity;
  if (hanPattern.test(query)) {
    const q = query.replace(/\s+/g, '');
    if (word.hanzi === q) best = 0;
    else if (word.hanzi.startsWith(q)) best = 1;
    else if (word.hanzi.includes(q)) best = 2;
    return best;
  }
  const qPinyin = pinyinKey(query);
  if (qPinyin.length > 0 && /^[a-z]+$/.test(qPinyin)) {
    const wPinyin = pinyinKey(word.pinyinPlain);
    if (wPinyin === qPinyin) {
      const tonedQuery = /\d/.test(query) ? numericKey(query) === numericKey(word.pinyinNumeric) : hasToneMarks(query) && tonedKey(query) === tonedKey(word.pinyin);
      best = Math.min(best, tonedQuery ? 2.5 : 3);
    } else if (wPinyin.startsWith(qPinyin)) best = Math.min(best, 4);
    else if (qPinyin.length >= SHORT_PINYIN ? wPinyin.includes(qPinyin) : startsAtSyllable(syllableKeys(word), qPinyin)) {
      best = Math.min(best, 6);
    }
  }
  const qGloss = foldLatin(query);
  if (qGloss.length > 0) {
    best = Math.min(best, glossRank(word.gloss.en.text, qGloss, 'en', vocab), glossRank(word.gloss.vi.text, qGloss, 'vi'));
    // A simple English plural finds the singular, just below the plural itself.
    for (const singular of englishSingulars(qGloss)) best = Math.min(best, glossRank(word.gloss.en.text, singular, 'en', vocab) + 0.5);
  }
  return best;
}

/** Does `q` start at one of the syllables (not the first: that is a prefix match)? */
function startsAtSyllable(syllables: readonly string[], q: string): boolean {
  let rest = syllables.join('');
  for (let i = 1; i < syllables.length; i++) {
    rest = rest.slice(syllables[i - 1]!.length);
    if (rest.startsWith(q)) return true;
  }
  return false;
}

/**
 * Words matching `query`, best matches first (ties keep course order). An empty query
 * returns every word passing the status filter, in course order.
 */
export function searchWords<W extends WordLike>(words: readonly W[], query: string, options: SearchOptions = {}): W[] {
  const filter = options.filter ?? 'all';
  const statusOf = options.statusOf ?? (() => 'not-started' as const);
  const pass = (w: W) => matchesStatusFilter(statusOf(w.id), filter);
  if (query.trim() === '') return words.filter(pass);
  const vocab = englishVocab(words);
  const ranked: Ranked<W>[] = [];
  words.forEach((word, index) => {
    if (!pass(word)) return;
    const rank = rankWord(word, query, vocab);
    if (Number.isFinite(rank)) ranked.push({ word, rank, index });
  });
  ranked.sort((a, b) => a.rank - b.rank || a.index - b.index);
  return ranked.map((r) => r.word);
}

/** Longest query (in letters or characters) that `searchWordParts` splits. */
const MAX_PARTS_QUERY = 48;

/**
 * The course words a query is made of, for a query that names something the course teaches as
 * separate words — HSK 1 lists 你 and 好 but not 你好, so 你好 / "ni hao" / "nǐhǎo" /
 * "ni3 hao3" give 你, 好 (and, for toneless pinyin, homophones such as 号 hào).
 *
 * - Hanzi: every course word written in the query, except one lying inside a longer word also
 *   found there at the same place (不客气 hides 不 and 客).
 * - Pinyin: every word used in a split of the whole query into the fewest course words' pinyin
 *   ("xiexie ni" → 谢谢 你, not 些 写 你; nothing when no split covers the query, so "zzz" or a
 *   sentence with an unknown syllable gives []).
 *   When the query carries tone marks, a split position keeps only the words whose tones match,
 *   if any do.
 *
 * Results follow the query's order; ties keep the order of `words`. Meant as a fallback when
 * `searchWords` finds nothing; the status filter applies as there.
 */
export function searchWordParts<W extends WordLike>(words: readonly W[], query: string, options: SearchOptions = {}): W[] {
  const filter = options.filter ?? 'all';
  const statusOf = options.statusOf ?? (() => 'not-started' as const);
  const pass = (w: W) => matchesStatusFilter(statusOf(w.id), filter);
  const raw = query.normalize('NFKC').trim();
  if (raw === '') return [];
  const found = hanPattern.test(raw) ? hanziParts(words, raw) : pinyinParts(words, raw);
  return found.filter(pass);
}

interface Placed<W> {
  readonly word: W;
  readonly at: number;
  readonly end: number;
  readonly index: number;
}

function ordered<W>(placed: readonly Placed<W>[]): W[] {
  const sorted = [...placed].sort((a, b) => a.at - b.at || b.end - a.end || a.index - b.index);
  const out: W[] = [];
  for (const p of sorted) if (!out.includes(p.word)) out.push(p.word);
  return out;
}

function hanziParts<W extends WordLike>(words: readonly W[], raw: string): W[] {
  const q = raw.replace(/[^\p{Script=Han}]/gu, '');
  if (q === '' || q.length > MAX_PARTS_QUERY) return [];
  const placed: Placed<W>[] = [];
  words.forEach((word, index) => {
    if (word.hanzi === '') return;
    for (let at = q.indexOf(word.hanzi); at >= 0; at = q.indexOf(word.hanzi, at + 1)) {
      placed.push({ word, at, end: at + word.hanzi.length, index });
    }
  });
  const kept = placed.filter(
    (p) => !placed.some((o) => o !== p && o.end - o.at > p.end - p.at && o.at <= p.at && o.end >= p.end),
  );
  return ordered(kept);
}

function pinyinParts<W extends WordLike>(words: readonly W[], raw: string): W[] {
  const plain = pinyinKey(raw);
  if (!/^[a-z]+$/.test(plain) || plain.length > MAX_PARTS_QUERY) return [];
  // With tone marks (no digits), the NFC toned form lines up letter for letter with `plain`.
  const toned = !/\d/.test(raw) && hasToneMarks(raw) ? tonedKey(raw).replace(/ü/g, 'u') : null;
  const alignedTone = toned !== null && toned.length === plain.length ? toned : null;

  const byKey = new Map<string, { word: W; index: number }[]>();
  words.forEach((word, index) => {
    const key = pinyinKey(word.pinyinPlain);
    if (key === '') return;
    const list = byKey.get(key);
    if (list) list.push({ word, index });
    else byKey.set(key, [{ word, index }]);
  });

  // Fewest parts from the start to each position, and from each position to the end.
  const n = plain.length;
  const keys = [...byKey.keys()];
  const fromStart = new Array<number>(n + 1).fill(Infinity);
  fromStart[0] = 0;
  for (let i = 0; i < n; i++) {
    if (fromStart[i] === Infinity) continue;
    for (const key of keys) {
      if (plain.startsWith(key, i)) fromStart[i + key.length] = Math.min(fromStart[i + key.length]!, fromStart[i]! + 1);
    }
  }
  const best = fromStart[n]!;
  if (best === Infinity) return [];
  const toEnd = new Array<number>(n + 1).fill(Infinity);
  toEnd[n] = 0;
  for (let i = n - 1; i >= 0; i--) {
    for (const key of keys) {
      if (plain.startsWith(key, i)) toEnd[i] = Math.min(toEnd[i]!, toEnd[i + key.length]! + 1);
    }
  }

  const placed: Placed<W>[] = [];
  for (let i = 0; i < n; i++) {
    if (fromStart[i] === Infinity) continue;
    for (const [key, list] of byKey) {
      const end = i + key.length;
      // Only splits with the fewest parts: "xiexie ni" is 谢谢 你, not 些 写 你.
      if (!plain.startsWith(key, i) || fromStart[i]! + 1 + toEnd[end]! !== best) continue;
      let candidates = list;
      if (alignedTone !== null) {
        const segment = alignedTone.slice(i, end);
        const exact = list.filter((c) => tonedKey(c.word.pinyin).replace(/ü/g, 'u') === segment);
        if (exact.length > 0) candidates = exact;
      }
      for (const c of candidates) placed.push({ word: c.word, at: i, end, index: c.index });
    }
  }
  return ordered(placed);
}
