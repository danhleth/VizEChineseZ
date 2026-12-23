# EChineseZ

Learn Mandarin Chinese from zero, with meanings and the whole interface in **English and
Vietnamese**. EChineseZ is a web app you can install on a phone or computer. It needs no
account, keeps everything on your device and works offline.

It is for complete beginners who want a balanced path to **HSK 1**, the first level of the
Chinese proficiency test:

- **Sounds first.** Pinyin and tones: initials, finals and the four tones, each with a recording
  and a tip. Then listening drills for tones and for easily confused syllables.
- **All 150 HSK 1 words in 23 short lessons.** Each word has characters, tone-coloured pinyin,
  audio, meanings in your languages, an example sentence and a short note. Each lesson ends
  with a mixed quiz.
- **Daily review** with spaced repetition (FSRS). Words come back just before you would forget
  them. There is a daily new-word limit and a streak.
- **Characters.** Stroke-order animation and a writing quiz you draw with a finger, pen or mouse.
- **Words and progress.** Search by characters, pinyin (with or without tones), English or
  Vietnamese, and see your progress across HSK 1.
- **Your settings and data.** Choose meanings in English, Vietnamese or both. Choose the
  interface language. Hide pinyin, set the audio speed, and back up or restore your progress
  with a file.

## Prerequisites

- Node 26 or later, npm 11 or later
- For the end-to-end tests: `npx playwright install chromium` (once)

## Run, test, build

```sh
npm install
npm run dev            # development server
```

`npm run dev` uses port 5173 if it is free. If that port is taken (for example by another
project), Vite picks the next free port. Open the URL it prints when it starts (`Local: http://localhost:…`).

| Purpose | Command |
|---|---|
| Type-check | `npm run typecheck` |
| Unit tests (core logic, storage, search, catalogues) | `npm test` |
| End-to-end tests (builds and serves the production build; phone and desktop) | `npm run test:e2e` |
| Production build (to `dist/`) | `npm run build` |
| Serve the production build at http://localhost:4173 | `npm run preview` |
| Validate the generated content | `npm run content:validate` |
| Regenerate content from the open datasets (needs network) | `npm run content:build` |

Release gate, as in [quickstart.md](specs/001-beginner-hsk1-app/quickstart.md): `npm run
typecheck`, `npm test`, `npm run content:validate`, `npm run build` and `npm run test:e2e` all
pass. Stop any `npm run preview` before running the end-to-end tests, because they start their
own. If several people test on one machine at once, give each run its own port, build folder and
results folder:
`E2E_PORT=4201 E2E_OUT_DIR=dist-me E2E_RESULTS=test-results-me npx playwright test`.

**Nothing is committed to git yet.** The repository has no commits: every file, including the
generated content (`src/content/*.json`, `public/audio`, `public/hanzi`), is still untracked. The
generated content is meant to be committed together with the code in the first commit, so that
`npm install && npm run dev` works without running the content pipeline (which needs network).

### Install it on a phone

The offline service worker only runs in a production build served over HTTPS, or on
`localhost`. To try it on a phone:

1. `npm run build`.
2. Put the contents of `dist/` on any static HTTPS host. The host must serve `index.html` for
   unknown paths, so deep links work. You can also expose `npm run preview` to the phone through an
   HTTPS tunnel.
3. Open the URL on the phone and wait for Settings to say "Ready to use offline".
4. Install the app:
   - **Android (Chrome):** menu → *Install app* / *Add to Home screen*.
   - **iPhone/iPad (Safari):** Share → *Add to Home Screen*.

The app then starts from the home screen and works without a network. When a new version is
deployed, the app offers a *Reload*. It never replaces itself in the middle of a lesson.

### One command: `./run.sh`

`./run.sh` does the steps above on this computer: it installs dependencies if needed, builds,
serves the production build in a tmux session named `echinesez`, and opens a Cloudflare quick
tunnel, then prints the local and the public HTTPS address. It needs `tmux` and `cloudflared`
(`brew install tmux cloudflared`).

| | |
|---|---|
| Start (build, serve, tunnel) | `./run.sh` |
| Local only | `./run.sh --no-tunnel` |
| Dev server with hot reload | `./run.sh --dev` |
| Addresses and health | `./run.sh status` |
| Look inside (detach with Ctrl-b d) | `./run.sh attach` |
| Stop everything | `./run.sh stop` |

A quick tunnel gets a new random address on every start, and anyone who has the address can
open the app while it runs. Learning progress is stored in the browser **per address**, so
progress made at one tunnel address is not there at the next: export a backup in Settings
before stopping, or use a named tunnel with a fixed hostname
(`TUNNEL_NAME=… TUNNEL_HOSTNAME=… ./run.sh`) or a static host. Stop it (`./run.sh stop`) before
running the end-to-end tests, which use the same port.

## How the content is made

Everything the app teaches is generated at build time from open datasets, plus a small amount
of text written for this app. The app only reads static JSON files.

```
content-src/            what people edit: sources, lessons, foundation units, overrides
scripts/content/        the pipeline (fetch → words → characters → sentences → audio → credits → validate)
src/content/*.json      generated, to be committed: words, characters, lessons, foundation, credits, coverage
public/audio, public/hanzi   generated, to be committed: recordings and stroke data
```

`npm run content:build` downloads each source at the pinned revision in
`content-src/sources.json` into the git-ignored `.cache/`. It then rebuilds everything and
validates the result. `npm run content:validate` only checks the generated files and writes
`src/content/coverage.json`. See [scripts/content/README.md](scripts/content/README.md) and
[content-src/README.md](content-src/README.md).

### Correcting a meaning

Never edit the generated files. Put corrections in `content-src/overrides.json`, each one with a
reason:

```json
{
  "words": {
    "不客气": {
      "vi": { "select": ["không có chi"], "reason": "Drop the literal calque." }
    },
    "<hanzi>": {
      "vi": { "text": ["your wording"], "reason": "Why the source wording is wrong." }
    }
  }
}
```

- `select` keeps some of the source's own senses, word for word. The source stays credited.
- `text` replaces the senses with team-written wording, marked as authored.
- `en` works the same way. `pinyin` sets the pinyin as taught.

Then run `npm run content:build`, followed by `npm test` and `npm run test:e2e`.

**Reviewing the Vietnamese meanings:** every build writes `content-src/review/vi-glosses.csv`.
It has one row per word: hanzi, pinyin, the English meaning, the Vietnamese meaning shown in the
app, its provenance and the full CVDICT entry it came from. A Vietnamese speaker can go through
it in any spreadsheet. Put each correction into `overrides.json` as shown above.

## Project layout

```
src/app        entry, router, app shell, service-worker registration
src/features   one folder per screen area: today, lesson, review, foundation, character, words, progress, settings, credits
src/ui         design system: tokens, components, learning components (word card, quiz options, writer…)
src/core       pure logic: scheduling (ts-fsrs), sessions, quiz building, search, progress, backup format
src/db         on-device storage (IndexedDB via Dexie), read hooks and write services
src/i18n       interface strings, one catalogue per feature, in en/ and vi/
src/content    generated content and its typed loaders
tests/unit     Vitest; tests/e2e — Playwright, one spec per user story plus smoke and a11y
```

## Specification (Spec Kit)

The app was specified and planned with [Spec Kit](https://github.com/github/spec-kit). Its
documents live in `specs/001-beginner-hsk1-app/`:

- `spec.md` — user stories, functional requirements (FR-…), success criteria (SC-…), edge cases
- `plan.md`, `research.md`, `data-model.md` — technical plan, decisions, data model
- `contracts/` — screens and routes, content schema, backup file format
- `design/` — design system, screen designs and a reference prototype
- `tasks.md` — the task list the app was built from
- `quickstart.md` — how to run and validate each user story, and measured performance

The project's working principles are in `.specify/memory/constitution.md`.

## Data sources and licences

Words, meanings, characters, stroke data, example sentences and recordings come from open
datasets. They include the HSK 1 list with CC-CEDICT English meanings, CVDICT Vietnamese
meanings, Make Me a Hanzi and hanzi-writer-data, Tatoeba sentences and audio-cmn recordings.
Each source keeps its own licence (several are CC BY-SA). [NOTICE](NOTICE) lists every source and
library with its licence and the required attribution. The app shows the same list under
**Settings → Credits and licences**.

There is no licence file for the app's own code yet. Choosing one is the owner's decision.

## Known limitations

- **Example-sentence audio** uses the device's speech synthesis. You need a Chinese (Mandarin)
  voice installed; without one, the app says audio is unavailable. Word and syllable audio are
  real recordings. 8 words have no whole-word recording; they use the device voice, or else play
  their syllables one by one.
- **Vietnamese meanings are mostly machine-translated** (from CVDICT). They are marked ≈ in the
  app and have only been partly checked by hand. Use `content-src/review/vi-glosses.csv` to review
  them.
- **Few example sentences have a Vietnamese translation** (23 of 254). With Vietnamese-only
  meanings, the English translation is shown instead, tagged EN.
- **Daily study time decides the pace, and the figures are simulated.** At 15 minutes a day
  (the default) Today keeps the day within about 15 minutes by holding the next lesson back on
  busy review days, so HSK 1 takes roughly 6–7 weeks; at 20 or 30 minutes a lesson comes almost
  every day and HSK 1 takes about 4 weeks. These come from simulated learners answering in about
  11 seconds a card (about 19 seconds: 15 minutes does not finish HSK 1 within 60 days, 20 takes
  about 7 weeks); real learners' pace is not yet measured.
- **hanzi-writer is pinned (3.7.3).** The writing quiz overrides one internal method
  (`_setupListeners`) to use pointer events, so upgrading the library needs a re-test of
  `src/features/character/Writer.tsx`.
- **Not yet tested on physical iOS or Android devices, or with a screen reader.** Testing so far
  used Chromium at phone and desktop sizes, keyboard-only use, and automated accessibility checks.
- Lesson notes, pinyin explanations and tips were written for this app with AI assistance. They
  are marked as team-written and are open to review.
