// T019 — Resolve and ship the recordings the course references, from hugolpz/audio-cmn at the
// commit pinned in content-src/sources.json, 24 kbit/s variant:
//   24k-abr/hsk/cmn-<hanzi>.mp3      word recordings (speaker Yue Tan)
//   24k-abr/syllabs/cmn-<stem>.mp3   syllable recordings (speaker Chen Wang); stem = toneless
//                                    pinyin + tone number 1–4, ü written v (lv3 = lǚ)
// Only the referenced files are downloaded (into .cache/audio-cmn/, recorded in the manifest)
// and copied unmodified to public/audio/words/ and public/audio/syllables/.
//
// Neutral tone: audio-cmn has essentially no neutral-tone syllable recordings (its list names
// 137 "…5" syllables but only 4 files exist, and those are not plain neutral syllables), so a
// word's syllable fallback is only built when every syllable has a recording — except for words
// with no word recording, where a neutral syllable is covered by the recording of the
// two-character word ending in it (不客气 → bú + 客气).
//
// Also writes src/content/foundation.json from content-src/foundation.json with resolved paths.

import { copyFileSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import type { DrillItem, FoundationUnit, SoundUnit, Word } from '@/content/schema';
import {
  BUDGET_BYTES,
  CONTENT_OUT,
  CONTENT_SRC,
  PUBLIC,
  audioCmnStem,
  fail,
  fetchToCache,
  githubSource,
  numericToMarked,
  pool,
  readJson,
  saveManifest,
  writeFetchSummary,
  writeJson,
} from './lib';

const audioCmn = githubSource('audio-cmn');
const base = `https://raw.githubusercontent.com/${audioCmn.repo}/${audioCmn.commit}/24k-abr`;

// ── Fetching (memoised) ─────────────────────────────────────────────────────────────────────

const resolved = new Map<string, string | null>(); // cache-relative path → local file | null
async function recording(kind: 'hsk' | 'syllabs', name: string): Promise<string | null> {
  const path = `24k-abr/${kind}/cmn-${name}.mp3`;
  if (!resolved.has(path)) {
    resolved.set(path, await fetchToCache('audio-cmn', `${base}/${kind}/cmn-${encodeURIComponent(name)}.mp3`, path, audioCmn.commit));
  }
  return resolved.get(path) ?? null;
}

/** Every resolved recording: public path → cached source file. Only referenced ones ship. */
const known = new Map<string, string>();
async function wordAudio(hanzi: string): Promise<string | null> {
  const local = await recording('hsk', hanzi);
  if (!local) return null;
  const pub = `/audio/words/${hanzi}.mp3`;
  known.set(pub, local);
  return pub;
}
async function syllableAudio(stem: string): Promise<string | null> {
  if (stem.endsWith('5')) return null; // no neutral-tone recordings (see header)
  const local = await recording('syllabs', stem);
  if (!local) return null;
  const pub = `/audio/syllables/${stem}.mp3`;
  known.set(pub, local);
  return pub;
}

// ── Words ───────────────────────────────────────────────────────────────────────────────────

const wordsFile = readJson<{ contentVersion: string; words: Word[] }>(join(CONTENT_OUT, 'words.json'));
const words = wordsFile.words;

// Prefetch everything in parallel, then resolve deterministically.
await pool(words, 8, (w) => wordAudio(w.hanzi));
await pool(
  [...new Set(words.flatMap((w) => w.syllables.map((s) => audioCmnStem(s.text))))],
  8,
  (stem) => syllableAudio(stem),
);
const noRecording: string[] = [];
for (const word of words) {
  word.audio = await wordAudio(word.hanzi);
  const paths: (string | null)[] = [];
  for (const s of word.syllables) paths.push(await syllableAudio(audioCmnStem(s.text)));
  if (paths.every((p) => p !== null)) {
    word.syllableAudio = paths as string[];
  } else if (word.audio) {
    word.syllableAudio = []; // a neutral syllable has no recording; the word recording is used
  } else {
    // No word recording: cover each unrecorded (neutral) syllable with the recording of the
    // two-character word that ends in it.
    const chars = word.syllables.map((s) => s.chars);
    const out: string[] = [];
    for (let i = 0; i < paths.length; i++) {
      const next = paths[i + 1];
      if (next === null && i + 1 < paths.length) {
        const sub = `${chars[i]}${chars[i + 1]}`;
        const p = await wordAudio(sub);
        if (!p) fail(`${word.hanzi}: no recording for syllable ${i + 2} and none for ${sub}`);
        out.push(p);
        i += 1;
      } else if (paths[i]) {
        out.push(paths[i] as string);
      } else {
        fail(`${word.hanzi}: no recording for "${word.syllables[i]?.text}" and no word recording`);
      }
    }
    word.syllableAudio = out;
  }
  if (!word.audio) noRecording.push(word.hanzi);
}
writeJson(join(CONTENT_OUT, 'words.json'), wordsFile);

// ── Foundation ──────────────────────────────────────────────────────────────────────────────

const Bi = z.object({ en: z.string(), vi: z.string() });
// A drill group is a set of confusable same-tone syllables; every member is a target once and the others are its
// distractors. `key` (default: all members) fixes the item id, so a group can grow without renaming earlier items:
// a target inside `key` keeps the id `d-<target>-<rest of key>`, any other target gets `d-<target>-<all others>`.
const DrillGroupSchema = z.union([
  z.array(z.string()).min(2).transform((syllables) => ({ syllables, key: syllables })),
  z
    .object({ syllables: z.array(z.string()).min(2), key: z.array(z.string()).min(2).optional() })
    .transform((g) => ({ syllables: g.syllables, key: g.key ?? g.syllables })),
]);
const SrcSchema = z.object({
  $comment: z.string().optional(),
  units: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['initials', 'finals', 'tones', 'tone-drill', 'syllable-drill']),
      title: Bi,
      body: Bi,
      sounds: z
        .array(
          z.object({
            id: z.string(),
            kind: z.enum(['initial', 'final', 'tone', 'syllable']),
            label: z.string(),
            syllable: z.string().optional(),
            word: z.string().optional(),
            pinyin: z.string().optional(),
            hint: Bi.optional(),
          }),
        )
        .default([]),
      drill: z
        .object({ toneSets: z.array(z.string()).optional(), groups: z.array(DrillGroupSchema).optional() })
        .optional(),
    }),
  ),
});
const src = SrcSchema.parse(readJson(join(CONTENT_SRC, 'foundation.json')));

const marked = (stem: string) => numericToMarked(stem.replace(/v/g, 'ü')).normalize('NFC');
const sounds = new Map<string, SoundUnit>();
async function syllableSound(stem: string): Promise<string> {
  const id = `s-${stem}`;
  if (!sounds.has(id)) {
    const audio = await syllableAudio(stem);
    if (!audio) fail(`foundation: no recording for syllable ${stem}`);
    sounds.set(id, { id, kind: 'syllable', label: marked(stem), pinyin: marked(stem), audio });
  }
  return id;
}

// Prefetch in parallel; resolve below in a fixed order so the output is deterministic.
await pool(
  src.units.flatMap((u) => [
    ...u.sounds.flatMap((s) => (s.syllable ? [s.syllable] : [])),
    ...(u.drill?.toneSets ?? []).flatMap((b) => [1, 2, 3, 4].map((t) => `${b}${t}`)),
    ...(u.drill?.groups ?? []).flatMap((g) => g.syllables),
  ]),
  8,
  (stem) => syllableAudio(stem),
);

const units: FoundationUnit[] = [];
for (const u of src.units) {
  const soundIds: string[] = [];
  for (const s of u.sounds) {
    let audio: string | null = null;
    let pinyin = s.pinyin;
    if (s.syllable) {
      audio = await syllableAudio(s.syllable);
      pinyin ??= marked(s.syllable);
    } else if (s.word) {
      audio = await wordAudio(s.word);
    }
    if (!audio || !pinyin) fail(`foundation ${u.id}/${s.id}: no recording`);
    if (sounds.has(s.id)) fail(`foundation: duplicate sound id ${s.id}`);
    const sound: SoundUnit = { id: s.id, kind: s.kind, label: s.label, pinyin: pinyin.normalize('NFC'), audio };
    if (s.hint) sound.hint = s.hint;
    sounds.set(s.id, sound);
    soundIds.push(s.id);
  }
  let drillPool: DrillItem[] | undefined;
  if (u.drill?.toneSets) {
    drillPool = [];
    for (const syl of u.drill.toneSets) {
      const ids: string[] = [];
      for (const t of [1, 2, 3, 4]) ids.push(await syllableSound(`${syl}${t}`));
      ids.forEach((target) => drillPool?.push({ id: `d-${target.slice(2)}`, target, distractors: ids.filter((x) => x !== target) }));
    }
  }
  if (u.drill?.groups) {
    drillPool = [];
    const seen = new Set<string>();
    for (const group of u.drill.groups) {
      for (const k of group.key) if (!group.syllables.includes(k)) fail(`foundation ${u.id}: drill key ${k} not in its group`);
      if (new Set(group.syllables).size !== group.syllables.length) fail(`foundation ${u.id}: repeated syllable in a drill group`);
      for (const stem of group.syllables) {
        const target = await syllableSound(stem);
        const distractors: string[] = [];
        for (const other of group.syllables) if (other !== stem) distractors.push(await syllableSound(other));
        const idStems = group.key.includes(stem) ? group.key.filter((x) => x !== stem) : group.syllables.filter((x) => x !== stem);
        const id = `d-${[stem, ...idStems].join('-')}`;
        if (seen.has(id)) fail(`foundation ${u.id}: duplicate drill item id ${id}`);
        seen.add(id);
        drillPool.push({ id, target, distractors });
      }
    }
  }
  if (drillPool) for (const d of drillPool) for (const id of [d.target, ...d.distractors]) if (!soundIds.includes(id)) soundIds.push(id);
  const unit: FoundationUnit = { id: u.id, kind: u.kind, title: u.title, body: { ...u.body, provenance: 'authored' }, soundIds };
  if (drillPool) unit.drillPool = drillPool;
  units.push(unit);
}
writeJson(join(CONTENT_OUT, 'foundation.json'), { units, sounds: [...sounds.values()] });

// ── Ship ────────────────────────────────────────────────────────────────────────────────────

const ship = new Map<string, string>();
for (const p of [...words.flatMap((w) => [w.audio, ...w.syllableAudio]), ...[...sounds.values()].map((s) => s.audio)]) {
  if (p) ship.set(p, known.get(p) as string);
}

for (const dir of ['words', 'syllables']) {
  const d = join(PUBLIC, 'audio', dir);
  mkdirSync(d, { recursive: true });
  for (const f of readdirSync(d)) if (f.endsWith('.mp3')) rmSync(join(d, f));
}
let audioBytes = 0;
for (const [pub, local] of ship) {
  copyFileSync(local, join(PUBLIC, pub));
  audioBytes += statSync(local).size;
}
saveManifest();
writeFetchSummary();

const hanziBytes = readdirSync(join(PUBLIC, 'hanzi'))
  .filter((f) => f.endsWith('.json'))
  .reduce((n, f) => n + statSync(join(PUBLIC, 'hanzi', f)).size, 0);
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(2)} MB`;
console.log(
  `✔ audio: ${ship.size} files (${[...ship.keys()].filter((p) => p.includes('/words/')).length} words, ` +
    `${[...ship.keys()].filter((p) => p.includes('/syllables/')).length} syllables), ${mb(audioBytes)}; ` +
    `${150 - noRecording.length}/150 words recorded, fallback only: ${noRecording.join(' ') || 'none'}; ` +
    `audio + stroke data ${mb(audioBytes + hanziBytes)} of ${mb(BUDGET_BYTES)} budget`,
);
if (audioBytes + hanziBytes > BUDGET_BYTES) fail('precache budget exceeded');
