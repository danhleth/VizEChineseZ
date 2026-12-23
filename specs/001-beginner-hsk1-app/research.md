# Research: Beginner Mandarin Learning App (HSK 1 MVP)

Date: 2026-12-22. Evidence labels: **[verified]** = checked directly during planning (package
registry, repository contents, or file download); **[reported]** = from the libraries
researcher's report, which itself distinguished verified from inferred; **[unverified]** = not
yet confirmed, with the mitigation stated.

## 1. Fork an existing app, or assemble from parts?

**Decision: assemble a thin app from maintained libraries and open datasets, and borrow ideas
(not code wholesale) from two existing projects. Do not fork.**

### What exists (existing-apps researcher, GitHub REST API + READMEs; nothing was built or run)

| Project | Licence | State | Fit for a zero-knowledge beginner | Outcome |
|---|---|---|---|---|
| kantord/LibreLingo (2.6k★) | AGPL-3.0 | Archived, unmaintained | Course engine, no good Chinese course | Rejected |
| LuteOrg/lute-v3 (1.7k★) | MIT | Maintained | Reading tool for intermediate learners | Rejected for v1 |
| simjanos-dev/LinguaCafe (1.5k★) | GPL-3.0 | Stale since 2025-03 | Reading/vocabulary, heavy server stack | Rejected |
| krmanik/Anki-xiehanzi (444★) | No code licence; some data non-commercial | Active | Anki decks, not an app | Rejected |
| s-mberli/hsknest (6★) | AGPL-3.0 | Active | FSRS, HSK 3.0, graded stories; server app with accounts | Ideas only |
| ray-pH/wenbun (46★) | Apache-2.0 (manifest says MIT) | Active | Character writing + FSRS only | **Reference** for wiring Hanzi Writer to FSRS |
| ItsCogo-lab/VividHanzi (4★) | MIT code, data under source licences | 3 months old, one maintainer | Closest match — see below | **Reference**, not base |

No mature, widely used open-source app offers the beginner path the spec describes (pinyin and
tones primer → ordered lessons → review → writing → progress).

### Why the closest candidate is not forked

Read directly from its `package.json`, README and `docs/ARCHITECTURE.md` (static reading only):

| Our v1 need | What the candidate has |
|---|---|
| FSRS scheduling (ts-fsrs) | A home-grown level-based scheduler its own docs call "simple, replaceable"; ts-fsrs is not a dependency |
| Recorded audio with fallbacks | `features/audio` is listed as "(Future)" |
| Pinyin and tones foundation | None |
| Ordered short lessons | Study *sets* with Learn/Study sessions; no lesson path |
| English + Vietnamese glosses with provenance | English data; own typed UI dictionary (English active, Spanish ready); no Vietnamese, no provenance flag |
| Local-first with export/import, no accounts | localStorage + IndexedDB cache, plus Supabase accounts and sync we would remove |
| Our own visual design | Tailwind utility styling throughout, to be replaced |
| HSK 1 scope | HSK 1–4, topics, custom sets, dictionary runtime — scope we would delete (principle VI) |

What it does share with our plan is the same third-party parts (React, Vite, hanzi-writer,
hanzi-writer-data, pinyin-pro, fake-indexeddb, Vitest), which we get by depending on them
directly. A fork would therefore mean replacing the scheduler, storage shape, content model,
session flow and styling while carrying and then deleting features outside our scope.

**Worth borrowing as reference**: its dataset-pipeline layout (`scripts/dataset/` with fetch →
build → validate) and `docs/DATA_SOURCES.md` as a cross-check on data licences; wenbun's
writing-practice-with-FSRS integration.

### Limits of this evidence

A hands-on spike (clone, install with scripts disabled, run its type-check and tests, read the
scheduler and practice code) was planned and **was not run**: the session's automated safety
check blocked executing that third-party repository. The decision above rests on the
researcher's README-level survey plus a static read of three files. It is robust to that gap
because it turns on features the candidate's own documentation says are absent, not on its code
quality. If the owner wants the spike run, the decision can be revisited before Phase 3.

**Alternatives considered**: fork VividHanzi (rejected above); build on Anki decks (not an app,
licence problems); adopt a general language-learning platform (none suits a beginner or the
local-first constraint).

## 2. Reuse inventory — libraries

| Capability | Decision | License | Evidence | Alternatives considered |
|---|---|---|---|---|
| Spaced repetition | **ts-fsrs 6.0.1** | MIT | [verified] registry; updated 2026-11 | SM-2 (`supermemo`): older algorithm, less maintained. Writing our own: forbidden by principle I |
| Stroke-order animation and writing quiz | **hanzi-writer 3.7.3** | MIT | [verified] registry | None comparable; building stroke matching in-house would be weeks of work |
| Stroke data | **hanzi-writer-data 2.0.1**, per-character files copied unmodified into the app | Arphic Public License | [verified] registry license field `SEE LICENSE IN ARPHICPL.TXT` | Loading from a CDN: breaks offline (principle III) |
| On-device storage | **Dexie 4.4** (+ dexie-react-hooks) | Apache-2.0 | [verified] registry | Raw IndexedDB: verbose, error-prone. localStorage: too small, no indexes |
| Offline + install | **vite-plugin-pwa 2.0** (Workbox) | MIT | [verified] registry | Hand-written service worker: reinventing precache/versioning |
| UI framework + build | **React 19 + Vite 8 + TypeScript 7** | MIT / MIT / Apache-2.0 | [verified] registry | Any modern framework would do; React has the widest pool of maintained parts |
| Routing | **react-router 8** | MIT | [verified] registry | — |
| Interface translations | **i18next + react-i18next** | MIT | [verified] registry | Hand-rolled dictionary lookup: acceptable for two languages, but loses plural handling Vietnamese/English differ on |
| Validation (backup files, content) | **zod 4** | MIT | [verified] registry | Hand-written validators |
| Sentence pinyin + segmentation (build time only) | **pinyin-pro 3.29** | MIT | [verified] registry | jieba-wasm (16 MB) only if segmentation proves inadequate |
| Unit / e2e tests | **Vitest 5**, **fake-indexeddb**, **Playwright 1.66** | MIT / Apache-2.0 / Apache-2.0 | [verified] registry | — |

Runtime pinyin conversion is **not needed**: the word list already carries tone-mark and
tone-number pinyin, and toneless search is Unicode normalisation. This removes the researcher's
unverified claim about pinyin-pro's tone conversion from the critical path and keeps ~1 MB out
of the app bundle.

## 3. Reuse inventory — datasets

| Content | Decision | License and obligation | Evidence |
|---|---|---|---|
| HSK 1 word list, pinyin, English glosses | **drkameleon/complete-hsk-vocabulary**, `wordlists/exclusive/old/1.json` | Repository MIT; glosses derive from CC-CEDICT → **CC BY-SA 4.0** (attribute, share-alike on the data) | [verified] file downloads; contains exactly 150 entries with `simplified`, `radical`, `frequency`, `pos`, `forms[].transcriptions.{pinyin,numeric}`, `meanings` |
| Vietnamese glosses | **ph0ngp/CVDICT** (`CVDICT.u8`, CC-CEDICT format) | CC BY-SA 4.0 per README; **machine-translated**, partly hand-checked | [verified] file exists (10.8 MB) and format sampled; quality [reported] as error-prone → every gloss flagged `mt`, visibly marked, correctable via overrides |
| Radical, decomposition, etymology hints | **skishore/makemeahanzi** `dictionary.txt` | LGPL-3.0-or-later; extracted subset stays under LGPL with attribution | [reported] |
| Example sentences with en/vi | **Tatoeba** per-language exports + links | CC BY 2.0 FR (some CC0); attribute Tatoeba and keep sentence ids | [verified] `cmn_sentences.tsv.bz2` export is downloadable; licence [reported] |
| Recorded audio — syllables and words | **hugolpz/audio-cmn** (low-bitrate variants) | CC BY-SA 4.0 per README; attribute both speakers | [verified] repository layout (`18k-abr`, `24k-abr`, `64k`, `96k`; `hsk/`, `syllabs/`); HSK 1 list there has 150 words of which **7 lack a recording**: 下雨, 不客气, 中国, 出租车, 北京, 哪儿, 打电话 |

**Not adopted**: Tatoeba audio (per-contributor licences), `pitchfinder` (GPL-3.0), unlicensed
CC-CEDICT JSON mirrors, the Chinese Grammar Wiki text (licence unconfirmed, possibly
non-commercial — link out only).

## 4. Decisions on open technical questions

### Audio strategy

- **Decision**: recorded MP3 first; fallback chain for anything without a recording:
  (1) device Chinese voice via `speechSynthesis` when one is present, (2) the word's
  per-syllable recordings played in sequence. Example sentences use the device voice only; when
  none exists the sentence audio control is shown as unavailable.
- **Rationale**: 143 of 150 words and all syllables have native-speaker recordings, so the
  fallback matters for 7 words. Syllable sequencing guarantees offline audio for those 7 even on
  a device with no Chinese voice (SC-007); the device voice, where present, handles tone sandhi
  better, so it is tried first.
- **[unverified]** How `speechSynthesis` behaves inside an installed PWA on each platform and
  whether its Chinese voice is available offline. Mitigation: the app never depends on it; QA
  checks it on a real phone.
- **Alternatives**: device voice only (quality and availability vary by device; not guaranteed
  offline); pre-generating audio with a cloud TTS (adds a paid service and a licence question).

### Which audio files ship

- **Decision**: ship only what the course references — the HSK 1 word recordings plus the
  syllables used by the foundation units, drills and word fallbacks — at the 24 kbit/s variant,
  inside the 15 MB precache budget. The pipeline computes the list and reports the total size.
- **Alternative**: all 1,707 syllables (complete pinyin chart) — revisit if the measured size
  allows it.

### Review card directions and workload

- **Decision**: staggered introduction (recognition at lesson completion → listening when
  recognition first reaches Review → production when listening first reaches Review), siblings
  never in the same session.
- **Rationale**: three cards per word created at once would triple day-one reviews and break
  the 15-minute daily session target (SC-002).
- **Alternative**: one card per word with a random direction — loses per-direction memory
  tracking, which is the point of the scheduler.

### Scheduling details

- **Decision**: ts-fsrs with its default parameters and learning steps; the four grade buttons
  show intervals from the library's preview of all four outcomes; "again" cards re-enter the
  current session queue when their short learning step elapses or at the end of the queue,
  whichever comes first. The exact API is taken from the installed package's documentation at
  implementation time, not from memory.
- **Day boundary**: the learner's local calendar day; all time comes from an injected clock so
  scheduling and streaks are testable.

### Vietnamese gloss quality

- **Decision**: take the first one to three senses from CVDICT for each HSK 1 word, flag `mt`,
  show the marker, and allow corrections through `content-src/overrides.json` (which re-labels
  the corrected field `authored`). The pipeline emits a review sheet of all 150 Vietnamese
  glosses so the owner — a Vietnamese reader — can correct them in one pass.
- **Rationale**: no human-quality open Vietnamese HSK list was found; hiding the provenance
  would violate principle IV.

### In-house explanatory text

- **Decision**: lesson notes and pinyin-foundation explanations are written by the team (AI
  agents) in English and Vietnamese, stored in `content-src/` with `provenance: "authored"`, and
  disclosed on the credits page as team-written and reviewable. Factual pinyin inventory
  (initials, finals, tone contours) follows the standard Hanyu Pinyin scheme.

### Fonts

- **Decision**: system-font stack for Chinese text (no CJK webfont download); a self-hosted
  open-licence Latin font that covers both Vietnamese and pinyin diacritics, chosen and verified
  by the designer.

### Licensing posture

- **Decision**: personal use triggers no distribution obligations, but the app is built
  release-ready: NOTICE and credits page from day one, Arphic and LGPL data shipped
  unmodified or as clearly labelled extracts, generated data bundle treated as CC BY-SA 4.0.
  The licence for the app's own code is the owner's choice before any public release.

## 5. What is authored in-house, and why

| Item | Why it cannot be reused |
|---|---|
| HSK 1 lesson sequence and themes | No open, licence-clean beginner sequencing of the HSK 1 list was found |
| Pinyin and tones foundation (text, units, drill pools) | Same; audio is reused |
| Sentence grading script | Open sentences exist but none are graded by level |
| Quiz generation, session queue, streak and progress logic | Product-specific glue around the reused scheduler |
| UI and visual design | Product-specific |
