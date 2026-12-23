// T018 — Attach up to two graded example sentences to each word in src/content/words.json.
//
// Source: Tatoeba per-language exports (.cache/tatoeba): Mandarin sentences, their direct links
// to English and Vietnamese sentences, and those sentences' text. Only direct translations are
// used (no pivot through English, no machine translation); en or vi may be null.
//
// A sentence is kept when:
//   • it is simplified — it contains no character that only ever appears in CC-CEDICT/CVDICT
//     traditional headwords (Tatoeba mixes scripts);
//   • every word token is HSK 1, an allow-listed name/compound, or a numeral (tokenizeSentence);
//   • it has at least one translation, is 3–16 characters long, and is not excluded in overrides.
// Ranking per word: words all taught by that word's lesson first, then en+vi, then vi, then
// shorter, then lower Tatoeba id. Pinyin comes from the HSK 1 word list (as taught) and CVDICT
// for compounds; tone changes of 一 come from pinyin-pro, of 不 from the standard rule.

import { createReadStream, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { pinyin as pinyinPro } from 'pinyin-pro';
import type { Example, Lesson, Word } from '@/content/schema';
import {
  CONTENT_OUT,
  bunzip,
  cachePath,
  fail,
  loadOverrides,
  loadSentenceFilter,
  numericToMarked,
  readJson,
  toneOf,
  tokenizeSentence,
  TITLES,
  unlistedSurnameIndex,
  writeJson,
  type SentenceToken,
} from './lib';

const wordsFile = readJson<{ contentVersion: string; words: Word[] }>(join(CONTENT_OUT, 'words.json'));
const lessons = readJson<{ lessons: Lesson[] }>(join(CONTENT_OUT, 'lessons.json')).lessons;
const overrides = loadOverrides();
const filter = loadSentenceFilter();
const words = wordsFile.words;
const byHanzi = new Map(words.map((w) => [w.hanzi, w]));
const hsk = new Set(byHanzi.keys());
const lessonOrder = new Map(lessons.map((l) => [l.id, l.order]));

// ── Dictionaries: CVDICT for traditional-only characters and compound pinyin ─────────────────

const simpChars = new Set<string>();
const tradChars = new Set<string>();
const cvPinyin = new Map<string, string>();
for (const line of readFileSync(cachePath('cvdict', 'CVDICT.u8'), 'utf8').split('\n')) {
  const m = /^(\S+) (\S+) \[([^\]]*)\]/.exec(line);
  if (!m || line.startsWith('#')) continue;
  const [, trad, simp, pin] = m as unknown as [string, string, string, string];
  for (const c of simp) simpChars.add(c);
  for (const c of trad) tradChars.add(c);
  if (!cvPinyin.has(simp)) cvPinyin.set(simp, pin);
}
const traditionalOnly = new Set([...tradChars].filter((c) => !simpChars.has(c)));

// ── Tatoeba ─────────────────────────────────────────────────────────────────────────────────

const tsv = (path: string) => readFileSync(bunzip(cachePath('tatoeba', `${path}.bz2`)), 'utf8').split('\n');
const links = (file: string) => {
  const map = new Map<string, string[]>();
  for (const line of tsv(file)) {
    const [a, b] = line.split('\t');
    if (a && b) map.set(a, [...(map.get(a) ?? []), b]);
  }
  return map;
};
const toEng = links('cmn-eng_links.tsv');
const toVie = links('cmn-vie_links.tsv');

interface Candidate {
  id: string;
  zh: string;
  tokens: SentenceToken[];
  engIds: string[];
  vieIds: string[];
}
const excluded = overrides.examples.exclude;
/**
 * Chinese text is written with full-width punctuation and no spaces: Tatoeba sometimes has a
 * half-width "?" or spaces around Arabic numerals (我怎么回家? → 我怎么回家？; 2010 年 → 2010年).
 */
const HALF_TO_FULL: Record<string, string> = { '?': '？', '!': '！', ',': '，', ';': '；', ':': '：', '(': '（', ')': '）' };
function normaliseZh(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/\s+/gu, '')
    .replace(/[?!,;:()]/g, (c) => HALF_TO_FULL[c] as string)
    .replace(/(?<=\p{Script=Han})\.$/u, '。');
}
const candidates: Candidate[] = [];
let surnameSkipped = 0;
for (const line of tsv('cmn_sentences.tsv')) {
  const [id, , raw] = line.split('\t');
  if (!id || !raw) continue;
  const zh = normaliseZh(raw);
  const engIds = toEng.get(id) ?? [];
  const vieIds = toVie.get(id) ?? [];
  if (engIds.length + vieIds.length === 0 || excluded[id]) continue;
  const length = [...zh.replace(/[\s，。？！、：；“”‘’…—（）,.?!]/gu, '')].length;
  if (length < 3 || length > 16) continue;
  if ([...zh].some((c) => traditionalOnly.has(c))) continue;
  // A model sentence ends like one (。？！); Tatoeba has some without final punctuation.
  if (!/[。？！?!…]$/u.test(zh)) continue;
  const tokens = tokenizeSentence(zh, hsk, filter);
  if (!tokens) continue;
  // A surname before 先生/小姐/老师 must be written with a capital (Qián xiānsheng); an HSK word used
  // as a surname that is not listed in sentence-filter.json › surnames would get the word's lower-case
  // pinyin, so such sentences are skipped.
  if (unlistedSurnameIndex(tokens, filter) >= 0) {
    surnameSkipped += 1;
    continue;
  }
  candidates.push({ id, zh, tokens, engIds, vieIds });
}

// Translation text, streamed (eng_sentences is ~100 MB): only the ids we need.
async function sentenceText(file: string, wanted: Set<string>): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const rl = createInterface({ input: createReadStream(bunzip(cachePath('tatoeba', `${file}.bz2`))) });
  for await (const line of rl) {
    const tab = line.indexOf('\t');
    const id = line.slice(0, tab);
    if (wanted.has(id)) out.set(id, (line.split('\t')[2] ?? '').trim().normalize('NFC'));
  }
  return out;
}
const engText = await sentenceText('eng_sentences.tsv', new Set(candidates.flatMap((c) => c.engIds)));
const vieText = await sentenceText('vie_sentences.tsv', new Set(candidates.flatMap((c) => c.vieIds)));
const pickTranslation = (ids: string[], texts: Map<string, string>): string | null => {
  const available = ids.filter((i) => texts.get(i)).sort((a, b) => Number(a) - Number(b));
  return available.length > 0 ? (texts.get(available[0] as string) as string) : null;
};

// ── Pinyin ──────────────────────────────────────────────────────────────────────────────────

const PUNCT_MAP: Record<string, string> = { '，': ',', '。': '.', '？': '?', '！': '!', '、': ',', '：': ':', '；': ';', '…': '…' };
const NUMERAL_WORDS = new Set([...'零一二三四五六七八九十']);
const apostrophes = (syl: string[]) =>
  syl.map((s, i) => (i > 0 && /^[aoeāáǎàōóǒòēéěè]/i.test(s) ? `'${s}` : s)).join('');
let pinyinMismatches = 0;

/**
 * Sentence pinyin. Each HSK 1 word is written as taught (its own syllables, joined as one word,
 * keeping the word's internal spaces, e.g. "bú kèqi"); words are separated by spaces, runs of
 * numerals are joined (shíbā), names take CVDICT pinyin, punctuation is attached.
 * Tone changes: 一 from pinyin-pro (context-aware), 不 → bú before a 4th tone.
 */
function sentencePinyin(c: Candidate): string {
  const pro = pinyinPro(c.zh, { type: 'array' });
  const chars = [...c.zh];
  const syl: (string | null)[] = chars.map(() => null);
  // Units to render: one per HSK word part / name / numeral / punctuation run.
  interface Unit { start: number; end: number; kind: SentenceToken['kind']; hanzi: string; groups: number[]; proper: boolean }
  const units: Unit[] = [];
  let pos = 0;
  for (const t of c.tokens) {
    if (t.kind === 'punct' || t.kind === 'numeral') {
      const len = [...t.text].length;
      units.push({ start: pos, end: pos + len, kind: t.kind, hanzi: t.text, groups: [len], proper: false });
      pos += len;
      continue;
    }
    for (const part of t.parts) {
      const len = [...part].length;
      const start = pos;
      pos += len;
      if (t.kind === 'name') {
        const p = cvPinyin.get(part);
        const parts = p ? p.split(' ').map((x) => numericToMarked(x.toLowerCase())) : pro.slice(start, pos);
        parts.forEach((x, i) => (syl[start + i] = x));
        units.push({ start, end: pos, kind: 'name', hanzi: part, groups: [len], proper: true });
        continue;
      }
      const word = byHanzi.get(part) as Word;
      // Word-internal spacing ("bú kèqi" → groups [1, 2]); erhua syllables cover 2 characters.
      let idx = 0;
      const groups = word.pinyin.split(' ').map((g) => {
        let acc = '';
        let n = 0;
        while (idx < word.syllables.length && stripMarks(acc) !== stripMarks(g)) {
          acc += (word.syllables[idx] as Word['syllables'][number]).text;
          idx += 1;
          n += 1;
        }
        return n;
      });
      let k = start;
      for (const s of word.syllables) {
        syl[k] = s.text;
        for (let extra = 1; extra < [...s.chars].length; extra++) syl[k + extra] = '';
        k += [...s.chars].length;
      }
      // A listed surname directly before a title (钱先生) is a name: capitalised, not the common word.
      const next = c.tokens[c.tokens.indexOf(t) + 1];
      const surname = t.parts.length === 1 && !!filter.surnames[part] && !!next && TITLES.has(next.parts[0] ?? '');
      if (surname) syl[start] = (filter.surnames[part] as string).toLowerCase();
      units.push({ start, end: pos, kind: 'word', hanzi: part, groups: fixGroups(groups, word), proper: surname || /^[A-Z]/.test(word.pinyin) });
    }
  }
  chars.forEach((ch, i) => {
    if (ch === '一' && ['yī', 'yí', 'yì'].includes(pro[i] ?? '')) syl[i] = pro[i] as string;
    if (ch === '不' && syl[i] === 'bù') {
      const next = syl.slice(i + 1).find((x) => x);
      if (next && toneOf(next) === 4) syl[i] = 'bú';
    }
    const ours = syl[i];
    const theirs = pro[i];
    if (ours && theirs && ours !== theirs && toneOf(theirs) !== 5 && toneOf(ours) !== 5) pinyinMismatches++;
  });
  const words: string[] = [];
  let prevNumeral = false;
  for (const u of units) {
    if (u.kind === 'punct') {
      const p = [...u.hanzi].map((ch) => PUNCT_MAP[ch] ?? ch).join('').trim();
      if (words.length > 0) words[words.length - 1] += p;
      else words.push(p);
      prevNumeral = false;
      continue;
    }
    if (u.kind === 'numeral') {
      words.push(u.hanzi);
      prevNumeral = false;
      continue;
    }
    const sylls = syl.slice(u.start, u.end).filter((x): x is string => !!x);
    const rendered: string[] = [];
    let at = 0;
    for (const n of u.groups) {
      rendered.push(apostrophes(sylls.slice(at, at + n)));
      at += n;
    }
    let text = rendered.join(' ');
    if (u.proper) text = text.charAt(0).toUpperCase() + text.slice(1);
    const isNumeral = [...u.hanzi].every((ch) => NUMERAL_WORDS.has(ch));
    // Runs of numerals form one written word (shíbā, shí'èr): apostrophe rule applied across the join.
    if (isNumeral && prevNumeral && words.length > 0) words[words.length - 1] += apostrophes(['x', ...sylls]).slice(1);
    else words.push(text);
    prevNumeral = isNumeral;
  }
  const out = words.join(' ').replace(/(^|[.?!…]\s+)([a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü])/g, (_, a: string, b: string) => a + b.toUpperCase());
  return out.trim().normalize('NFC');
}

function stripMarks(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[' ]/g, '').toLowerCase();
}

/** Groups must add up to the word's syllable count; fall back to one group. */
function fixGroups(groups: number[], word: Word): number[] {
  return groups.reduce((a, b) => a + b, 0) === word.syllables.length && groups.every((g) => g > 0)
    ? groups
    : [word.syllables.length];
}

// ── Selection ───────────────────────────────────────────────────────────────────────────────

const scored = candidates.map((c) => {
  const wordsIn = new Set(c.tokens.flatMap((t) => (t.kind === 'word' ? t.parts : [])));
  const maxLesson = Math.max(0, ...[...wordsIn].map((h) => lessonOrder.get((byHanzi.get(h) as Word).lessonId) ?? 0));
  const en = pickTranslation(c.engIds, engText);
  const vi = pickTranslation(c.vieIds, vieText);
  return { c, wordsIn, maxLesson, en, vi, length: [...c.zh].length };
});

const used = new Map<string, number>();
let attached = 0;
for (const word of words) {
  const own = lessonOrder.get(word.lessonId) ?? 0;
  const preferred = overrides.examples.prefer[word.hanzi]?.ids ?? [];
  const rank = (id: string) => (preferred.includes(id) ? preferred.indexOf(id) : preferred.length);
  const pool = scored
    .filter((s) => s.wordsIn.has(word.hanzi) && (s.en || s.vi))
    .sort(
      (a, b) =>
        rank(a.c.id) - rank(b.c.id) ||
        Number(a.maxLesson > own) - Number(b.maxLesson > own) ||
        Number(!(a.en && a.vi)) - Number(!(b.en && b.vi)) ||
        Number(!a.vi) - Number(!b.vi) ||
        (used.get(a.c.id) ?? 0) - (used.get(b.c.id) ?? 0) ||
        Math.abs(a.length - 7) - Math.abs(b.length - 7) ||
        Number(a.c.id) - Number(b.c.id),
    );
  for (const id of preferred) {
    if (!pool.some((s) => s.c.id === id)) fail(`overrides.examples.prefer.${word.hanzi}: Tatoeba ${id} is not a usable sentence containing ${word.hanzi}`);
  }
  const chosen: Example[] = [];
  const seen = new Set<string>();
  for (const s of pool) {
    if (chosen.length === 2) break;
    // Skip sentences that are only the headword, and near-duplicates differing only in
    // punctuation or spacing (Tatoeba has many).
    const bare = s.c.zh.replace(/[\s\p{P}\p{S}]/gu, '');
    if (bare === word.hanzi || seen.has(bare)) continue;
    seen.add(bare);
    chosen.push({
      zh: s.c.zh,
      pinyin: sentencePinyin(s.c),
      en: s.en,
      vi: s.vi,
      provenance: 'source',
      sourceId: 'tatoeba',
      ref: s.c.id,
    });
    used.set(s.c.id, (used.get(s.c.id) ?? 0) + 1);
  }
  word.examples = chosen;
  attached += chosen.length;
}

writeJson(join(CONTENT_OUT, 'words.json'), wordsFile);
const examples = words.flatMap((w) => w.examples);
console.log(
  `✔ examples: ${candidates.length} usable Tatoeba sentences (ICU ${process.versions.icu}); ${attached} attached; ` +
    `${words.filter((w) => w.examples.length > 0).length}/150 words have ≥1; ` +
    `en ${examples.filter((e) => e.en).length}, vi ${examples.filter((e) => e.vi).length}, both ${examples.filter((e) => e.en && e.vi).length}; ` +
    `${surnameSkipped} skipped for an unlisted surname before a title; ${pinyinMismatches} syllables differ from pinyin-pro (expected: taught readings vs. its guesses)`,
);
