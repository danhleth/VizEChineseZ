# Data Model: Beginner Mandarin Learning App (HSK 1 MVP)

Two separate worlds: **content** (static, generated at build time, identical for every learner,
read-only at runtime) and **learner state** (on-device, mutable, exportable). Learner state
refers to content by stable ids only, so content can be corrected without invalidating progress.

## Content (static, generated)

### Word

| Field | Type | Notes |
|---|---|---|
| `id` | string | Stable id: `w-` + simplified hanzi (e.g. `w-爱`). Never renumbered |
| `hanzi` | string | Simplified |
| `pinyin` | string | Tone marks, as taught (e.g. `bú kèqi`) |
| `pinyinNumeric` | string | Tone numbers (`bu2 ke4 qi5`) |
| `pinyinPlain` | string | Lower-case, no tones, no spaces — for search |
| `syllables` | `{ text; tone: 1–5; chars }[]` | One entry per spoken syllable: tone-marked text, tone number (5 = neutral), and the character(s) it covers (one, or more for erhua such as 哪儿 nǎr). `chars` concatenated equals `hanzi` |
| `gloss.en` | `Gloss` | English meaning(s) |
| `gloss.vi` | `Gloss` | Vietnamese meaning(s) |
| `pos` | string[] | Part-of-speech tags from source, may be empty |
| `hsk` | number | `1` in v1 |
| `chars` | string[] | Characters in order |
| `audio` | string \| null | Path of recorded MP3, or null → fallback chain |
| `syllableAudio` | string[] | Paths of per-syllable recordings for fallback |
| `examples` | `Example[]` | 0–2 graded sentences |
| `lessonId` | string | The lesson that introduces it |

`Gloss` = `{ text: string[]; provenance: "source" | "mt" | "authored"; sourceId: string }`.
`text` holds 1–3 short senses. `provenance: "mt"` (machine-translated) MUST be shown to the
learner with a marker (FR-007).

All pinyin and Vietnamese strings are NFC-normalised (the interface fonts carry precomposed
letters only).

Validation: every word has non-empty `hanzi`, `pinyin`, `gloss.en.text`, `gloss.vi.text`; every
entry of `chars` exists in Characters; `lessonId` exists; each word belongs to exactly one lesson.

### Example

`{ zh: string; pinyin: string; en: string | null; vi: string | null; provenance; sourceId; ref }`
— `ref` is the source sentence id for attribution. Only sentences whose every word is in the
HSK 1 list (plus punctuation, numerals and names allow-list) are kept.

### Character

| Field | Type | Notes |
|---|---|---|
| `char` | string | Key |
| `strokeData` | string \| null | Path under `/hanzi/`, null if none exists |
| `strokeCount` | number \| null | |
| `radical` | string \| null | |
| `decomposition` | string \| null | Ideographic description sequence |
| `etymology` | object \| null | Type and semantic/phonetic hint from source |
| `words` | string[] | Word ids using this character |

### Lesson

`{ id; stage: "foundation" | "hsk1"; order: number; title: {en, vi}; theme; wordIds: string[];
unitId?: string; note?: { en, vi, provenance: "authored" } }`

Vocabulary lessons hold 5–8 word ids. Foundation lessons reference a `FoundationUnit` instead.

### FoundationUnit and SoundUnit

`FoundationUnit` = `{ id; kind: "initials" | "finals" | "tones" | "tone-drill" |
"syllable-drill"; title; body: { en, vi, provenance: "authored" }; soundIds: string[];
drillPool?: DrillItem[] }`.

`SoundUnit` = `{ id; kind: "initial" | "final" | "tone" | "syllable"; label; pinyin;
audio: string; hint?: { en, vi } }`. A `DrillItem` names a target syllable recording and its
distractors (other tones of the same syllable, or confusable syllables).

### Source (credits)

`{ id; name; url; license; licenseUrl; attribution; usedFor; modified: boolean }` — one per
dataset or attribution-requiring library; drives the credits page and NOTICE (FR-029).

## Learner state (on-device)

### ReviewCard

| Field | Type | Notes |
|---|---|---|
| `id` | string | `${wordId}:${direction}` |
| `wordId` | string | → Word |
| `direction` | `"recognition" \| "listening" \| "production"` | hanzi→meaning, audio→meaning, meaning→hanzi |
| `due` | timestamp | Indexed |
| scheduler memory | — | Stability, difficulty, state, reps, lapses, last review, as defined by the scheduler library; stored verbatim |
| `createdAt` | timestamp | |

State transitions (from the scheduler): New → Learning → Review ⇄ Relearning.

Staggered introduction (keeps daily load within SC-002): completing a lesson creates the
`recognition` card for each word; the `listening` card is created once the recognition card is
in Review with a scheduled interval of at least 7 days; the `production` card once the listening
card is (a missing sibling is re-created under the same rule). Two directions of the same word
in one session have at least 5 other cards between them where the session allows; otherwise
the later one goes as far away as it can (the end of the session), so a day whose due count fits
in one session is cleared by one session. A sibling waits for a later session only when the
session would otherwise hold nothing but that word's cards. Within a session, a graded card
whose next review falls within the hour (an "again", or the short learning step that follows
it) comes back in the same session until its next review is further away, so no "1 more"
session is left for later that day.

### ReviewLog

`{ id (auto); cardId; wordId; direction; reviewedAt; grade: 1|2|3|4; stateBefore; dueBefore;
dueAfter; elapsedMs }` — append-only; source of accuracy statistics. Accuracy = share of
reviews graded ≥ 2 (hard or better) among cards that were in Review state.

### LessonProgress

`{ lessonId; status: "started" | "completed"; startedAt; completedAt; quizScore: { correct,
total } }` — a lesson can be re-taken; the best score is kept, completion is never revoked.

### CharacterPractice

`{ char; timesPractised; lastPractisedAt; bestMistakes }`

### DrillResult

`{ id (auto); unitId; kind; takenAt; correct; total }`

### DayActivity

`{ day: "YYYY-MM-DD" (learner's local day); newWords; reviews; lessonsCompleted; active:
boolean }` — one row per local day with any activity. Streak = consecutive `active` days ending
today or yesterday; best streak is derived from the same rows. `newWords` enforces the daily
new-word limit (FR-003).

### Settings (single record)

| Field | Default |
|---|---|
| `glossLanguages`: `("en" \| "vi")[]` (non-empty) | `["en","vi"]` |
| `uiLanguage`: `"en" \| "vi"` | `"en"` |
| `dailyNewWords`: 1–50 | `10` |
| `showPinyin`: boolean | `true` |
| `audioRate`: 0.5–1.25 | `1` |
| `sessionSize`: reviews per session, 10–100 | `30` |
| `dailyStudyMinutes`: `15 \| 20 \| 30`, the learner's daily study time | `15` |

`dailyStudyMinutes` sets when a day is busy: the day's review workload (grades given today at
the learner's pace, plus the reviews still due today) is above the study time minus one lesson
(7 minutes), i.e. above 8, 13 or 23 minutes. A settings record or backup without the field
reads as 15.

### Meta

`{ schemaVersion; contentVersion; createdAt; lastExportAt }`

## Rules that span entities

- Word status has three values: **not started** (no card), **learning** (a recognition card
  exists), **well-known** (the recognition card is in Review with a scheduled interval of 21
  days or more AND was created at least 21 days ago: demonstrated retention). A word is **learned** when it is learning or well-known; the word-list filter
  offers not started / learned / learning / well-known (FR-021).
- HSK 1 completion % = learned words ÷ total HSK 1 words.
- Deleting or renaming a content id is a breaking content change: the pipeline's validation
  fails the build if an id present in the previous content version disappears without an entry
  in a rename map.
- Import replaces all learner-state tables atomically (one transaction) after validation; on any
  error nothing changes (FR-026).
- Unknown card or lesson ids found in an imported file (content since removed) are dropped and
  reported to the learner, not fatal.

## Scheduling decisions confirmed during implementation (2026-12-22)

- Scheduler: ts-fsrs 6 with the library's default model and parameters, maximum interval capped
  at 365 days so every word resurfaces at least yearly.
- New recognition cards, and sibling cards when unlocked, become due from the next local day
  (the lesson quiz is the same-day practice).
- Learning and relearning cards are due at their exact instant; new and review cards are due for
  the whole local day their due time falls on.
- A sibling card is created whenever a card is in Review and the next direction is missing
  (normally the first time; also repairs a sibling dropped by an import).
- Only "again" requeues a card within a session; "hard" counts as recalled.
- A day is active (streak) when a lesson, drill or foundation unit is completed or any review
  is graded. If the device clock moves backwards, grades are applied no earlier than the card's
  last review, and future-dated day rows are ignored for the current streak until the clock is
  corrected.
- Review accuracy is `null` (shown as "—") until at least one card in Review state has been
  reviewed.
- Persistent storage is requested after the learner's first completed lesson, not at start-up.

## Content schema as built (2026-12-22)

`src/content/schema.ts` is the authoritative shape; differences from the sketch above:

- `Source.url` may be null (the team-authored credit only); `Source.usedFor` is `{ en, vi }`.
- `DrillItem` is `{ id, target, distractors }`, all SoundUnit ids.
- `Etymology` is `{ type, hint, semantic, phonetic }`.
- `SoundUnit.pinyin` is the syllable actually heard in the recording.
- `Example.ref` is the Tatoeba id of the Mandarin sentence; examples carry no per-syllable data.
- `Coverage.contentHash`: `contentVersion` changes only when this hash changes.
- Words with a recording and a neutral-tone syllable have an empty `syllableAudio` (the source
  has no usable neutral-tone syllable recordings); the eight words without their own recording
  (北京 不客气 出租车 打电话 火车站 说话 下雨 中国) have a complete fallback sequence.
- The course has 9 foundation lessons followed by 23 vocabulary lessons (32 in all).
