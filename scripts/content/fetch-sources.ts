// T013 — Download every dataset named in content-src/sources.json into the git-ignored .cache/,
// one directory per source, at the pinned commit where the host allows pinning. Already-cached
// files are kept, so the step is idempotent; delete .cache/ to refetch from scratch.
//
// Each fetch is recorded in .cache/manifest.json (URL, date, commit, size, sha256), and a
// summary is written to content-src/fetch-manifest.json so the inputs of a committed build are
// documented. Audio files are fetched later, on demand, by build-audio.ts (same manifest).

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  ROOT,
  bunzip,
  cachePath,
  fail,
  fetchToCache,
  loadSources,
  rel,
  saveManifest,
  writeFetchSummary,
} from './lib';

const sources = loadSources();

for (const source of sources) {
  const spec = source.fetch;
  if (!spec) continue;
  if (spec.kind === 'npm') {
    const pkg = join(ROOT, 'node_modules', spec.package, 'package.json');
    if (!existsSync(pkg)) fail(`${source.id}: npm package ${spec.package} is not installed (run npm ci)`);
    continue;
  }
  if (spec.kind === 'github-raw') {
    for (const file of spec.files) {
      const url = `https://raw.githubusercontent.com/${spec.repo}/${spec.commit}/${file}`;
      const local = await fetchToCache(source.id, url, file, spec.commit);
      if (!local) fail(`${source.id}: ${url} not found`);
      console.log(`  ${source.id}: ${file}`);
    }
  }
  if (spec.kind === 'http') {
    for (const file of spec.files) {
      const local = await fetchToCache(source.id, file.url, file.path, null);
      if (!local) fail(`${source.id}: ${file.url} not found`);
      if (local.endsWith('.bz2')) bunzip(local);
      console.log(`  ${source.id}: ${file.path}`);
    }
  }
  saveManifest();
}

writeFetchSummary();
console.log(`✔ sources cached under ${rel(cachePath('', ''))}`);
