// Shared helpers for the content pipeline. Build-time only (Node); never imported by the app.
//
// Downloaded files are untrusted DATA: they are written under .cache/<sourceId>/, read with
// fs and parsed with JSON.parse / string splitting only. Nothing from .cache is ever executed,
// imported or passed to a shell.

import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import type { Syllable } from '@/content/schema';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const CACHE = join(ROOT, '.cache');
export const CONTENT_SRC = join(ROOT, 'content-src');
export const CONTENT_OUT = join(ROOT, 'src/content');
export const PUBLIC = join(ROOT, 'public');
export const MANIFEST_PATH = join(CACHE, 'manifest.json');

/** Precache budget for shipped audio + stroke data (research.md §4). */
export const BUDGET_BYTES = 15 * 1024 * 1024;

// ── JSON I/O ────────────────────────────────────────────────────────────────────────────────

export function readJson<T = unknown>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

/**
 * Writes pretty JSON with a trailing newline, creating directories as needed. All text is
 * NFC-normalised: the interface fonts carry precomposed pinyin/Vietnamese letters but not every
 * combining mark on its own. (JSON.stringify leaves non-ASCII unescaped, so normalising the
 * serialised text normalises every string value.)
 */
export function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`.normalize('NFC'));
}

/** Writes a text file NFC-normalised. */
export function writeText(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text.normalize('NFC'));
}

export function rel(path: string): string {
  return relative(ROOT, path);
}

export function fail(message: string): never {
  console.error(`✖ ${message}`);
  process.exit(1);
}

// ── sources.json ────────────────────────────────────────────────────────────────────────────

const FetchSchema = z.discriminatedUnion('kind', [
  /** Files from a GitHub repository at a pinned commit, via raw.githubusercontent.com. */
  z.object({
    kind: z.literal('github-raw'),
    repo: z.string(),
    commit: z.string().regex(/^[0-9a-f]{40}$/),
    files: z.array(z.string()),
    /** Further files fetched on demand by a later step (e.g. only the audio the course uses). */
    onDemand: z.string().optional(),
  }),
  /** Plain HTTP files that cannot be pinned (e.g. weekly Tatoeba exports): date + hash recorded. */
  z.object({
    kind: z.literal('http'),
    files: z.array(z.object({ url: z.string().url(), path: z.string() })),
  }),
  /** Already present in node_modules at the version locked in package-lock.json. */
  z.object({
    kind: z.literal('npm'),
    package: z.string(),
  }),
]);

const SourceEntrySchema = z.object({
  id: z.string(),
  name: z.string(),
  url: z.string().url().nullable(),
  license: z.string(),
  licenseUrl: z.string().url(),
  attribution: z.string(),
  usedFor: z.object({ en: z.string(), vi: z.string() }),
  modified: z.boolean(),
  /** Text taken from this source is machine-translated: it must carry provenance "mt". */
  machineTranslated: z.boolean().default(false),
  fetch: FetchSchema.optional(),
});
export type SourceEntry = z.infer<typeof SourceEntrySchema>;

export function loadSources(): SourceEntry[] {
  return z
    .object({ sources: z.array(SourceEntrySchema) })
    .parse(readJson(join(CONTENT_SRC, 'sources.json'))).sources;
}

export function githubSource(id: string): Extract<NonNullable<SourceEntry['fetch']>, { kind: 'github-raw' }> {
  const source = loadSources().find((s) => s.id === id);
  if (source?.fetch?.kind !== 'github-raw') fail(`sources.json: ${id} is not a github-raw source`);
  return source.fetch;
}

// ── overrides.json ──

const GlossOverrideSchema = z.union([
  /** Pick senses verbatim from the source entry: provenance is unchanged. */
  z.object({ select: z.array(z.string()).min(1).max(3), reason: z.string().min(1) }),
  /**
   * Shorten source senses by deletion only (drop usage commentary, cross-references, duplicates):
   * each item must be a token subsequence of one source sense. Provenance is unchanged.
   */
  z.object({ trim: z.array(z.string()).min(1).max(3), reason: z.string().min(1) }),
  /** Replace with team-written text: provenance becomes "authored". */
  z.object({ text: z.array(z.string()).min(1).max(3), reason: z.string().min(1) }),
]);

export const OverridesSchema = z.object({
  $comment: z.string().optional(),
  forms: z.record(
    z.string(),
    z.object({ numeric: z.string(), traditional: z.string(), reason: z.string().min(1) }),
  ),
  words: z.record(
    z.string(),
    z.object({
      pinyin: z
        .object({ pinyin: z.string(), pinyinNumeric: z.string(), reason: z.string().min(1) })
        .optional(),
      en: GlossOverrideSchema.optional(),
      vi: GlossOverrideSchema.optional(),
    }),
  ),
  examples: z
    .object({
      exclude: z.record(z.string(), z.string()).default({}),
      /** Per word: Tatoeba ids to show first (each must pass every filter), with the reason. */
      prefer: z.record(z.string(), z.object({ ids: z.array(z.string()).min(1).max(2), reason: z.string().min(1) })).default({}),
    })
    .default({ exclude: {}, prefer: {} }),
  renames: z.record(z.string(), z.string()).default({}),
});
export type Overrides = z.infer<typeof OverridesSchema>;

export function loadOverrides(): Overrides {
  return OverridesSchema.parse(readJson(join(CONTENT_SRC, 'overrides.json')));
}

// ── Cache + manifest ────────────────────────────────────────────────────────────────────────

export interface ManifestEntry {
  sourceId: string;
  url: string;
  fetchedAt: string;
  commit: string | null;
  bytes: number;
  sha256: string;
  lastModified: string | null;
}
export interface Manifest {
  entries: Record<string, ManifestEntry>;
  missing: Record<string, { sourceId: string; url: string; checkedAt: string; status: number }>;
}

let manifest: Manifest | null = null;

export function loadManifest(): Manifest {
  if (!manifest) {
    manifest = existsSync(MANIFEST_PATH)
      ? readJson<Manifest>(MANIFEST_PATH)
      : { entries: {}, missing: {} };
    manifest.missing ??= {};
  }
  return manifest;
}

export function saveManifest(): void {
  if (manifest) writeJson(MANIFEST_PATH, manifest);
}

/** Writes content-src/fetch-manifest.json: every non-audio input file, plus audio counts per source. */
export function writeFetchSummary(): void {
  const m = loadManifest();
  const files: Record<string, ManifestEntry> = {};
  const onDemand: Record<string, { files: number; bytes: number; commit: string | null; missing: number }> = {};
  for (const [path, entry] of Object.entries(m.entries).sort(([a], [b]) => a.localeCompare(b))) {
    if (path.endsWith('.mp3')) {
      const s = (onDemand[entry.sourceId] ??= { files: 0, bytes: 0, commit: entry.commit, missing: 0 });
      s.files += 1;
      s.bytes += entry.bytes;
    } else {
      files[path] = entry;
    }
  }
  for (const miss of Object.values(m.missing)) {
    const s = (onDemand[miss.sourceId] ??= { files: 0, bytes: 0, commit: null, missing: 0 });
    s.missing += 1;
  }
  writeJson(join(CONTENT_SRC, 'fetch-manifest.json'), {
    note: 'Generated by scripts/content/fetch-sources.ts and build-audio.ts: the inputs of the last content build. Per-file audio entries are in .cache/manifest.json.',
    files,
    onDemand,
  });
}

export function sha256(buf: Buffer | Uint8Array): string {
  return createHash('sha256').update(buf).digest('hex');
}

export function cachePath(sourceId: string, path: string): string {
  return join(CACHE, sourceId, path);
}

/**
 * Downloads `url` into .cache/<sourceId>/<path> unless already cached. Returns the local path,
 * or null when the server answers 404 (recorded in the manifest so it is not re-requested).
 */
export async function fetchToCache(
  sourceId: string,
  url: string,
  path: string,
  commit: string | null,
): Promise<string | null> {
  const local = cachePath(sourceId, path);
  const key = rel(local);
  const m = loadManifest();
  if (existsSync(local) && m.entries[key]) return local;
  if (m.missing[key]) return null;

  let response: Response | undefined;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      response = await fetch(url, { headers: { 'user-agent': 'content-build-script' } });
      if (response.status < 500 && response.status !== 429) break;
    } catch (error) {
      if (attempt === 4) throw error;
    }
    await new Promise((r) => setTimeout(r, 1000 * attempt));
  }
  if (!response) fail(`fetch failed: ${url}`);
  if (response.status === 404) {
    m.missing[key] = { sourceId, url, checkedAt: new Date().toISOString(), status: 404 };
    return null;
  }
  if (!response.ok) fail(`fetch ${url}: HTTP ${response.status}`);
  const buf = Buffer.from(await response.arrayBuffer());
  mkdirSync(dirname(local), { recursive: true });
  writeFileSync(`${local}.part`, buf);
  renameSync(`${local}.part`, local);
  m.entries[key] = {
    sourceId,
    url,
    fetchedAt: new Date().toISOString(),
    commit,
    bytes: buf.length,
    sha256: sha256(buf),
    lastModified: response.headers.get('last-modified'),
  };
  return local;
}

/** Runs `fn` over items with bounded concurrency. */
export async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await fn(items[i] as T);
      }
    }),
  );
  return results;
}

/** Decompresses a cached .bz2 next to itself with the system bunzip2 (data only). */
export function bunzip(path: string): string {
  const out = path.replace(/\.bz2$/, '');
  if (existsSync(out) && statSync(out).mtimeMs >= statSync(path).mtimeMs) return out;
  const result = spawnSync('bunzip2', ['-k', '-f', path], { stdio: 'inherit' });
  if (result.status !== 0) fail(`bunzip2 failed for ${rel(path)}`);
  return out;
}

// ── Pinyin helpers ──────────────────────────────────────────────────────────────────────────

const TONE_MARKS: Record<string, string[]> = {
  a: ['ā', 'á', 'ǎ', 'à'],
  e: ['ē', 'é', 'ě', 'è'],
  i: ['ī', 'í', 'ǐ', 'ì'],
  o: ['ō', 'ó', 'ǒ', 'ò'],
  u: ['ū', 'ú', 'ǔ', 'ù'],
  ü: ['ǖ', 'ǘ', 'ǚ', 'ǜ'],
};

/** `lv3` / `lü3` / `zhong1` → `lǚ` / `zhōng`, by the standard placement rule (a/e, then ou, else last vowel). */
export function numericToMarked(syllable: string): string {
  const match = /^([a-zü:v]+?)([1-5])$/.exec(syllable.toLowerCase());
  if (!match) return syllable;
  const base = (match[1] as string).replace(/u:|v/g, 'ü');
  const tone = Number(match[2]);
  if (tone === 5) return base;
  let index = base.search(/[ae]/);
  if (index < 0) index = base.indexOf('ou');
  if (index < 0) {
    for (let i = base.length - 1; i >= 0; i--) {
      if ('iouü'.includes(base[i] as string)) {
        index = i;
        break;
      }
    }
  }
  if (index < 0) return base; // syllabic m/n/ng: leave unmarked
  const vowel = base[index] as string;
  return base.slice(0, index) + (TONE_MARKS[vowel]?.[tone - 1] ?? vowel) + base.slice(index + 1);
}

/** Removes tone marks: `nǚ` → `nü`. Keeps ü. */
export function stripTones(text: string): string {
  return text
    .normalize('NFD')
    .replace(/u\u0308/g, 'ü')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC');
}

/** Tone number of a marked syllable (1–4), or 5 for neutral. */
export function toneOf(marked: string): 1 | 2 | 3 | 4 | 5 {
  const d = marked.normalize('NFD');
  if (d.includes('\u0304')) return 1;
  if (d.includes('\u0301')) return 2;
  if (d.includes('\u030c')) return 3;
  if (d.includes('\u0300')) return 4;
  return 5;
}

/** audio-cmn syllable file stem: `lǚ` → `lv3`, `zhōng` → `zhong1`. */
export function audioCmnStem(markedSyllable: string): string {
  return `${stripTones(markedSyllable).replace(/ü/g, 'v')}${toneOf(markedSyllable)}`;
}

/**
 * Aligns spoken syllables to characters. One syllable per character, except erhua: a syllable
 * "r5" (CC-CEDICT style, e.g. 哪兒 [na3 r5]) merges into the previous one (nǎr covers 哪儿).
 */
export function alignSyllables(hanzi: string, numeric: string[]): Syllable[] {
  const chars = [...hanzi];
  const out: Syllable[] = [];
  let ci = 0;
  for (const n of numeric) {
    const lower = n.toLowerCase();
    if (/^r5?$/.test(lower) && out.length > 0 && chars[ci] === '儿') {
      const prev = out[out.length - 1] as Syllable;
      prev.text = `${prev.text}r`;
      prev.chars += '儿';
      ci += 1;
      continue;
    }
    const text = numericToMarked(lower).normalize('NFC');
    const char = chars[ci];
    if (char === undefined) fail(`${hanzi}: more syllables than characters in "${numeric.join(' ')}"`);
    out.push({ text, tone: toneOf(text), chars: char });
    ci += 1;
  }
  if (ci !== chars.length) fail(`${hanzi}: syllables "${numeric.join(' ')}" do not cover every character`);
  return out;
}

// ── Example-sentence tokenising (shared by build-sentences.ts and validate.ts) ─────────────

export interface SentenceFilter {
  names: Record<string, string>;
  /** HSK 1 characters that are read as a surname (and capitalised) directly before a title such as 先生. */
  surnames: Record<string, string>;
  compositional: string[];
}

export function loadSentenceFilter(): SentenceFilter {
  return z
    .object({
      names: z.record(z.string(), z.string()),
      surnames: z.record(z.string(), z.string()).default({}),
      compositional: z.array(z.string()),
    })
    .parse(readJson(join(CONTENT_SRC, 'sentence-filter.json')));
}

/** Titles that follow a surname (钱先生 Qián xiānsheng “Mr Qian”). */
export const TITLES = new Set(['先生', '小姐', '老师']);
/** Single-character words that may stand before a title without being a surname (我老师, 这先生, 是老师 …). */
const NOT_SURNAMES = new Set([...'这那哪的个是和叫请在有没我你他她好']);

/**
 * The index of a token that, standing right before a title, is most likely a surname but is not
 * listed in `surnames` (so its pinyin would be the common word's, lower-case). -1 when none.
 */
export function unlistedSurnameIndex(tokens: SentenceToken[], filter: SentenceFilter): number {
  return tokens.findIndex((t, i) => {
    const next = tokens[i + 1];
    return (
      t.kind === 'word' && [...t.text].length === 1 && !!next && TITLES.has(next.parts[0] ?? '') &&
      !filter.surnames[t.text] && !NOT_SURNAMES.has(t.text)
    );
  });
}

const NUMERALS = new Set([...'零一二三四五六七八九十']);
const NUMBER_SUFFIXES = new Set(['年', '月', '日', '星期', '点', '岁', '个']);
const PUNCTUATION = /^[\s，。？！、：；“”‘’…—（）《》,.?!:;'"()-]+$/u;

export interface SentenceToken {
  /** The segment as written. */
  text: string;
  /** HSK 1 words (or allow-listed names/numerals) it consists of, in order; [] for punctuation. */
  parts: string[];
  kind: 'word' | 'name' | 'numeral' | 'punct';
}

/**
 * Splits a Mandarin sentence into tokens (Intl.Segmenter, ICU dictionary) and checks every word
 * token against the HSK 1 list and the allow-list. Returns null when any token is outside them.
 */
export function tokenizeSentence(
  text: string,
  hsk: ReadonlySet<string>,
  filter: SentenceFilter,
): SentenceToken[] | null {
  const segmenter = new Intl.Segmenter('zh', { granularity: 'word' });
  const compositional = new Set(filter.compositional);
  const tokens: SentenceToken[] = [];
  const split = (t: string): string[] | null => {
    const chars = [...t];
    const out: string[] = [];
    let i = 0;
    while (i < chars.length) {
      let matched = false;
      for (let len = Math.min(4, chars.length - i); len > 0; len--) {
        const w = chars.slice(i, i + len).join('');
        if (hsk.has(w)) {
          out.push(w);
          i += len;
          matched = true;
          break;
        }
      }
      if (!matched) return null;
    }
    return out;
  };
  for (const { segment, isWordLike } of segmenter.segment(text)) {
    if (!isWordLike) {
      if (!PUNCTUATION.test(segment)) return null;
      tokens.push({ text: segment, parts: [], kind: 'punct' });
      continue;
    }
    if (/^[0-9]+$/.test(segment)) {
      tokens.push({ text: segment, parts: [segment], kind: 'numeral' });
      continue;
    }
    if (hsk.has(segment)) {
      tokens.push({ text: segment, parts: [segment], kind: 'word' });
      continue;
    }
    if (filter.names[segment]) {
      tokens.push({ text: segment, parts: [segment], kind: 'name' });
      continue;
    }
    const parts = split(segment);
    if (!parts) return null;
    const isNumeral = (p: string) => [...p].every((c) => NUMERALS.has(c));
    const isNumberCompound =
      parts.some(isNumeral) && parts.every((p) => isNumeral(p) || NUMBER_SUFFIXES.has(p));
    if (!compositional.has(segment) && !isNumberCompound) return null;
    tokens.push({ text: segment, parts, kind: 'word' });
  }
  return tokens;
}

// ── Content hash (drives contentVersion) ────────────────────────────────────────────────────

export const GENERATED = ['words', 'characters', 'lessons', 'foundation', 'credits'] as const;

/** Hash of the generated content and shipped assets, ignoring contentVersion itself. */
export function contentHash(): string {
  const h = createHash('sha256');
  for (const name of GENERATED) {
    const value = readJson<Record<string, unknown>>(join(CONTENT_OUT, `${name}.json`));
    if (name === 'words') value.contentVersion = '';
    h.update(name).update(JSON.stringify(value));
  }
  for (const dir of ['audio/words', 'audio/syllables', 'hanzi']) {
    const d = join(PUBLIC, dir);
    if (!existsSync(d)) continue;
    for (const f of readdirSync(d).sort()) {
      if (f.startsWith('.')) continue;
      h.update(`${dir}/${f}`).update(readFileSync(join(d, f)));
    }
  }
  return h.digest('hex');
}

/** Word and punctuation tokens of a gloss sense (letters of any script, digits, marks). */
function senseTokens(text: string): string[] {
  return text.match(/[\p{L}\p{M}\p{N}'~.-]+|[^\s\p{L}\p{M}\p{N}]/gu) ?? [];
}

/** True when `trimmed` can be produced from `source` by deleting whole tokens only. */
export function isDeletionOf(trimmed: string, source: string): boolean {
  const t = senseTokens(trimmed.normalize('NFC'));
  const s = senseTokens(source.normalize('NFC'));
  let i = 0;
  for (const tok of s) if (i < t.length && tok === t[i]) i += 1;
  return t.length > 0 && i === t.length;
}
