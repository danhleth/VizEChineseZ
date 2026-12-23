# Implementation Plan: Beginner Mandarin Learning App (HSK 1 MVP)

**Branch**: `001-beginner-hsk1-app` | **Date**: 2026-12-22 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-beginner-hsk1-app/spec.md`

## Summary

A client-only, installable, offline web app that takes a zero-knowledge learner through a pinyin
and tones foundation and the 150-word HSK 1 list in short lessons, with FSRS spaced-repetition
review, stroke-order writing practice, a searchable word list, progress, settings, and
export/import. Glosses and interface in English and Vietnamese.

Technical approach: assemble a thin React + TypeScript app around existing open-source parts
(scheduler, stroke-order engine, storage, PWA tooling) and open datasets (word list, Vietnamese
dictionary, character data, sentences, recorded audio) that a build-time pipeline turns into
static JSON and audio shipped with the app. In-house code is limited to the lesson sequence,
foundation text, quiz/progress logic and the UI. See [research.md](./research.md) for every
choice, its license and its evidence.

## Technical Context

**Language/Version**: TypeScript 7.x (strict), Node 26 for tooling

**Primary Dependencies**: React 19, Vite 8, react-router 8, vite-plugin-pwa 2 (Workbox),
Dexie 4 + dexie-react-hooks, ts-fsrs 6, hanzi-writer 3 + hanzi-writer-data 2, i18next +
react-i18next, zod (backup and content validation). Build-time only: pinyin-pro 3 (sentence
pinyin, segmentation)

**Storage**: IndexedDB (via Dexie) on the learner's device for all learner state; static JSON,
MP3 and stroke-data files shipped with the app for content; JSON file for export/import

**Testing**: Vitest (+ fake-indexeddb) for core logic and storage; Playwright for end-to-end
verification in a real browser at phone and laptop viewports, using its clock control for
time-dependent scheduling

**Target Platform**: Modern evergreen browsers (Safari iOS/macOS, Chrome Android/desktop, Edge,
Firefox), installable as a PWA; static hosting only

**Project Type**: Single-project web application (client-only, no backend)

**Performance Goals**: interactive within 3 s of opening after install on a mid-range phone;
tap/key feedback within 100 ms; initial JS ≤ 300 KB gzipped (route-level code splitting)

**Constraints**: fully offline after first load, including audio and stroke data; total
precache target ≤ 15 MB; no network calls at runtime other than fetching the app's own static
assets; no analytics; WCAG 2.1 AA contrast and labels; mobile-first from 360 px wide

**Scale/Scope**: 1 learner per browser profile; 150 words, ~175 characters, ~25 lessons, 1
foundation stage, ~450 review cards at most; ~10 screens

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Gate | Status |
|---|---|---|
| I. Reuse Before Build | Reuse inventory with license per item exists (research.md §2–§3); NOTICE + credits page planned; no unlicensed dependency | PASS |
| II. Learner-First Pedagogy | Every word has hanzi + pinyin + en + vi + audio (data-model `Word`); foundation stage precedes vocabulary; lessons of 5–8 words feed the review schedule | PASS |
| III. Local-First, Offline | No backend; IndexedDB only; export/import contract defined; precache covers content, audio, stroke data | PASS |
| IV. Content Correctness | All language data sourced from named datasets; Vietnamese glosses carry `provenance: "mt"`; in-house explanatory text carries `provenance: "authored"` and is listed as such on the credits page; corrections live in an overrides file, not code | PASS |
| V. Quality Gates | TS strict; `src/core` and `src/db` unit-tested; Playwright scenarios per user story; independent QA role before release | PASS |
| VI. Simplicity | Single project, no state library, no backend, no speculative features; five independently shippable stories | PASS |

Post-design re-check (after data-model, contracts, quickstart): no new violations. Complexity
Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-beginner-hsk1-app/
├── plan.md              # This file
├── research.md          # Decisions, reuse inventory, licenses, evidence
├── data-model.md        # Content and learner-state entities
├── quickstart.md        # How to run and validate each user story
├── contracts/
│   ├── content-schema.md    # Shape of generated static content
│   ├── backup-format.md     # Export/import file format
│   └── ui-routes.md         # Screens, routes and their obligations
├── design/              # Design direction, tokens and screen specs (design phase)
├── checklists/
└── tasks.md             # Created by /speckit-tasks
```

### Source Code (repository root)

```text
content-src/                 # Authored inputs (human/agent-written, reviewable)
├── lessons.json             # Lesson order, themes, word assignment, notes (en/vi)
├── foundation.json          # Pinyin & tones units, explanations (en/vi), drill pools
├── overrides.json           # Per-word corrections (gloss, pinyin, example) — no code changes
└── sources.json             # Every dataset/library: name, URL, license, attribution text

scripts/content/             # Build-time pipeline (Node, TypeScript)
├── fetch-sources.ts         # Downloads pinned dataset versions into .cache/ (git-ignored)
├── build-words.ts           # HSK 1 list + English glosses + Vietnamese glosses + overrides
├── build-characters.ts      # Characters used, radical/decomposition, stroke-data copy
├── build-sentences.ts       # Tatoeba sentences graded to HSK 1, with pinyin + en/vi
├── build-audio.ts           # Copies needed word and syllable recordings, emits manifest
├── build-credits.ts         # sources.json → credits content + NOTICE
└── validate.ts              # Checks generated content against the content schema

src/
├── app/                     # Entry, router, shell/navigation, providers, PWA registration
├── content/                 # GENERATED JSON (committed) + typed loaders
├── core/                    # Pure logic, no UI/IO: scheduler, session queue, quiz
│                            #   generation, streak/day, progress stats, search, backup codec
├── db/                      # Dexie schema, repositories, export/import
├── audio/                   # Player: recorded MP3 → device voice fallback, speed control
├── i18n/                    # en.json, vi.json, setup
├── ui/                      # Design tokens (CSS), shared components
└── features/
    ├── today/               # US1
    ├── lesson/              # US1
    ├── review/              # US1
    ├── foundation/          # US2 (pinyin & tones)
    ├── character/           # US3 (stroke order, writing quiz)
    ├── words/               # US4 (word list, word detail)
    ├── progress/            # US4
    ├── settings/            # US5 (settings, export/import)
    └── credits/             # US5

public/
├── audio/words/             # Recorded word MP3s (audio-cmn)
├── audio/syllables/         # Recorded syllable MP3s (audio-cmn)
└── hanzi/                   # Per-character stroke data (hanzi-writer-data, unmodified)

tests/
├── unit/                    # Vitest: core/ and db/
└── e2e/                     # Playwright: one spec file per user story

NOTICE                       # Third-party data and library attributions
```

**Structure Decision**: single project at the repository root. `src/core` holds all learning
logic as pure functions with an injected clock so it is unit-testable without a browser;
`src/features/<name>` folders map one-to-one onto user stories so stories can be built and
verified independently; generated content is committed so the app builds without network access,
and regenerated only by running the pipeline.

## Delivery Team and Phasing

| Role | Owns |
|---|---|
| Product owner / manager | Spec, scope, acceptance, final release decision |
| OSS researchers (2) | Fork-vs-assemble evaluation; libraries, datasets and licenses |
| Product designer | `design/` direction, tokens, screen specs, shared UI components |
| Content/data engineer | `content-src/`, `scripts/content/`, generated content, audio, NOTICE |
| Core engineer | `src/core`, `src/db`, unit tests |
| Feature engineers | `src/features/*`, e2e tests per story |
| QA reviewer (independent) | Verifies each story in a browser against spec and quickstart |

Phases: (1) setup and scaffold → (2) foundation in parallel: design system, content pipeline,
core + storage → (3) US1 → (4) US2, US3, US4, US5 in parallel → (5) PWA/offline hardening,
independent QA, fixes, release decision.

## Complexity Tracking

No constitution violations to justify.
