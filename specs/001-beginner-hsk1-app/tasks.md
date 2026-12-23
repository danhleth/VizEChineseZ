---

description: "Task list for the Beginner Mandarin Learning App (HSK 1 MVP)"
---

# Tasks: Beginner Mandarin Learning App (HSK 1 MVP)

**Input**: Design documents from `/specs/001-beginner-hsk1-app/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md, design/

**Tests**: Required by the constitution (principle V) and requested by the product owner — unit
tests for `src/core` and `src/db`, one Playwright spec per user story.

**Organization**: Tasks are grouped by user story. File ownership is disjoint between parallel
tracks so several engineers can work at once without touching the same files.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US5)

## Path Conventions

Single project at the repository root: `src/`, `tests/`, `scripts/content/`, `content-src/`,
`public/`. Interface strings live in per-feature namespace files
`src/i18n/locales/{en,vi}/<namespace>.json` so parallel stories never edit the same catalogue.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: A running, type-checked, testable skeleton in which every later task only fills in
its own folder. One engineer, done first.

- [x] T001 Initialise the Vite + React + TypeScript (strict, `noUncheckedIndexedAccess`) project at the repository root: `package.json`, `tsconfig*.json`, `vite.config.ts`, `index.html`, `src/app/main.tsx`; add npm scripts `dev`, `build`, `preview`, `typecheck`, `test`, `test:e2e`, `content:build`, `content:validate` exactly as named in quickstart.md
- [x] T002 Install runtime dependencies pinned per research.md §2 (react, react-dom, react-router, dexie, dexie-react-hooks, ts-fsrs, hanzi-writer, i18next, react-i18next, zod) and dev dependencies (vite-plugin-pwa, vitest, fake-indexeddb, @playwright/test, pinyin-pro, hanzi-writer-data, tsx or equivalent runner for `scripts/content`) in `package.json`
- [x] T003 [P] Configure Vitest (`vitest.config.ts`, `tests/unit/setup.ts` with fake-indexeddb) and Playwright (`playwright.config.ts`: chromium phone viewport 390×844 and desktop 1280×800 projects, webServer = `npm run preview` on a fixed port, `tests/e2e/` directory)
- [x] T004 Create the app shell and router in `src/app/` (`App.tsx`, `router.tsx`, `Shell.tsx`) with every route from contracts/ui-routes.md wired to a lazy-loaded placeholder screen exported from `src/features/<name>/index.tsx` (today, lesson, review, foundation, character, words, progress, settings, credits) plus a not-found screen; primary navigation present but unstyled
- [x] T005 [P] Set up i18n in `src/i18n/index.ts` with per-feature namespaces loaded from `src/i18n/locales/{en,vi}/<namespace>.json`; create `common.json` (navigation, generic actions) in both languages; language is driven by the settings store with English default
- [x] T006 [P] Add a smoke test `tests/e2e/smoke.spec.ts` (app loads, each primary navigation item reaches its placeholder) and confirm `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` all pass on the skeleton

**Checkpoint**: skeleton builds, type-checks and is navigable.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Design system, content, and learning core that every story needs. Three parallel
tracks with disjoint ownership.

**⚠️ CRITICAL**: No user story work begins until this phase is complete.

### Track A — Design system (owner: designer/UI engineer; files: `src/ui/`)

- [x] T007 [P] Port `specs/001-beginner-hsk1-app/design/tokens.css` unchanged into `src/ui/tokens.css`, add `src/ui/base.css` (reset, typography, light/dark, reduced-motion) and self-host the chosen Latin font(s) via their npm packages; import both from `src/app/main.tsx`
- [x] T008 [P] Build layout and navigation components per design.md in `src/ui/layout/` (`AppShell`, bottom bar for phones, side rail for wide screens, `SessionFrame` for full-screen flows with exit) and apply them in `src/app/Shell.tsx`
- [x] T009 [P] Build generic components per design.md in `src/ui/components/`: `Button`, `Card`, `ProgressBar`, `StatTile`, `Dialog` (confirm), `SearchField`, `ListRow`, `Toggle`, `SegmentedControl`, `Slider`, `EmptyState`, `Badge` — each with all specified states, keyboard support and accessible names
- [x] T010 [P] Build learning components per design.md in `src/ui/learning/`: `Hanzi` (system CJK stack, display size variants), `PinyinText` (honours show/hide with reveal), `GlossBlock` (en / vi / both, machine-translated marker with accessible label), `AudioButton` (idle / playing / unavailable), `WordCard` (hanzi, pinyin, glosses, audio, example, character links), `QuizOption` (default / selected / correct / wrong), `GradeButtons` (four grades each with interval label, keys 1–4), `ToneShape` (pitch diagram per tone), `StreakBadge`
- [x] T011 [P] Add a development-only gallery route `/dev/gallery` in `src/ui/gallery/` rendering every component in every state in both themes and both languages, for design review

### Track B — Content pipeline (owner: content/data engineer; files: `content-src/`, `scripts/content/`, `src/content/`, `public/audio/`, `public/hanzi/`, `NOTICE`)

- [x] T012 [P] Define zod schemas and TypeScript types for all content entities in `src/content/schema.ts` exactly per data-model.md and contracts/content-schema.md, and typed loaders/lookup helpers in `src/content/index.ts` (word by id, words by lesson, character by char, lessons in order, sounds, credits)
- [x] T013 [P] Write `content-src/sources.json` (every dataset and attribution-requiring library with URL, licence, licence URL, attribution text, usedFor, modified flag, per research.md §2–§3) and `scripts/content/fetch-sources.ts` that downloads pinned revisions of each dataset into git-ignored `.cache/`, each into its own directory, recording the commit or date fetched
- [x] T014 Implement `scripts/content/build-words.ts`: read the 150-word HSK 1 list (complete-hsk-vocabulary `wordlists/exclusive/old/1.json`), take pinyin and numeric pinyin and 1–3 concise English senses (`provenance: "source"`), join Vietnamese senses from CVDICT (`provenance: "mt"`), derive `pinyinPlain` and `chars`, apply `content-src/overrides.json`, and emit `src/content/words.json`; also emit `content-src/review/vi-glosses.csv` listing all Vietnamese glosses for owner review
- [x] T015 [P] Author `content-src/lessons.json`: order all 150 words into themed lessons of 5–8 words (greetings, people and pronouns, numbers, time and dates, family, food and drink, places, verbs of daily life, question words, measure and function words, …) sequenced so earlier lessons unlock simple sentences, each with a bilingual title and an optional short bilingual note (`provenance: "authored"`); every word in exactly one lesson
- [x] T016 [P] Author `content-src/foundation.json`: foundation units for the 21 initials, the finals, the four tones plus neutral, a tone drill and a syllable drill, with bilingual explanations (`provenance: "authored"`), sound lists and drill pools (targets with confusable distractors) following standard Hanyu Pinyin
- [x] T017 Implement `scripts/content/build-characters.ts`: collect every distinct character in the word list, copy its stroke file byte-for-byte from `node_modules/hanzi-writer-data/` to `public/hanzi/<char>.json`, join radical / decomposition / etymology from Make Me a Hanzi `dictionary.txt`, and emit `src/content/characters.json`
- [x] T018 Implement `scripts/content/build-sentences.ts`: from Tatoeba Mandarin sentences with English and Vietnamese links, keep only sentences whose every segmented word is in the HSK 1 list plus the allow-list, prefer short sentences, attach up to two per word with pinyin (pinyin-pro), translations and source ids, and merge them into `src/content/words.json`
- [x] T019 Implement `scripts/content/build-audio.ts`: compute the set of word recordings and syllable recordings the course references, copy them from audio-cmn (24 kbit/s variant) into `public/audio/words/` and `public/audio/syllables/`, set `Word.audio` (null for words without a recording) and `Word.syllableAudio`, write `src/content/foundation.json` with resolved sound paths, and report total audio size against the 15 MB precache budget
- [x] T020 Implement `scripts/content/build-credits.ts` (emits `src/content/credits.json` and `NOTICE` from `sources.json`) and `scripts/content/validate.ts` implementing all seven checks of contracts/content-schema.md plus `src/content/coverage.json`; wire both into `npm run content:build` / `content:validate`
- [x] T021 Run the full pipeline, commit the generated content, and add `tests/unit/content.test.ts` asserting the contract guarantees (150 words, ids unique, every word has en + vi gloss and audio or syllable fallback, every referenced file exists, lessons 5–8 words, SC-003 and SC-004 thresholds met from `coverage.json`)

### Track C — Learning core and storage (owner: core engineer; files: `src/core/`, `src/db/`, `src/audio/`, `tests/unit/`)

- [x] T022 [P] Implement the clock and day utilities in `src/core/clock.ts` and `src/core/day.ts` (injectable `now()`, learner-local `YYYY-MM-DD`, day difference) with tests in `tests/unit/day.test.ts` covering midnight, time-zone and DST edges
- [x] T023 [P] Implement the Dexie schema and typed repositories in `src/db/schema.ts` and `src/db/repos/*.ts` for every learner-state entity in data-model.md (cards indexed by `due` and `wordId`, review logs, lesson progress, character practice, drill results, day activity, settings singleton with defaults, meta), with tests in `tests/unit/db.test.ts`
- [x] T024 Implement the scheduler wrapper in `src/core/scheduler.ts` over ts-fsrs (read the installed package's README/types for the v6 API): create a card, preview the four grade outcomes with human-readable intervals, apply a grade returning the updated card and a review-log record; tests in `tests/unit/scheduler.test.ts` (intervals grow on success, shrink on "again", deterministic with fixed clock)
- [x] T025 Implement card lifecycle rules in `src/core/cards.ts`: recognition card on lesson completion, listening card when recognition first reaches Review, production card when listening first reaches Review, word status (not started / learning / learned / well-known per data-model.md); tests in `tests/unit/cards.test.ts`
- [x] T026 Implement the review session queue in `src/core/session.ts`: select due cards up to session size, never two cards of the same word in one session, requeue "again" cards until recalled, resumable after exit; tests in `tests/unit/session.test.ts` including a large backlog
- [x] T027 [P] Implement quiz generation in `src/core/quiz.ts`: for a lesson's words produce a mixed sequence (meaning recognition, listening, pinyin/tone recall, character recognition) with plausible distractors drawn from the course, re-ask missed items until correct, deterministic under a seeded random source; tests in `tests/unit/quiz.test.ts`
- [x] T028 [P] Implement streak, daily-limit and progress statistics in `src/core/progress.ts` (current and best streak from day activity, new-words-today versus limit, words learned, characters practised, review accuracy, HSK 1 completion) with tests in `tests/unit/progress.test.ts`
- [x] T029 [P] Implement word search in `src/core/search.ts` (hanzi, toned or toneless pinyin with or without spaces, English and Vietnamese with diacritic-insensitive matching, status filter) with tests in `tests/unit/search.test.ts`
- [x] T030 Implement the backup codec and import/export service in `src/core/backup.ts` and `src/db/backup.ts` per contracts/backup-format.md (zod validation, version check, atomic replace in one transaction, dropped-unknown-id count); tests in `tests/unit/backup.test.ts` including round-trip equality and every rejection case
- [x] T031 Implement application services tying storage to core in `src/db/services.ts` (`completeLesson`, `gradeCard`, `recordDrill`, `recordCharacterPractice`, `getTodaySummary`, `updateSettings`) — each write completes before resolving — and React hooks in `src/db/hooks.ts` (`useSettings`, `useTodaySummary`, `useDueCount`, `useWordStatus`); tests in `tests/unit/services.test.ts`
- [x] T032 [P] Implement the audio player in `src/audio/player.ts` and `src/audio/useAudio.ts`: play a recorded file at the settings rate; fallback chain for words (recording → device `zh-CN` voice if present → per-syllable recordings in sequence); sentences via device voice only; reports `unavailable` when nothing can play; never throws on autoplay rejection; tests for chain selection in `tests/unit/audio.test.ts`

**Checkpoint**: design system reviewable in the gallery; content generated and validated; core
logic green under unit tests. User stories can start.

---

## Phase 3: User Story 1 — Daily learn-and-review loop (Priority: P1) 🎯 MVP

**Goal**: From a fresh install the learner can take a vocabulary lesson, pass its quiz, and
review the words on later days, with a Today screen that drives the loop.

**Independent Test**: quickstart.md "US1 — Daily loop".

### Tests for User Story 1

- [x] T033 [US1] Write `tests/e2e/us1-daily-loop.spec.ts` covering all eight steps of the US1 scenario in quickstart.md (first-run Today, lesson word cards, wrong answer re-asked, completion, persistence across reload, clock advanced one day → due reviews, "again" returns in session, interval labels on grades, streak, daily-limit notice) using Playwright clock control; it must fail before implementation

### Implementation for User Story 1

- [x] T034 [P] [US1] Build the Today screen in `src/features/today/` (due count, next lesson or foundation unit, streak, single primary action, next-due time, done and limit-reached states, first-run state, all-lessons-complete state) with strings in `src/i18n/locales/{en,vi}/today.json`
- [x] T035 [P] [US1] Build the path overview in `src/features/lesson/PathScreen.tsx` (`/learn`): foundation units then HSK 1 lessons in order with status, none locked; strings in `src/i18n/locales/{en,vi}/lesson.json`
- [x] T036 [US1] Build the lesson flow in `src/features/lesson/LessonScreen.tsx` and supporting files: intro with optional note → word cards one at a time using `WordCard` → mixed quiz from `src/core/quiz.ts` with immediate feedback and re-asking → summary; persists start and completion through `completeLesson`; daily-limit confirmation; resumes or restarts cleanly after exit
- [x] T037 [US1] Build the review session in `src/features/review/`: prompt per direction (hanzi → meaning, audio → meaning, meaning → hanzi), reveal, `GradeButtons` with previewed intervals, in-session requeue, progress indicator, exit keeping grades, end summary, keyboard (Space reveal, 1–4 grade); strings in `src/i18n/locales/{en,vi}/review.json`
- [x] T038 [US1] Make T033 pass; verify by hand at phone and desktop widths in both themes; fix any contrast, overflow or focus issue found

**Checkpoint**: the MVP is usable end to end.

---

## Phase 4: User Story 2 — Pinyin and tones foundation (Priority: P2)

**Goal**: The learner can hear and study initials, finals and tones and drill their ear.

**Independent Test**: quickstart.md "US2 — Pinyin and tones".

- [x] T039 [P] [US2] Write `tests/e2e/us2-foundation.spec.ts` covering the US2 scenario (sound activates audio, tones view shows four tones plus neutral with shapes, tone drill and syllable drill run to a stored score); must fail first
- [x] T040 [P] [US2] Build foundation unit screens in `src/features/foundation/UnitScreen.tsx`: tappable sound grid with audio and hints for initials and finals; tones view with `ToneShape`, tone marks and same-syllable comparison; bilingual explanations; strings in `src/i18n/locales/{en,vi}/foundation.json`
- [x] T041 [US2] Build the drill flow in `src/features/foundation/DrillScreen.tsx` for tone and syllable drills: play, replay, choose, immediate feedback, skip when audio unavailable, final score saved through `recordDrill`, unit marked complete
- [x] T042 [US2] Make T039 pass and verify by hand with sound on a real browser

---

## Phase 5: User Story 3 — Character stroke order and writing (Priority: P3)

**Goal**: The learner can watch stroke order and write each character with guidance.

**Independent Test**: quickstart.md "US3 — Characters".

- [x] T043 [P] [US3] Write `tests/e2e/us3-characters.spec.ts` covering the US3 scenario (animation plays and replays; scripted pointer strokes complete the quiz with a mistake count; practice recorded; components shown when present); must fail first
- [x] T044 [P] [US3] Build a Hanzi Writer wrapper in `src/features/character/Writer.tsx` that lazy-loads hanzi-writer, loads stroke data from `/hanzi/<char>.json`, exposes animate / replay / quiz with hint-after-misses and completion callback with mistake count, themed with the design tokens, sized responsively, and exposes `data-testid="writer-target"`
- [x] T045 [US3] Build the character screen in `src/features/character/CharacterScreen.tsx`: animation, writing quiz, radical / components / etymology hint when present, words using the character, no-stroke-data state; records practice through `recordCharacterPractice`; strings in `src/i18n/locales/{en,vi}/character.json`
- [x] T046 [US3] Make T043 pass and verify touch drawing by hand at phone width

---

## Phase 6: User Story 4 — Word list and progress (Priority: P4)

**Goal**: The learner can look up any course word and see how far they have come.

**Independent Test**: quickstart.md "US4 — Words and progress".

- [x] T047 [P] [US4] Write `tests/e2e/us4-words-progress.spec.ts` covering the US4 scenario (search by hanzi, toneless pinyin, English, Vietnamese; status filter; progress figures equal what the test did); must fail first
- [x] T048 [P] [US4] Build the word list and word detail in `src/features/words/` using `src/core/search.ts`: search-as-you-type, status filter, learned status per row, detail with `WordCard`, per-direction review status and character links; strings in `src/i18n/locales/{en,vi}/words.json`
- [x] T049 [P] [US4] Build the progress screen in `src/features/progress/` from `src/core/progress.ts`: words learned, characters practised, review accuracy, current and best streak, HSK 1 completion, first-run empty state; strings in `src/i18n/locales/{en,vi}/progress.json`
- [x] T050 [US4] Make T047 pass and verify by hand

---

## Phase 7: User Story 5 — Personalise, protect and install (Priority: P5)

**Goal**: Settings, backup and restore, credits, and install/offline behaviour.

**Independent Test**: quickstart.md "US5 — Personalise, protect, install".

- [x] T051 [P] [US5] Write `tests/e2e/us5-settings-offline.spec.ts` covering the US5 scenario (gloss language, interface language, hide pinyin, export → clear → import round trip, corrupted import rejected, offline reload with review and audio against the production preview, credits list complete); must fail first
- [x] T052 [P] [US5] Build the settings screen in `src/features/settings/`: gloss languages, interface language, daily new words, pinyin visibility, audio speed, session size, export (download file), import (file picker, validation message, replace confirmation, dropped-record count); strings in `src/i18n/locales/{en,vi}/settings.json`
- [x] T053 [P] [US5] Build the credits screen in `src/features/credits/` from `src/content/credits.json`, including the explanation of machine-translated and team-authored content; strings in `src/i18n/locales/{en,vi}/credits.json`
- [x] T054 [US5] Configure vite-plugin-pwa in `vite.config.ts`: web app manifest (name, icons in `public/icons/`, theme colours from tokens, standalone display), precache of app shell, content, `public/hanzi/**` and `public/audio/**`, update prompt in `src/app/pwa.ts`; confirm total precache size against the 15 MB budget
- [x] T055 [US5] Make T051 pass and verify install and offline use by hand from `npm run preview`

---

## Phase 8: Polish & Cross-Cutting Concerns

- [x] T056 [P] Accessibility pass across all screens: keyboard-only walkthrough, focus order and visible focus, accessible names on icon controls, contrast in both themes, reduced motion, text scaling to 200%; fix findings in the owning feature folders
- [x] T057 [P] Translation completeness check: add `tests/unit/i18n.test.ts` asserting every key exists in both languages for every namespace, and scan screens for hard-coded strings (SC-009)
- [x] T058 [P] Performance check on the production build: initial JS ≤ 300 KB gzipped, route-level splitting effective, hanzi-writer and drill code lazy-loaded; record measurements in `specs/001-beginner-hsk1-app/quickstart.md` under a "Measured" heading
- [x] T059 Write the root `README.md` (what it is, run commands, content pipeline, data licences pointing to `NOTICE`)
- [x] T060 Independent QA: a reviewer who did not implement the features walks all five quickstart scenarios in a real browser at phone and desktop sizes, in both interface languages and both themes, and files findings against spec requirement ids in `specs/001-beginner-hsk1-app/qa-report.md`
- [x] T061 Fix QA findings, re-run the full release gate from quickstart.md, and update `qa-report.md` with the re-test result
- [x] T062 Second fix round after QA re-verification (M-7 no shared senses and quiz confusables, M-8 done-after-busy state, daily study time setting, m-18 to m-24) across `src/core`, `src/db`, `src/features`, `content-src/`, `scripts/content/`; gate re-run by the product owner: typecheck clean, 336 unit, content:validate, 142/142 end-to-end
- [x] T063 Final independent verification appended to `specs/001-beginner-hsk1-app/qa-report.md` (verdict: ship; no blocker or major open); SC-002 and SC-005 amended in `spec.md`
- [ ] T064 Open minors from the final verification, not yet fixed: m-25 failed cards return too soon at the end of a session (`src/core/session.ts`), m-27 a 1-card session when 31 or 61 are due, m-30 done-after-busy copy does not give its reason, m-31 the 20-minute description should say 7–8 weeks (`src/i18n/locales/*/settings.json`); also m-26 (examples for 看 and 太 use senses the gloss no longer lists)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 Setup**: no dependencies; T001 → T002 → (T003, T005 in parallel) → T004 → T006
- **Phase 2 Foundational**: after Phase 1. Tracks A, B, C run in parallel.
  - Track A needs `design/tokens.css` and `design/design.md`.
  - Track B: T012, T013 first; T014 → T018, T019 (both edit generated word data, run in sequence); T015, T016 in parallel with pipeline scripts; T017 after T013; T020 → T021 last.
  - Track C: T022, T023 first; T024 → T025 → T026; T027–T029, T032 in parallel; T030 after T023; T031 after T024–T028. Track C codes against `src/content/schema.ts` types (T012) and may use a small fixture until T021 lands.
- **Phase 3 US1**: after all of Phase 2.
- **Phases 4–7 (US2–US5)**: after Phase 3; independent of each other, run in parallel.
- **Phase 8**: after all stories.

### User Story Dependencies

- **US1**: foundation only.
- **US2**: foundation only (sequenced after US1 so the path overview exists to link from).
- **US3**: foundation only; US1's word card already links to `/character/:char`.
- **US4**: foundation only; figures are richer once US1 produces data.
- **US5**: foundation only; settings values are already consumed by shared components, this story adds the screens and the PWA configuration.

### Parallel Opportunities

- Phase 2: three tracks at once (A: T007–T011; B: T012–T021; C: T022–T032).
- After US1: four stories at once, each confined to `src/features/<name>/`,
  `src/i18n/locales/*/<name>.json` and its own `tests/e2e/us<n>-*.spec.ts`. Only T054 touches a
  shared file (`vite.config.ts`).
- Phase 8: T056–T058 in parallel.

## Parallel Example: after User Story 1

```text
Engineer 1: T039–T042 (US2, src/features/foundation)
Engineer 2: T043–T046 (US3, src/features/character)
Engineer 3: T047–T050 (US4, src/features/words + src/features/progress)
Engineer 4: T051–T055 (US5, src/features/settings + src/features/credits + PWA config)
```

## Implementation Strategy

### MVP First

Phases 1–3 deliver the daily loop: lessons, quizzes and scheduled review over the whole HSK 1
list. Stop and validate US1 before adding anything.

### Incremental Delivery

Each later story adds one capability and leaves the app releasable: US2 (sounds), US3 (writing),
US4 (lookup and progress), US5 (settings, backup, install). Phase 8 is the release gate.

### Definition of Done (every story)

Its e2e spec passes; `npm run typecheck`, `npm test`, `npm run build` pass; the story has been
exercised in a real browser at phone and desktop widths; no hard-coded interface strings.
