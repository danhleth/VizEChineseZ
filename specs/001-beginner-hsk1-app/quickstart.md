# Quickstart: Run and Validate

How to run the app and prove each user story works end to end. Details of data and behaviour:
[data-model.md](./data-model.md), [contracts/](./contracts/).

## Prerequisites

- Node 26+, npm 11+
- For end-to-end tests: `npx playwright install chromium` (once)

## Commands

| Purpose | Command |
|---|---|
| Install | `npm install` |
| Develop | `npm run dev` |
| Type-check | `npm run typecheck` |
| Unit tests (core, storage) | `npm test` |
| End-to-end tests | `npm run test:e2e` |
| Production build | `npm run build` |
| Serve the production build (needed to test offline/install) | `npm run preview` |
| Regenerate content from open datasets (needs network) | `npm run content:build` |
| Validate generated content | `npm run content:validate` |

Generated content is committed, so `npm install && npm run dev` works without running the
pipeline.

## Validation scenarios

Each maps to a Playwright spec in `tests/e2e/` and can also be walked by hand. Start each from
cleared site data unless stated.

### US1 — Daily loop (`us1-daily-loop.spec.ts`)

1. Open `/`. Expect zero reviews due, the first step offered, one primary action.
2. Open the first vocabulary lesson. Step through each word: hanzi, pinyin, both glosses and a
   working audio control are present.
3. Take the quiz; answer one question wrong on purpose. Expect immediate feedback with the
   correct answer, and the missed item asked again before the summary.
4. Return to Today. Expect the lesson completed, the next one offered, the streak at 1.
5. Reload the page. Expect the same state (persistence).
6. Advance the clock by one day. Expect due reviews; start a session; grade one card "again" —
   it returns in the session; grade the rest "good" — each grade button showed its interval.
7. Expect Today to show reviews done and the next due time; streak at 2.
8. Set the daily limit to the lesson size and try a further lesson: expect the limit notice
   with the option to continue. With reviews due and the limit reached, Today's lesson card says
   the limit is reached.

### Pacing (`pacing.spec.ts`)

1. On a day whose review workload (graded today plus still due) exceeds the daily study time
   minus a lesson: reviews are the primary action and the lesson is optional; after clearing them
   Today says the day was full and offers the lesson only as "Learn it anyway".
2. Set Daily study time to 20 minutes: the same day leaves room for the lesson (primary again).
3. Every combination of due count, backlog, busy day and daily limit, in English and
   Vietnamese: exactly one primary action, or a done state with none.
4. Lesson 15's quiz never offers two words that share a sense or a sound.

### US2 — Pinyin and tones (`us2-foundation.spec.ts`)

1. Open the initials unit; activate a sound; expect audio playback to start.
2. Open the tones unit; expect four tones plus neutral, each with mark and pitch shape.
3. Run the tone drill to the end; expect feedback per answer and a final score that is stored.
4. Run the syllable drill likewise.

### US3 — Characters (`us3-characters.spec.ts`)

1. Open a character from a learned word; expect the animation to draw and replay.
2. Start the writing quiz; draw the strokes (scripted pointer paths); expect completion with a
   mistake count, and the character counted as practised on Progress.
3. Open a character with component data; expect radical/components shown.

### US4 — Words and progress (`us4-words-progress.spec.ts`)

1. Search as you type. `学`, `xuexi`, `xué xí`, `xue2xi2`, `teacher`, `giao vien` each find the
   word (学习 / 老师) first. The official HSK 1 list has no entry 你好 — it teaches 你 and 好 —
   so `ni hao`, `nǐ hǎo` and `你好` show the line "No single word matches “…”. HSK 1 teaches it
   as separate words:" followed by 你 and 好; `hello` and `xin chào` list the lesson
   "Lesson 1: Hello!" under Lessons (and `hello` also finds 喂). Meanings match from the start
   of a word, so `ta` finds 他 and 她 by pinyin but not 再见 (tạm biệt); `teachers` finds 老师.
2. Filter by "learned" after completing a lesson; only that lesson's words appear.
3. Open Progress; figures equal what the scenario actually did.

### US5 — Personalise, protect, install (`us5-settings-offline.spec.ts`)

1. Set gloss language to Vietnamese only; lesson and review screens show no English gloss.
2. Switch interface language to Vietnamese; navigation and buttons change; progress intact.
3. Hide pinyin; review cards hide pinyin until revealed.
4. Export; clear site data; import the file; Today, Progress and settings (daily study time
   included) match the original. A backup without the daily study time imports as 15 minutes.
5. Import a corrupted file; expect a clear rejection and unchanged state.
6. Against `npm run preview`: load once, go offline, reload; complete a review and play audio.
7. Open Credits; every source in `credits.json` is listed with its license.

## Release gate

All of: `npm run typecheck`, `npm test`, `npm run content:validate`, `npm run build`,
`npm run test:e2e` pass; coverage report meets SC-003 and SC-004; an independent reviewer has
walked the five scenarios on a phone-sized and a laptop-sized viewport.

## Measured

Production build (`vite build`), 2026-12-22, content version 2026.12.22-4. "Initial JS" is every
JavaScript file the browser fetches to render the first screen, cold, with the service worker
blocked (measured in headless Chromium by recording requests), gzip level 9. Budget (plan.md):
initial JS ≤ 300 KB gzipped, precache ≤ 15 MB.

| | Before (T058 start) | After |
|---|---|---|
| Initial JS for `/` (Today) | 263.8 KB gz (908.6 KB raw), 7 files | **261.6 KB gz** (899.3 KB raw), 11 files |
| Initial JS for `/words` | 267.0 KB gz | 264.8 KB gz |
| Initial JS for `/learn/lesson/l-01` | — | 265.1 KB gz |
| Largest chunk | entry `index-*.js` 905 KB raw / 265 KB gz (Vite's > 500 KB warning) | `react-*.js` 315 KB raw / 99 KB gz (no warning) |
| Entry chunk | 905 KB raw (framework, libraries, all content, both languages' strings) | 105 KB raw / 35 KB gz (app code + English strings) |
| Precache | 657 entries, 3.64 MiB | **665 entries, 3.65 MiB** (every JS chunk included) |

"Before" is the same content built with the previous configuration (one entry chunk, both
interface languages bundled). On the earlier content version 2026.12.22-3 it measured 259.7 KB gz;
the revised foundation content (longer explanations and hints, 129 drill items) added ~4 KB gz.

What was in the entry and what changed:

- React + React DOM + React Router (~95 KB gz), Dexie + Zod + i18next (~75 KB gz), the generated
  content JSON (words, characters, lessons, foundation, credits: ~48 KB gz), app code (~33 KB gz)
  and both interface languages' strings. All of these except the Vietnamese strings are needed to
  render the first screen (Today reads lessons, words and foundation units through storage), so
  they stay initial; hanzi-writer, ts-fsrs and every screen were already lazy route chunks.
- Vietnamese interface strings (7.4 KB gz) are now their own chunk, loaded before the first render
  only when Vietnamese is the stored interface language (and before switching to it).
- The entry is split into `react`, `libs` and `content` chunks (`build.rolldownOptions.output.
  codeSplitting` in vite.config.ts), preloaded in parallel by index.html. This saves little on a
  first visit (the split costs ~5 KB of gzip efficiency, offset by the Vietnamese strings), but a
  content-only update now re-downloads ~50 KB instead of the whole 265 KB entry, an app-code update
  ~35 KB, and no chunk trips the 500 KB warning.
- Not done (outside this task's files, src/content): `src/content/index.ts` parses every content
  file with Zod at load and imports credits and characters eagerly; parsing only in development
  and loading credits/characters lazily would take roughly another 15–20 KB gz off the first screen.

Precache: all 34 JS chunks, CSS, fonts (Latin/Vietnamese subsets), content, 420 recordings
(1.72 MiB, about 1.8 MB) and stroke data — 665 entries, 3.65 MiB, well inside 15 MB.
