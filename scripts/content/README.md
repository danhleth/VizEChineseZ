# scripts/content — build-time content pipeline (owner: content engineer, Track B)

Run by `scripts/run-content.ts` via `npm run content:build` (all steps) and
`npm run content:validate` (validate only). Each step is a standalone tsx script
(`tsconfig.node.json`, so `@/content/schema` imports work):

| Step | File | Task | Reads | Writes |
|---|---|---|---|---|
| fetch | `fetch-sources.ts` | T013 | `content-src/sources.json` | `.cache/<source>/…`, `.cache/manifest.json`, `content-src/fetch-manifest.json` |
| words | `build-words.ts` | T014 | HSK list, CVDICT, `overrides.json`, `lessons.json` | `src/content/words.json`, `src/content/lessons.json`, `content-src/review/vi-glosses.csv` |
| characters | `build-characters.ts` | T017 | words, `node_modules/hanzi-writer-data`, Make Me a Hanzi | `src/content/characters.json`, `public/hanzi/*.json` |
| sentences | `build-sentences.ts` | T018 | words, Tatoeba, `sentence-filter.json` | examples in `words.json` |
| audio | `build-audio.ts` | T019 | words, `foundation.json`, audio-cmn (on demand) | audio paths in `words.json`, `src/content/foundation.json`, `public/audio/**` |
| credits | `build-credits.ts` | T020 | `sources.json` | `src/content/credits.json`, `NOTICE`, `contentVersion` |
| validate | `validate.ts` | T020 | generated files | `src/content/coverage.json`; exit 1 on any violation |

`lib.ts` holds the shared helpers (cache + manifest, pinyin conversion, syllable alignment,
sentence tokenising, content hash).

Rules:

- Downloads go to the git-ignored `.cache/`, one directory per source, at the commit pinned in
  `sources.json` (Tatoeba exports cannot be pinned: date and sha256 are recorded instead).
  Downloaded files are parsed as data only; nothing in `.cache/` is executed.
- Corrections go in `content-src/overrides.json` (with a reason), never in generated files.
  `select` picks senses verbatim from the source (provenance unchanged); `text` replaces them
  (provenance `authored`).
- All generated text is NFC-normalised (`writeJson` / `writeText`).
- `contentVersion` (`YYYY.MM.DD-n`) changes only when the content hash changes.
