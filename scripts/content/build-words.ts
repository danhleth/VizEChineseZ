// T014 — Build src/content/words.json and src/content/lessons.json from:
//   .cache/complete-hsk-vocabulary/…/old/1.json  (150 HSK 1 words, pinyin, English, CC-CEDICT based)
//   .cache/cvdict/CVDICT.u8                       (Vietnamese, machine-translated → provenance "mt")
//   content-src/overrides.json                    (reading choices and corrections, with reasons)
//   content-src/lessons.json                      (authored lesson sequence)
// Also writes content-src/review/vi-glosses.csv for the owner's review of every Vietnamese gloss.
//
// Examples are filled by build-sentences.ts and audio paths by build-audio.ts.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import type { Gloss, Lesson, Word } from '@/content/schema';
import {
  CONTENT_OUT,
  CONTENT_SRC,
  alignSyllables,
  isDeletionOf,
  cachePath,
  fail,
  loadOverrides,
  numericToMarked,
  readJson,
  stripTones,
  writeJson,
  writeText,
} from './lib';

// ── Inputs ──────────────────────────────────────────────────────────────────────────────────

const HskEntrySchema = z.object({
  simplified: z.string(),
  pos: z.array(z.string()).default([]),
  forms: z.array(
    z.object({
      traditional: z.string(),
      transcriptions: z.object({ pinyin: z.string(), numeric: z.string() }),
      meanings: z.array(z.string()),
    }),
  ),
});
type HskEntry = z.infer<typeof HskEntrySchema>;



const LessonsSrcSchema = z.object({
  $comment: z.string().optional(),
  foundation: z.array(
    z.object({
      id: z.string(),
      unitId: z.string(),
      theme: z.string(),
      title: z.object({ en: z.string(), vi: z.string() }),
    }),
  ),
  vocabulary: z.array(
    z.object({
      id: z.string(),
      theme: z.string(),
      title: z.object({ en: z.string(), vi: z.string() }),
      words: z.array(z.string()).min(5).max(8),
      note: z.object({ en: z.string(), vi: z.string() }).optional(),
    }),
  ),
});

const hsk = z
  .array(HskEntrySchema)
  .parse(readJson(cachePath('complete-hsk-vocabulary', 'wordlists/exclusive/old/1.json')));
const overrides = loadOverrides();
const lessonsSrc = LessonsSrcSchema.parse(readJson(join(CONTENT_SRC, 'lessons.json')));

if (hsk.length !== 150) fail(`HSK 1 list has ${hsk.length} entries, expected 150`);

// CVDICT: `trad simp [pin1 yin1] /sense/sense/` — indexed by "trad|numeric" (CC-CEDICT key).
const normNumeric = (p: string) => p.toLowerCase().replace(/u:/g, 'ü').replace(/v/g, 'ü').trim();
const cvdict = new Map<string, string[]>();
for (const line of readFileSync(cachePath('cvdict', 'CVDICT.u8'), 'utf8').split('\n')) {
  if (line.startsWith('#') || line.startsWith('%')) continue;
  const m = /^(\S+) (\S+) \[([^\]]*)\] \/(.*)\/\s*$/.exec(line);
  if (!m) continue;
  const [, trad, , pin, senses] = m as unknown as [string, string, string, string, string];
  cvdict.set(`${trad}|${normNumeric(pin)}`, senses.split('/'));
}

// ── Sense selection ─────────────────────────────────────────────────────────────────────────

// Senses that never describe the HSK 1 meaning (variants, surnames, classifier lists …).
const SKIP_EN = /^(variant of|old variant|surname|used in|abbr\.|also pr\.|see |CL:|\(bound form\)|\(Tw\)|\(dialect\))/i;
const SKIP_VI = /^(biến thể|họ \[|dùng trong|viết tắt|cũng đọc là|xem |LT:|lượng từ:|\(hình thức kết hợp\)|\(dạng kết hợp\)|\(Đài Loan\)|\(phương ngữ\)|\(tiếng Đài Loan\)|tiếng Đài Loan)/i;

/**
 * Mechanical clean-up only: drops classifier annotations such as "(LT:棵[ke1])" / "(CL:個|个[ge4])"
 * that CC-CEDICT-format entries embed in a sense. Meaning is untouched, so provenance is kept.
 */
function cleanSense(sense: string): string {
  return sense.replace(/\s*\((?:LT|CL):[^)]*\)/g, '').trim();
}

/** All verbatim senses of an entry: each "/" sense and each of its "; " parts. */
function senseUnits(senses: string[]): string[] {
  const out: string[] = [];
  for (const s of senses) {
    out.push(s.trim());
    for (const part of s.split('; ')) out.push(part.trim());
  }
  return out.filter((s) => s.length > 0);
}

/** Default pick: the "; " parts of the first usable sense, topped up from the next ones, max 3. */
function autoPick(senses: string[], skip: RegExp): string[] {
  const picked: string[] = [];
  for (const sense of senses) {
    if (skip.test(sense.trim())) continue;
    for (const part of sense.split('; ')) {
      const p = part.trim();
      if (p && !skip.test(p) && !picked.includes(p) && picked.length < 3) picked.push(p);
    }
    if (picked.length >= 2) break;
  }
  return picked;
}

function glossFor(
  lang: 'en' | 'vi',
  hanzi: string,
  senses: string[],
  sourceProvenance: 'source' | 'mt',
  sourceId: string,
): Gloss {
  senses = senses.map(cleanSense);
  const o = overrides.words[hanzi]?.[lang];
  if (o && 'select' in o) {
    const units = senseUnits(senses);
    for (const s of o.select) {
      if (!units.includes(s)) fail(`overrides.words.${hanzi}.${lang}.select: "${s}" is not a verbatim sense of the source entry`);
    }
    return { text: o.select, provenance: sourceProvenance, sourceId };
  }
  if (o && 'trim' in o) {
    for (const t of o.trim) {
      if (!senses.some((sense) => isDeletionOf(t, sense))) {
        fail(`overrides.words.${hanzi}.${lang}.trim: "${t}" is not a deletion-only shortening of a source sense`);
      }
    }
    // Provenance rule: produced from the dataset entry by deletion only (whole senses, or words and
    // annotations inside a sense), with nothing added or reordered → the dataset's provenance.
    return { text: o.trim, provenance: sourceProvenance, sourceId };
  }
  if (o && 'text' in o) {
    // Team wording. If it is in fact deletion-only it must be a `trim`, so the label cannot drift.
    if (o.text.every((t) => senses.some((sense) => isDeletionOf(t, sense)))) {
      fail(`overrides.words.${hanzi}.${lang}.text: every sense is a deletion-only shortening of the source — use "trim" (keeps ${sourceProvenance})`);
    }
    return { text: o.text, provenance: 'authored', sourceId: 'echinesez-team' };
  }
  const text = autoPick(senses, lang === 'en' ? SKIP_EN : SKIP_VI);
  if (text.length === 0) fail(`${hanzi}: no usable ${lang} sense in source — add an override`);
  const units = senseUnits(senses);
  for (const t of text) if (!units.includes(t)) fail(`${hanzi}.${lang}: auto-picked "${t}" is not a verbatim source sense`);
  return { text, provenance: sourceProvenance, sourceId };
}

// ── Pinyin ──────────────────────────────────────────────────────────────────────────────────

/** Joins syllables into one written word (Hanyu Pinyin orthography), with ' before a/o/e. */
function joinSyllables(marked: string[]): string {
  return marked
    .map((s, i) => (i > 0 && /^[aoeāáǎàōóǒòēéěè]/i.test(s) ? `'${s}` : s))
    .join('');
}

// ── Build ───────────────────────────────────────────────────────────────────────────────────

const lessonOf = new Map<string, string>();
for (const lesson of lessonsSrc.vocabulary) {
  for (const hanzi of lesson.words) {
    if (lessonOf.has(hanzi)) fail(`lessons.json: ${hanzi} is in ${lessonOf.get(hanzi)} and ${lesson.id}`);
    lessonOf.set(hanzi, lesson.id);
  }
}

function chooseForm(entry: HskEntry): HskEntry['forms'][number] {
  const choice = overrides.forms[entry.simplified];
  if (entry.forms.length === 1 && !choice) return entry.forms[0] as HskEntry['forms'][number];
  if (!choice) {
    fail(
      `${entry.simplified} has ${entry.forms.length} readings (${entry.forms
        .map((f) => `${f.traditional} ${f.transcriptions.numeric}`)
        .join(', ')}) — choose one in overrides.forms`,
    );
  }
  const form = entry.forms.find(
    (f) => f.transcriptions.numeric === choice.numeric && f.traditional === choice.traditional,
  );
  if (!form) fail(`overrides.forms.${entry.simplified}: no form ${choice.traditional} ${choice.numeric}`);
  return form;
}

const words: Word[] = [];
const reviewRows: string[][] = [];
const sourceUnits: Record<string, { en: string[]; vi: string[] }> = {};
const usedOverrides = new Set<string>();

for (const entry of hsk) {
  const hanzi = entry.simplified;
  const form = chooseForm(entry);
  if (overrides.forms[hanzi]) usedOverrides.add(`forms.${hanzi}`);
  const lessonId = lessonOf.get(hanzi);
  if (!lessonId) fail(`${hanzi} is not in any lesson in content-src/lessons.json`);

  const pinyinOverride = overrides.words[hanzi]?.pinyin;
  const numeric = pinyinOverride?.pinyinNumeric ?? form.transcriptions.numeric;
  const syllables = numeric.split(/\s+/);
  const marked = syllables.map((s) => {
    const m = numericToMarked(s);
    return /^[A-Z]/.test(s) ? m.charAt(0).toUpperCase() + m.slice(1) : m;
  });
  // Cross-check our tone-mark conversion against the source's own tone-mark pinyin.
  const sourceMarked = form.transcriptions.pinyin.split(/\s+/);
  if (!pinyinOverride && marked.join(' ') !== sourceMarked.join(' ')) {
    fail(`${hanzi}: numeric ${numeric} → "${marked.join(' ')}" but source says "${form.transcriptions.pinyin}"`);
  }
  const pinyin = pinyinOverride?.pinyin ?? joinSyllables(marked);
  const pinyinPlain = stripTones(pinyin).toLowerCase().replace(/[^a-zü]/g, '');

  const vi = cvdict.get(`${form.traditional}|${normNumeric(form.transcriptions.numeric)}`);
  if (!vi) fail(`${hanzi}: no CVDICT entry for ${form.traditional} [${form.transcriptions.numeric}]`);

  const word: Word = {
    id: `w-${hanzi}`,
    hanzi,
    pinyin,
    pinyinNumeric: numeric.toLowerCase(),
    pinyinPlain,
    syllables: alignSyllables(hanzi, syllables),
    gloss: {
      en: glossFor('en', hanzi, form.meanings, 'source', 'complete-hsk-vocabulary'),
      vi: glossFor('vi', hanzi, vi, 'mt', 'cvdict'),
    },
    pos: entry.pos,
    hsk: 1,
    chars: [...hanzi],
    audio: null,
    syllableAudio: [],
    examples: [],
    lessonId,
  };
  for (const k of ['pinyin', 'en', 'vi'] as const) if (overrides.words[hanzi]?.[k]) usedOverrides.add(`words.${hanzi}.${k}`);
  words.push(word);
  sourceUnits[hanzi] = { en: senseUnits(form.meanings.map(cleanSense)), vi: senseUnits(vi.map(cleanSense)) };
  reviewRows.push([
    hanzi,
    pinyin,
    word.gloss.en.text.join('; '),
    word.gloss.vi.text.join('; '),
    word.gloss.vi.provenance,
    vi.join(' / '),
  ]);
}

for (const hanzi of Object.keys(overrides.words)) {
  if (!words.some((w) => w.hanzi === hanzi)) fail(`overrides.words.${hanzi}: not an HSK 1 word`);
}
for (const hanzi of lessonOf.keys()) {
  if (!words.some((w) => w.hanzi === hanzi)) fail(`lessons.json: ${hanzi} is not an HSK 1 word`);
}

// Keep examples/audio from a previous run so the step can be re-run alone without losing data.
const previousPath = join(CONTENT_OUT, 'words.json');
const previous = existsSync(previousPath)
  ? (readJson<{ contentVersion: string; words: Word[] }>(previousPath))
  : { contentVersion: '0000.00.00-0', words: [] };
for (const w of words) {
  const old = previous.words.find((p) => p.id === w.id);
  if (old) {
    w.examples = old.examples;
    w.audio = old.audio;
    w.syllableAudio = old.syllableAudio;
  }
}
writeJson(previousPath, { contentVersion: previous.contentVersion, words });

// Lessons: foundation first, then vocabulary, order contiguous from 1.
const lessons: Lesson[] = [];
for (const f of lessonsSrc.foundation) {
  lessons.push({ id: f.id, stage: 'foundation', order: lessons.length + 1, title: f.title, theme: f.theme, wordIds: [], unitId: f.unitId });
}
for (const l of lessonsSrc.vocabulary) {
  const lesson: Lesson = {
    id: l.id,
    stage: 'hsk1',
    order: lessons.length + 1,
    title: l.title,
    theme: l.theme,
    wordIds: l.words.map((h) => `w-${h}`),
  };
  if (l.note) lesson.note = { ...l.note, provenance: 'authored' };
  lessons.push(lesson);
}
writeJson(join(CONTENT_OUT, 'lessons.json'), { lessons });

// Every verbatim source sense per word, so validate can check the provenance rule without the cache.
writeJson(join(CONTENT_SRC, 'review/gloss-sources.json'), {
  $comment: 'Generated by build-words.ts: the verbatim senses (and their "; " parts) of the source entry each gloss was taken from. A gloss marked source/mt must use only these; validate.ts checks it.',
  words: sourceUnits,
});

// Review sheet for the owner (a Vietnamese reader).
const csv = (cells: string[]) => cells.map((c) => `"${c.replace(/"/g, '""')}"`).join(',');
writeText(
  join(CONTENT_SRC, 'review/vi-glosses.csv'),
  `${[
    csv(['hanzi', 'pinyin', 'english', 'vietnamese', 'provenance', 'cvdict_full_entry']),
    ...reviewRows.map(csv),
  ].join('\n')}\n`,
);

console.log(
  `✔ words.json: ${words.length} words; lessons.json: ${lessons.length} lessons; ${usedOverrides.size} overrides applied`,
);
