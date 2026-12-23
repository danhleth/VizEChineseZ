<!--
Sync Impact Report
- Version change: (template) → 1.0.0
- Modified principles: none (initial ratification)
- Added sections: Core Principles I–VI, Product & Technical Constraints,
  Development Workflow & Quality Gates, Governance
- Removed sections: none
- Follow-up TODOs: none
-->

# EChineseZ Constitution

EChineseZ is a web PWA that teaches Mandarin Chinese to an absolute beginner on a balanced
HSK path: pinyin and tones first, then vocabulary, characters and sentences, held together by
spaced-repetition review. Meanings and interface are available in English and Vietnamese.
It serves a single learner for personal use first.

## Core Principles

### I. Reuse Before Build (NON-NEGOTIABLE)

- Before any component, dataset or algorithm is written, the team MUST check for a maintained
  open-source library or open dataset that already provides it. Only what does not exist, or
  exists only in an unusable state, may be authored.
- Every adopted dependency and dataset MUST have its license recorded in the repository.
- Attribution and share-alike obligations MUST be honoured in a NOTICE file and an in-app
  credits page.
- A dependency with no license, or with a license incompatible with the project's use, MUST NOT
  be adopted.

Rationale: language data and learning algorithms are solved problems with better open sources
than a small team can author; effort belongs in the learning experience.

### II. Learner-First Pedagogy

- A learner with zero prior knowledge MUST be able to start and make progress without outside
  material.
- Wherever Chinese is taught, hanzi MUST be shown with pinyin and with an English and a
  Vietnamese gloss (the learner may choose which gloss languages are visible).
- Pronunciation audio MUST be available wherever a word or syllable is presented.
- New material MUST be introduced in small steps and MUST then enter spaced-repetition review.

Rationale: the product exists to get a beginner to a durable foundation; every feature is judged
by whether it helps that learner today.

### III. Local-First and Offline-Capable

- Version 1 MUST NOT require an account or a backend service.
- All learner progress MUST be stored on the device and MUST be exportable and importable.
- The app MUST be installable and MUST work offline after first load.

Rationale: a personal study tool must be usable anywhere, cost nothing to run, and never hold
the learner's progress hostage.

### IV. Content Correctness

- Language content (pinyin, tones, glosses, stroke order) MUST come from vetted open sources and
  MUST NOT be invented ad hoc.
- Any machine-generated or machine-translated content (for example Vietnamese glosses where no
  open source exists) MUST be marked as such in the data and MUST be reviewable.
- A known content error MUST be correctable in the data without code changes.

Rationale: a beginner cannot detect a wrong tone or meaning; errors taught early are expensive
to unlearn.

### V. Quality Gates

- TypeScript MUST run in strict mode.
- Core learning logic (scheduling, answer checking, progress) MUST be covered by automated tests.
- A feature MUST be verified by running it in a real browser before it is called done.
- The UI MUST be accessible, responsive and mobile-first, with a distinctive, intentional
  visual design.

Rationale: a learning tool is used daily for months; regressions in scheduling or progress
destroy trust.

### VI. Simplicity

- Build the smallest thing that delivers a complete daily learning loop.
- Speculative features and premature abstractions MUST NOT be added.
- Work MUST ship in independently usable increments.

Rationale: a finished small product teaches more Chinese than an unfinished large one.

## Product & Technical Constraints

- Platform: web PWA, mobile-first, usable on phone and laptop browsers.
- Script: Simplified Chinese with Hanyu Pinyin (tone marks).
- Gloss and interface languages: English and Vietnamese.
- Curriculum backbone: HSK, starting at level 1, preceded by a pinyin and tones foundation.
- Data: static content bundled with the app; learner state in on-device storage only.
- Privacy: no analytics, tracking or third-party data collection in version 1.

## Development Workflow & Quality Gates

- Work follows the Spec Kit flow: specify → plan → tasks → implement, with the constitution
  checked at the plan stage.
- Each plan MUST include a reuse inventory: for every capability, the library or dataset adopted,
  its license, and what (if anything) is authored in-house and why.
- A user story is done only when its automated tests pass, type-checking and build pass, and it
  has been exercised end-to-end in a browser.
- Independent review precedes release: a reviewer other than the implementer verifies behaviour
  against the spec.

## Governance

- This constitution supersedes other project practices where they conflict.
- Amendments are made by editing this file with a Sync Impact Report, a version bump and an
  updated amendment date, approved by the product owner.
- Versioning follows semantic versioning: MAJOR for removed or redefined principles, MINOR for
  added principles or materially expanded guidance, PATCH for clarifications.
- Every plan and review MUST verify compliance with the principles; any deviation MUST be
  recorded with its justification in the plan's complexity tracking.

**Version**: 1.0.0 | **Ratified**: 2026-12-22 | **Last Amended**: 2026-12-22
