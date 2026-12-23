# content-src — authored content inputs (owner: content engineer, Track B, T013–T016)

| File | What | Provenance |
|---|---|---|
| `sources.json` | Every dataset and attribution-requiring library: URL, licence, attribution, pinned revision | — |
| `lessons.json` | Foundation lessons + 23 vocabulary lessons (5–8 words each, all 150 HSK 1 words) with bilingual titles and notes | authored |
| `foundation.json` | Pinyin foundation units (tones, 21 initials, 36 finals + the apical -i, each with an en/vi hint; tone drill; syllable drill). A drill group is `["zhi1",…]` or `{"syllables":[…],"key":[…]}` — `key` keeps the ids of items from before a group grew (`d-<target>-<rest of key>`); new targets get `d-<target>-<all others>`. Every option in a group has the same tone. | authored |
| `overrides.json` | Reading choices for multi-reading words, gloss selections/corrections, pinyin as taught, excluded example sentences (`examples.exclude`) and per-word preferred ones (`examples.prefer`, which must still pass every filter), id rename map — each with a reason. dictionary notation (~, …, [ ], LT:) and stray capitals in Vietnamese glosses | authored where `text` |
| `gloss-overlaps.json` | Allow-list of senses two words may share (each with a reason; the app never puts such a pair in one question). Validate rejects any other sense shared by two words within a gloss language. Currently empty | authored |
| `review/gloss-sources.json` | Generated: the verbatim source senses of each gloss. A gloss stays `source`/`mt` only if every sense is one of them (whole senses may be dropped); any team wording, including deleting words inside a sense, makes it `authored` | generated |
| `sentence-filter.json` | Names, surnames (an HSK 1 character read as a surname before 先生/小姐/老师, capitalised in pinyin; any unlisted one there drops the sentence) and compositional compounds allowed in example sentences. Sentences are normalised to full-width punctuation without spaces and must end in 。？！ | authored |
| `fetch-manifest.json` | Generated: URL, date, commit, sha256 of every input file of the last build | — |
| `review/vi-glosses.csv` | Generated: every Vietnamese gloss with its provenance and the full CVDICT entry, for owner review | — |

To correct a Vietnamese gloss after review: add `"words": { "<hanzi>": { "vi": { "text": [...],
"reason": "..." } } }` to `overrides.json` and run `npm run content:build`.

Generated static assets: `public/hanzi/<char>.json` (stroke data, byte-identical to
hanzi-writer-data), `public/audio/words/` and `public/audio/syllables/` (audio-cmn, 24 kbit/s).
