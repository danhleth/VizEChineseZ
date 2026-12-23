// T017 — Build src/content/characters.json and public/hanzi/<char>.json.
//   Stroke data: node_modules/hanzi-writer-data/<char>.json, copied byte-for-byte (Arphic PL —
//   must not be modified). Stroke count is read from it (number of strokes).
//   Radical / decomposition / etymology: .cache/makemeahanzi/dictionary.txt (LGPL, unmodified
//   field values).

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import type { Character, Word } from '@/content/schema';
import { CONTENT_OUT, PUBLIC, ROOT, cachePath, fail, readJson, writeJson } from './lib';

const words = readJson<{ words: Word[] }>(join(CONTENT_OUT, 'words.json')).words;
if (words.length === 0) fail('words.json is empty — run build-words.ts first');

const MmahSchema = z.object({
  character: z.string(),
  decomposition: z.string().optional(),
  radical: z.string().optional(),
  etymology: z
    .object({
      type: z.string(),
      hint: z.string().optional(),
      semantic: z.string().optional(),
      phonetic: z.string().optional(),
    })
    .optional(),
});
type Mmah = z.infer<typeof MmahSchema>;

const mmah = new Map<string, Mmah>();
for (const line of readFileSync(cachePath('makemeahanzi', 'dictionary.txt'), 'utf8').split('\n')) {
  if (!line.trim()) continue;
  const entry = MmahSchema.safeParse(JSON.parse(line));
  if (entry.success) mmah.set(entry.data.character, entry.data);
}

const STROKES = join(ROOT, 'node_modules/hanzi-writer-data');
const OUT_DIR = join(PUBLIC, 'hanzi');

// Distinct characters, in order of first appearance in the word list.
const usage = new Map<string, string[]>();
for (const w of words) {
  for (const c of new Set(w.chars)) usage.set(c, [...(usage.get(c) ?? []), w.id]);
}

// Start from an empty output directory so no orphan files survive (keep .gitkeep if present).
mkdirSync(OUT_DIR, { recursive: true });
for (const f of readdirSync(OUT_DIR)) if (f.endsWith('.json')) rmSync(join(OUT_DIR, f));

const characters: Character[] = [];
for (const [char, wordIds] of usage) {
  const strokeFile = join(STROKES, `${char}.json`);
  let strokeData: string | null = null;
  let strokeCount: number | null = null;
  if (existsSync(strokeFile)) {
    copyFileSync(strokeFile, join(OUT_DIR, `${char}.json`));
    strokeData = `/hanzi/${char}.json`;
    const parsed = z.object({ strokes: z.array(z.string()) }).safeParse(JSON.parse(readFileSync(strokeFile, 'utf8')));
    strokeCount = parsed.success ? parsed.data.strokes.length : null;
  }
  const m = mmah.get(char);
  characters.push({
    char,
    strokeData,
    strokeCount,
    radical: m?.radical ?? null,
    // Make Me a Hanzi writes "？" when the decomposition is unknown: stored as null.
    decomposition: m?.decomposition && m.decomposition !== '？' ? m.decomposition : null,
    etymology: m?.etymology
      ? {
          type: m.etymology.type,
          hint: m.etymology.hint ?? null,
          semantic: m.etymology.semantic ?? null,
          phonetic: m.etymology.phonetic ?? null,
        }
      : null,
    words: wordIds,
  });
}

writeJson(join(CONTENT_OUT, 'characters.json'), { characters });
const withStrokes = characters.filter((c) => c.strokeData).length;
console.log(
  `✔ characters.json: ${characters.length} characters, ${withStrokes} with stroke data, ${characters.filter((c) => c.radical).length} with Make Me a Hanzi entry`,
);
