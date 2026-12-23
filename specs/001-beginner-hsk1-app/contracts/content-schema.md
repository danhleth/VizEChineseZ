# Contract: Generated Content

The content pipeline (`scripts/content/`) is the producer; the app (`src/content/` loaders) is
the consumer. Field definitions live in [data-model.md](../data-model.md); this contract fixes
the files, their guarantees, and what fails the build.

## Files

| File | Shape | Guarantees |
|---|---|---|
| `src/content/words.json` | `{ contentVersion: string; words: Word[] }` | Exactly the HSK 1 list (150 words); ids unique and stable; every word has en and vi gloss |
| `src/content/characters.json` | `{ characters: Character[] }` | One entry per distinct character used by any word |
| `src/content/lessons.json` | `{ lessons: Lesson[] }` | `order` is contiguous from 1; foundation lessons first; every word in exactly one lesson; vocabulary lessons hold 5–8 words |
| `src/content/foundation.json` | `{ units: FoundationUnit[]; sounds: SoundUnit[] }` | All 21 initials, all standard finals, 4 tones + neutral; every `audio` path exists |
| `src/content/credits.json` | `{ sources: Source[] }` | One entry per dataset and per attribution-requiring library |
| `public/audio/words/*.mp3` | Recorded word audio | Referenced by `Word.audio`; no orphan files |
| `public/audio/syllables/*.mp3` | Recorded syllable audio | Referenced by `SoundUnit.audio`, `Word.syllableAudio`, drill pools |
| `public/hanzi/<char>.json` | Stroke data | Byte-identical to the upstream file for that character |
| `NOTICE` | Text | Generated from the same `sources.json` as `credits.json` |

## Validation (run by `npm run content:validate`, and in CI/test)

The build fails when any of these is false:

1. Every file parses and matches its schema (zod schemas exported from `src/content/schema.ts`,
   shared by pipeline and app).
2. Every referenced audio or stroke-data path exists on disk; no unreferenced file exists under
   `public/audio` or `public/hanzi`.
3. Every word has `gloss.en` and `gloss.vi` with at least one non-empty sense and a provenance.
4. Every Vietnamese gloss taken from a machine-translated source has `provenance: "mt"`.
5. Every example sentence contains only HSK 1 words plus the allow-list.
6. No word id from the previous committed `words.json` has disappeared without a rename-map
   entry.
7. Every `sourceId` used anywhere resolves to an entry in `credits.json`.
8. Every string in the generated JSON equals its own NFC-normalised form.
9. Each word's `syllables[].chars` concatenate to its `hanzi` and agree with `pinyinNumeric`.
10. Coverage meets SC-003 and SC-004, and shipped audio plus stroke data stay within the size
    budget.

Check 6 applies from the first commit of generated content onward.

The pipeline prints a coverage report (words with recorded audio, words using fallback audio,
characters with stroke data, words with ≥ 1 example, glosses by provenance) that is committed as
`src/content/coverage.json` and backs success criteria SC-003 and SC-004.

## Corrections

A wrong gloss, pinyin or example is fixed by adding an entry to `content-src/overrides.json`
and re-running the pipeline — never by editing generated files or code. An override sets
`provenance: "authored"` on the field it replaces.

## Versioning

`contentVersion` is a date-based string (`YYYY.MM.DD-n`). The app stores the version it last
ran with in learner-state `Meta` so future content migrations can be detected.
