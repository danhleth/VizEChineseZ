// T020 (part 1) — Emit src/content/credits.json and NOTICE from content-src/sources.json, and
// settle contentVersion: unchanged when the generated content hash is unchanged, otherwise
// today's date with a counter (`YYYY.MM.DD-n`).

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Source, Word } from '@/content/schema';
import { CONTENT_OUT, ROOT, contentHash, fail, loadSources, readJson, writeJson, writeText } from './lib';

const sources = loadSources();

// Licence cross-check for npm packages: sources.json must agree with the installed package.
for (const s of sources) {
  if (s.fetch?.kind !== 'npm') continue;
  const pkg = readJson<{ license?: string }>(join(ROOT, 'node_modules', s.fetch.package, 'package.json'));
  const declared = pkg.license ?? '';
  const ok = declared === s.license || (declared.startsWith('SEE LICENSE') && s.license.startsWith('Arphic'));
  if (!ok) fail(`${s.id}: sources.json says "${s.license}" but ${s.fetch.package} declares "${declared}"`);
}

const credits: Source[] = sources.map((s) => ({
  id: s.id,
  name: s.name,
  url: s.url,
  license: s.license,
  licenseUrl: s.licenseUrl,
  attribution: s.attribution,
  usedFor: s.usedFor,
  modified: s.modified,
}));
writeJson(join(CONTENT_OUT, 'credits.json'), { sources: credits });

// NOTICE — includes the copyright lines of each shipped library's own licence file.
function copyrightLines(pkg: string): string[] {
  const dir = join(ROOT, 'node_modules', pkg);
  const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\.md|\.txt)?$/i.test(f));
  if (!file) return [];
  return readFileSync(join(dir, file), 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^Copyright\s*(\(c\)|©|\d)/i.test(l))
    .map((l) => l.replace(/\s+\S+\.(ttf|otf):.*$/, '')); // font licences list every face on one line
}

const lines: string[] = [
  'EChineseZ — third-party data and software notices',
  '==================================================',
  '',
  'This file is generated from content-src/sources.json by scripts/content/build-credits.ts.',
  'The in-app Credits page shows the same information.',
  '',
  'The generated content bundle (src/content/*.json, public/audio, public/hanzi) combines',
  'CC BY-SA 4.0 data and is distributed under CC BY-SA 4.0, except: stroke data in public/hanzi',
  '(Arphic Public License, unmodified), the Make Me a Hanzi extract (LGPL-3.0-or-later), and',
  'Tatoeba sentences (CC BY 2.0 FR). Vietnamese meanings marked "machine-translated" come from',
  'CVDICT; text marked "team-written" was written by the EChineseZ team and is open to review.',
  '',
];
for (const s of sources) {
  lines.push(`* ${s.name}`);
  if (s.url) lines.push(`  ${s.url}`);
  lines.push(`  License: ${s.license} — ${s.licenseUrl}`);
  lines.push(`  ${s.attribution}`);
  lines.push(`  Used for: ${s.usedFor.en}${s.modified ? ' (adapted: extract / transformation of the original)' : ''}`);
  if (s.fetch?.kind === 'npm') {
    for (const c of copyrightLines(s.fetch.package)) lines.push(`  ${c}`);
    if (s.id === 'dexie') for (const c of copyrightLines('dexie-react-hooks')) lines.push(`  dexie-react-hooks: ${c}`);
    if (s.id === 'i18next') for (const c of copyrightLines('react-i18next')) lines.push(`  react-i18next: ${c}`);
    if (s.id === 'react') for (const c of copyrightLines('react-dom')) lines.push(`  react-dom: ${c}`);
  }
  if (s.fetch?.kind === 'github-raw') lines.push(`  Data revision: ${s.fetch.repo}@${s.fetch.commit}`);
  lines.push('');
}
writeText(join(ROOT, 'NOTICE'), `${lines.join('\n').trimEnd()}\n`);

// contentVersion
const wordsPath = join(CONTENT_OUT, 'words.json');
const wordsFile = readJson<{ contentVersion: string; words: Word[] }>(wordsPath);
const hash = contentHash();
const coveragePath = join(CONTENT_OUT, 'coverage.json');
const previous = existsSync(coveragePath)
  ? readJson<{ contentVersion?: string; contentHash?: string }>(coveragePath)
  : {};
const today = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
let version = wordsFile.contentVersion;
if (previous.contentHash !== hash || !/^\d{4}\.\d{2}\.\d{2}-\d+$/.test(version) || version.startsWith('0000')) {
  const prev = previous.contentVersion ?? version;
  const n = prev.startsWith(`${today}-`) ? Number(prev.split('-')[1]) + 1 : 1;
  version = `${today}-${n}`;
}
wordsFile.contentVersion = version;
writeJson(wordsPath, wordsFile);
console.log(`✔ credits.json: ${credits.length} sources; NOTICE written; contentVersion ${version}`);
