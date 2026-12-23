// T020 (part 2) — `npm run content:validate`: the seven checks of
// specs/001-beginner-hsk1-app/contracts/content-schema.md, plus the structural guarantees in its
// Files table, NFC normalisation of every string, SC-003 / SC-004 thresholds and the precache
// budget. Writes src/content/coverage.json. Exits 1 on any violation (all are listed).
//
// Needs no network and no .cache/: checks that compare against cached sources (the exact HSK 1
// list) run only when the cache is present.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { z } from 'zod';
import {
  CharactersFileSchema,
  CreditsFileSchema,
  FoundationFileSchema,
  LessonsFileSchema,
  WordsFileSchema,
  type Coverage,
  type Word,
} from '@/content/schema';
import {
  BUDGET_BYTES,
  CONTENT_OUT,
  CONTENT_SRC,
  PUBLIC,
  ROOT,
  cachePath,
  contentHash,
  loadOverrides,
  loadSentenceFilter,
  loadSources,
  isDeletionOf,
  readJson,
  stripTones,
  tokenizeSentence,
  writeJson,
} from './lib';

const errors: string[] = [];
const err = (check: string, message: string) => errors.push(`[${check}] ${message}`);

// ── Check 1: every file parses and matches its schema ──────────────────────────────────────

function load<T extends z.ZodType>(name: string, schema: T): z.infer<T> | null {
  const path = join(CONTENT_OUT, `${name}.json`);
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    err('1 schema', `${name}.json does not parse: ${(e as Error).message}`);
    return null;
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    for (const issue of result.error.issues.slice(0, 20)) {
      err('1 schema', `${name}.json ${issue.path.join('.')}: ${issue.message}`);
    }
    return null;
  }
  return result.data;
}
const wordsFile = load('words', WordsFileSchema);
const charactersFile = load('characters', CharactersFileSchema);
const lessonsFile = load('lessons', LessonsFileSchema);
const foundationFile = load('foundation', FoundationFileSchema);
const creditsFile = load('credits', CreditsFileSchema);
if (!wordsFile || !charactersFile || !lessonsFile || !foundationFile || !creditsFile) finish();

const words = wordsFile.words;
const characters = charactersFile.characters;
const lessons = lessonsFile.lessons;
const { units, sounds } = foundationFile;
const sources = creditsFile.sources;

// NFC: every string (and key) in every generated file equals its own NFC form.
function nonNfc(value: unknown, path: string, out: string[]): void {
  if (typeof value === 'string') {
    if (value !== value.normalize('NFC')) out.push(`${path} = ${JSON.stringify(value)}`);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => nonNfc(v, `${path}[${i}]`, out));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (k !== k.normalize('NFC')) out.push(`${path} key ${JSON.stringify(k)}`);
      nonNfc(v, `${path}.${k}`, out);
    }
  }
}
for (const name of ['words', 'characters', 'lessons', 'foundation', 'credits']) {
  const bad: string[] = [];
  nonNfc(JSON.parse(readFileSync(join(CONTENT_OUT, `${name}.json`), 'utf8')), name, bad);
  for (const b of bad.slice(0, 10)) err('NFC', `not NFC-normalised: ${b}`);
}

// ── Structural guarantees (contract › Files) ────────────────────────────────────────────────

if (words.length !== 150) err('words', `expected 150 words, found ${words.length}`);
const wordIds = new Set<string>();
for (const w of words) {
  if (wordIds.has(w.id)) err('words', `duplicate id ${w.id}`);
  wordIds.add(w.id);
  if (w.id !== `w-${w.hanzi}`) err('words', `${w.id}: id must be w-<hanzi>`);
  if (w.chars.join('') !== w.hanzi) err('words', `${w.id}: chars do not spell hanzi`);
  const plain = stripTones(w.pinyin).toLowerCase().replace(/[^a-zü]/g, '');
  if (plain !== w.pinyinPlain) err('words', `${w.id}: pinyinPlain ${w.pinyinPlain} ≠ ${plain}`);
  const sylPlain = w.syllables.map((s) => stripTones(s.text)).join('');
  if (sylPlain !== plain) err('words', `${w.id}: syllables ${sylPlain} do not match pinyin ${plain}`);
  if (w.syllables.length !== w.pinyinNumeric.split(' ').filter((s) => !/^r5?$/.test(s)).length) {
    err('words', `${w.id}: syllables do not match pinyinNumeric`);
  }
}
const hskListPath = cachePath('complete-hsk-vocabulary', 'wordlists/exclusive/old/1.json');
if (existsSync(hskListPath)) {
  const list = new Set(readJson<{ simplified: string }[]>(hskListPath).map((e) => e.simplified));
  for (const h of list) if (!words.some((w) => w.hanzi === h)) err('words', `HSK 1 word ${h} is missing`);
  for (const w of words) if (!list.has(w.hanzi)) err('words', `${w.hanzi} is not in the HSK 1 list`);
}

const charSet = new Set(words.flatMap((w) => w.chars));
const charMap = new Map(characters.map((c) => [c.char, c]));
if (charMap.size !== characters.length) err('characters', 'duplicate character entries');
for (const c of charSet) if (!charMap.has(c)) err('characters', `${c} is used by a word but has no entry`);
for (const c of characters) {
  if (!charSet.has(c.char)) err('characters', `${c.char} is not used by any word`);
  for (const id of c.words) if (!wordIds.has(id) || !(words.find((w) => w.id === id) as Word).chars.includes(c.char)) err('characters', `${c.char}: bad word ref ${id}`);
}

const sortedLessons = [...lessons].sort((a, b) => a.order - b.order);
sortedLessons.forEach((l, i) => {
  if (l.order !== i + 1) err('lessons', `order is not contiguous from 1 at ${l.id} (order ${l.order})`);
});
const firstVocab = sortedLessons.findIndex((l) => l.stage === 'hsk1');
if (sortedLessons.slice(firstVocab).some((l) => l.stage === 'foundation')) err('lessons', 'foundation lessons must come first');
const lessonIds = new Set(lessons.map((l) => l.id));
if (lessonIds.size !== lessons.length) err('lessons', 'duplicate lesson ids');
const placed = new Map<string, string>();
for (const l of lessons) {
  if (l.stage === 'hsk1') {
    if (l.wordIds.length < 5 || l.wordIds.length > 8) err('lessons', `${l.id} has ${l.wordIds.length} words (5–8)`);
    for (const id of l.wordIds) {
      if (!wordIds.has(id)) err('lessons', `${l.id}: unknown word ${id}`);
      if (placed.has(id)) err('lessons', `${id} is in ${placed.get(id)} and ${l.id}`);
      placed.set(id, l.id);
    }
  } else if (!l.unitId || !units.some((u) => u.id === l.unitId)) {
    err('lessons', `${l.id}: foundation lesson must reference a foundation unit`);
  }
}
for (const w of words) {
  if (placed.get(w.id) !== w.lessonId) err('lessons', `${w.id}: lessonId ${w.lessonId} but placed in ${placed.get(w.id) ?? 'no lesson'}`);
}

// Foundation: all 21 initials, all standard finals, 4 tones + neutral; references resolve.
const soundMap = new Map(sounds.map((s) => [s.id, s]));
if (soundMap.size !== sounds.length) err('foundation', 'duplicate sound ids');
const INITIALS = 'b p m f d t n l g k h j q x zh ch sh r z c s'.split(' ');
const FINALS = 'a o e i u ü ai ei ao ou er an en ang eng ong in ing ia ie iao iou ian iang iong ua uo uai uei uan uen uang ueng üe üan ün'.split(' ');
const labels = (kind: string) => new Set(sounds.filter((s) => s.kind === kind).map((s) => s.label.split(' ')[0]));
for (const i of INITIALS) if (!labels('initial').has(i)) err('foundation', `initial ${i} missing`);
for (const f of FINALS) if (!labels('final').has(f)) err('foundation', `final ${f} missing`);
if (sounds.filter((s) => s.kind === 'tone').length < 5) err('foundation', 'need 4 tones + neutral tone');
if (!labels('final').has('-i')) err('foundation', 'the apical -i of zi/zhi must be explained as its own sound');
for (const s of sounds) if ((s.kind === 'initial' || s.kind === 'final') && !(s.hint?.en && s.hint?.vi)) err('foundation', `${s.id}: needs an en + vi pronunciation hint`);
for (const u of units.filter((x) => x.kind === 'syllable-drill')) {
  for (const d of u.drillPool ?? []) {
    if (d.distractors.length < 2) err('foundation', `${u.id}/${d.id}: needs at least 2 distractors`);
    const tones = new Set([d.target, ...d.distractors].map((id) => id.slice(-1)));
    if (tones.size !== 1) err('foundation', `${u.id}/${d.id}: options must share one tone`);
  }
}
for (const u of units) {
  for (const id of u.soundIds) if (!soundMap.has(id)) err('foundation', `${u.id}: unknown sound ${id}`);
  for (const d of u.drillPool ?? []) {
    for (const id of [d.target, ...d.distractors]) if (!soundMap.has(id)) err('foundation', `${u.id}/${d.id}: unknown sound ${id}`);
    if (d.distractors.includes(d.target)) err('foundation', `${u.id}/${d.id}: target among distractors`);
  }
}
for (const k of ['tone-drill', 'syllable-drill'] as const) {
  if (!units.some((u) => u.kind === k && (u.drillPool?.length ?? 0) > 0)) err('foundation', `${k} unit with a drill pool missing`);
}

// ── Check 2: referenced files exist; no unreferenced files ──────────────────────────────────

const referenced = new Set<string>([
  ...words.flatMap((w) => [w.audio, ...w.syllableAudio]).filter((p): p is string => !!p),
  ...sounds.map((s) => s.audio),
  ...characters.map((c) => c.strokeData).filter((p): p is string => !!p),
]);
for (const p of referenced) if (!existsSync(join(PUBLIC, p))) err('2 files', `${p} is referenced but missing`);
const onDisk: string[] = [];
for (const dir of ['audio/words', 'audio/syllables', 'hanzi']) {
  const d = join(PUBLIC, dir);
  if (!existsSync(d)) continue;
  for (const f of readdirSync(d)) if (!f.startsWith('.')) onDisk.push(`/${dir}/${f}`);
}
if (existsSync(join(PUBLIC, 'audio'))) {
  for (const f of readdirSync(join(PUBLIC, 'audio'))) {
    if (!f.startsWith('.') && !['words', 'syllables'].includes(f)) onDisk.push(`/audio/${f}`);
  }
}
for (const p of onDisk) if (!referenced.has(p)) err('2 files', `${p} is not referenced by any content`);
for (const c of characters) {
  if (!c.strokeData) continue;
  const upstream = join(ROOT, 'node_modules/hanzi-writer-data', `${c.char}.json`);
  const shipped = join(PUBLIC, c.strokeData);
  if (existsSync(upstream) && existsSync(shipped) && !readFileSync(upstream).equals(readFileSync(shipped))) {
    err('2 files', `${c.strokeData} differs from hanzi-writer-data (must be byte-identical)`);
  }
}
for (const w of words) {
  if (!w.audio && w.syllableAudio.length === 0) err('2 files', `${w.id}: no recorded audio and no syllable fallback`);
}

// ── Check 3: every word has en and vi gloss with a non-empty sense and a provenance ─────────

for (const w of words) {
  for (const lang of ['en', 'vi'] as const) {
    const g = w.gloss[lang];
    if (!g || g.text.length === 0 || g.text.some((t) => !t.trim()) || !g.provenance) err('3 glosses', `${w.id}: ${lang} gloss empty or without provenance`);
  }
}

// Meaning cards and quizzes: a gloss is the whole prompt of a meaning→hanzi card and the option text
// of a quiz, so within each language no sense may belong to two words at all (case, spacing and a
// trailing "?" folded) — otherwise a defensible answer is marked wrong (QA B-1, M-7). A pair that
// must share a sense is listed, with a reason, in content-src/gloss-overlaps.json; the app never
// puts such a pair in one question. Same-sounding words (他/她) are handled by the app, not here.
const foldSense = (t: string) => t.normalize('NFC').trim().replace(/\s+/g, ' ').replace(/\s*[?？]$/u, '').toLocaleLowerCase();
const overlapAllow = (
  readJson(join(CONTENT_SRC, 'gloss-overlaps.json')) as { allow: { lang: 'en' | 'vi'; sense: string; words: string[]; reason: string }[] }
).allow;
for (const lang of ['en', 'vi'] as const) {
  const owners = new Map<string, string[]>();
  for (const w of words) {
    for (const t of new Set(w.gloss[lang].text.map(foldSense))) owners.set(t, [...(owners.get(t) ?? []), w.hanzi]);
  }
  for (const [sense, hs] of owners) {
    if (hs.length < 2) continue;
    const ok = overlapAllow.some((a) => a.lang === lang && foldSense(a.sense) === sense && hs.every((h) => a.words.includes(h)) && a.reason.trim());
    if (!ok) err('3 glosses', `${lang}: ${hs.join(' / ')} share the sense "${sense}" (resolve, or allow-list it in gloss-overlaps.json)`);
  }
}
for (const a of overlapAllow) {
  const hs = words.filter((w) => w.gloss[a.lang].text.some((t) => foldSense(t) === foldSense(a.sense))).map((w) => w.hanzi);
  if (hs.length < 2) err('3 glosses', `gloss-overlaps.json: "${a.sense}" (${a.lang}) is no longer shared — remove the entry`);
}
// Provenance rule: a gloss is source/mt when it was made from its dataset entry by deletion only
// (whole senses, or words/annotations inside a sense) — every sense is an in-order token
// subsequence of one dataset sense; it is "authored" when the team added or changed any wording.
// Checked both ways against the senses build-words.ts recorded in content-src/review/gloss-sources.json.
const glossSources = (readJson(join(CONTENT_SRC, 'review/gloss-sources.json')) as { words: Record<string, { en: string[]; vi: string[] }> }).words;
for (const w of words) {
  for (const lang of ['en', 'vi'] as const) {
    const g = w.gloss[lang];
    const units = glossSources[w.hanzi]?.[lang] ?? [];
    const fromSource = (t: string) => units.some((u) => isDeletionOf(t, u));
    if (g.provenance !== 'authored') {
      for (const t of g.text) if (!fromSource(t)) err('4 mt', `${w.id}: ${lang} sense "${t}" is not a deletion-only form of a ${g.sourceId} sense, but the gloss is marked "${g.provenance}"`);
    } else if (g.text.every(fromSource)) {
      err('4 mt', `${w.id}: ${lang} gloss is marked "authored" but every sense is deletion-only from the source — it keeps the dataset's provenance`);
    }
  }
}
// Dictionary notation and stray capitals do not belong on a card.
for (const w of words) {
  for (const lang of ['en', 'vi'] as const) {
    for (const t of w.gloss[lang].text) {
      if (/[~|\[\]]|\.\.\.|\b(LT|CL):/.test(t)) err('3 glosses', `${w.id}: ${lang} sense "${t}" carries dictionary notation`);
      // A capital is fine for proper nouns (Běijīng), abbreviations (TV) and English "I".
      if (lang === 'vi' && /^\p{Lu}\p{Ll}/u.test(t) && !/^\p{Lu}/u.test(w.pinyin)) err('3 glosses', `${w.id}: vi sense "${t}" starts with a capital`);
    }
  }
}

// ── Check 4: machine-translated source → provenance "mt" ────────────────────────────────────

const mtSources = new Set(loadSources().filter((s) => s.machineTranslated).map((s) => s.id));
for (const w of words) {
  for (const lang of ['en', 'vi'] as const) {
    const g = w.gloss[lang];
    if (mtSources.has(g.sourceId) && g.provenance !== 'mt') err('4 mt', `${w.id}: ${lang} gloss from ${g.sourceId} must be "mt"`);
    if (g.provenance === 'authored' && g.sourceId !== 'echinesez-team') err('4 mt', `${w.id}: authored ${lang} gloss must credit echinesez-team`);
  }
  for (const e of w.examples) if (mtSources.has(e.sourceId) && e.provenance !== 'mt') err('4 mt', `${w.id}: example ${e.ref} must be "mt"`);
}

// ── Check 5: example sentences use only HSK 1 words + allow-list ────────────────────────────

const hsk = new Set(words.map((w) => w.hanzi));
const filter = loadSentenceFilter();
for (const w of words) {
  for (const e of w.examples) {
    const tokens = tokenizeSentence(e.zh, hsk, filter);
    if (!tokens) err('5 examples', `${w.id}: "${e.zh}" contains words outside HSK 1 + allow-list`);
    else if (!tokens.some((t) => t.parts.includes(w.hanzi))) err('5 examples', `${w.id}: "${e.zh}" does not contain ${w.hanzi}`);
    if (!e.en && !e.vi) err('5 examples', `${w.id}: "${e.zh}" has no translation`);
    if (/[\s?!,;:()]/u.test(e.zh) || !/[。？！…]$/u.test(e.zh)) err('5 examples', `${w.id}: "${e.zh}" needs full-width punctuation, no spaces, and a final 。？！`);
  }
}

// ── Check 6: no word id disappeared without a rename-map entry ──────────────────────────────

const renames = loadOverrides().renames;
const git = spawnSync('git', ['show', 'HEAD:src/content/words.json'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
let previousNote = 'no committed words.json yet (first content version)';
if (git.status === 0 && git.stdout.trim()) {
  try {
    const prev = JSON.parse(git.stdout) as { words: { id: string }[] };
    previousNote = `compared with ${prev.words.length} ids in HEAD`;
    for (const { id } of prev.words) {
      if (wordIds.has(id)) continue;
      const to = renames[id];
      if (!to) err('6 ids', `${id} existed in the committed words.json and has disappeared without a rename-map entry (overrides.json › renames)`);
      else if (!wordIds.has(to)) err('6 ids', `${id} is renamed to ${to}, which does not exist`);
    }
  } catch {
    err('6 ids', 'committed words.json does not parse');
  }
}

// ── Check 7: every sourceId resolves to credits.json ────────────────────────────────────────

const sourceIds = new Set(sources.map((s) => s.id));
if (sourceIds.size !== sources.length) err('7 sources', 'duplicate credit ids');
for (const w of words) {
  for (const id of [w.gloss.en.sourceId, w.gloss.vi.sourceId, ...w.examples.map((e) => e.sourceId)]) {
    if (!sourceIds.has(id)) err('7 sources', `${w.id}: sourceId ${id} is not in credits.json`);
  }
}
for (const required of ['audio-cmn', 'hanzi-writer-data', 'makemeahanzi', 'echinesez-team']) {
  if (!sourceIds.has(required)) err('7 sources', `credits.json lacks ${required}`);
}
const notice = existsSync(join(ROOT, 'NOTICE')) ? readFileSync(join(ROOT, 'NOTICE'), 'utf8') : '';
for (const s of sources) if (!notice.includes(s.name)) err('7 sources', `NOTICE does not mention ${s.name}`);

// ── Coverage (SC-003, SC-004) and budget ────────────────────────────────────────────────────

const size = (paths: string[]) => paths.reduce((n, p) => n + (existsSync(join(PUBLIC, p)) ? statSync(join(PUBLIC, p)).size : 0), 0);
const audioFiles = onDisk.filter((p) => p.startsWith('/audio/'));
const hanziFiles = onDisk.filter((p) => p.startsWith('/hanzi/'));
const examples = words.flatMap((w) => w.examples);
const count = (lang: 'en' | 'vi') => ({
  source: words.filter((w) => w.gloss[lang].provenance === 'source').length,
  mt: words.filter((w) => w.gloss[lang].provenance === 'mt').length,
  authored: words.filter((w) => w.gloss[lang].provenance === 'authored').length,
});
const withStroke = characters.filter((c) => c.strokeData).length;
const coverage: Coverage = {
  contentVersion: wordsFile.contentVersion,
  contentHash: contentHash(),
  words: {
    total: words.length,
    inLessons: words.filter((w) => placed.has(w.id)).length,
    withRecordedAudio: words.filter((w) => w.audio).length,
    withFallbackAudioOnly: words.filter((w) => !w.audio && w.syllableAudio.length > 0).length,
    fallbackWords: words.filter((w) => !w.audio).map((w) => w.hanzi),
    withAtLeastOneExample: words.filter((w) => w.examples.length > 0).length,
  },
  characters: {
    total: characters.length,
    withStrokeData: withStroke,
    withoutStrokeData: characters.filter((c) => !c.strokeData).map((c) => c.char),
    strokeDataPercent: Math.round((withStroke / Math.max(1, characters.length)) * 1000) / 10,
  },
  examples: {
    total: examples.length,
    withEn: examples.filter((e) => e.en).length,
    withVi: examples.filter((e) => e.vi).length,
    withBoth: examples.filter((e) => e.en && e.vi).length,
  },
  glosses: { en: count('en'), vi: count('vi') },
  assets: {
    audioFiles: audioFiles.length,
    audioBytes: size(audioFiles),
    hanziFiles: hanziFiles.length,
    hanziBytes: size(hanziFiles),
    totalBytes: size(audioFiles) + size(hanziFiles),
    budgetBytes: BUDGET_BYTES,
  },
};
// SC-003: every word reachable through lessons, with hanzi, pinyin, en, vi and playable audio.
const sc003 = words.filter((w) => placed.has(w.id) && w.hanzi && w.pinyin && w.gloss.en.text.length && w.gloss.vi.text.length && (w.audio || w.syllableAudio.length)).length;
if (sc003 !== words.length) err('SC-003', `${sc003}/${words.length} words meet SC-003`);
if (coverage.characters.strokeDataPercent < 95) err('SC-004', `stroke data for ${coverage.characters.strokeDataPercent}% of characters (< 95%)`);
if (coverage.assets.totalBytes > BUDGET_BYTES) err('budget', `audio + stroke data ${coverage.assets.totalBytes} bytes exceed ${BUDGET_BYTES}`);

writeJson(join(CONTENT_OUT, 'coverage.json'), coverage);
console.log(
  `coverage: ${coverage.words.withRecordedAudio} recorded + ${coverage.words.withFallbackAudioOnly} fallback audio; ` +
    `stroke data ${withStroke}/${characters.length}; examples for ${coverage.words.withAtLeastOneExample} words ` +
    `(${examples.length}: en ${coverage.examples.withEn}, vi ${coverage.examples.withVi}, both ${coverage.examples.withBoth}); ` +
    `vi glosses ${JSON.stringify(coverage.glosses.vi)}; ${(coverage.assets.totalBytes / 1048576).toFixed(2)} MB shipped; ${previousNote}`,
);
finish();

function finish(): never {
  if (errors.length > 0) {
    console.error(`✖ content:validate — ${errors.length} problem(s):`);
    for (const e of errors) console.error(`  ${e}`);
    process.exit(1);
  }
  console.log('✔ content:validate — all checks passed');
  process.exit(0);
}
