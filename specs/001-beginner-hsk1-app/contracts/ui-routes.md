# Contract: Screens and Routes

What each screen must offer. Visual treatment is defined in `design/`; this file fixes
behaviour and the stable hooks end-to-end tests rely on.

## Navigation

Primary navigation (bottom bar on phones, side rail on wide screens): **Today**, **Learn**,
**Words**, **Progress**, **Settings**. Lesson, review, drill and writing sessions are
full-screen flows with an explicit exit that keeps already-recorded answers.

## Routes

| Route | Screen | Story | Must offer |
|---|---|---|---|
| `/` | Today | US1 | Reviews due count; next lesson or foundation unit; streak; one primary action (review if due, else next lesson); next-due time when nothing is due; daily-limit state |
| `/learn` | Path overview | US1/US2 | Foundation units then HSK 1 lessons in order, each with status (not started / started / completed); none locked |
| `/learn/lesson/:lessonId` | Lesson flow | US1 | Intro → word cards one at a time (hanzi, pinyin, glosses, audio, example, link to characters) → mixed quiz → summary; missed items re-asked |
| `/review` | Review session | US1 | Prompt by direction → reveal → four grades each showing its next interval; "again" cards return in-session; progress indicator; end summary; keyboard: Space reveal, 1–4 grade |
| `/learn/foundation/:unitId` | Foundation unit | US2 | Tappable sound grid with audio and hints; tones view with pitch shapes |
| `/learn/foundation/:unitId/drill` | Tone / syllable drill | US2 | Play, replay, choose, immediate feedback, final score |
| `/character/:char` | Character | US3 | Stroke-order animation with replay; writing quiz with hints; radical/components when present; words using it |
| `/words` | Word list | US4 | Search as you type (hanzi, toneless or toned pinyin, en, vi); status filter; learned status per row |
| `/words/:wordId` | Word detail | US4 | Full word card + review status per direction + character links |
| `/progress` | Progress | US4 | Words learned, characters practised, review accuracy, current/best streak, HSK 1 % |
| `/settings` | Settings | US5 | Gloss languages, interface language, daily study time (15 / 20 / 30 min, each described with roughly how long HSK 1 takes at that pace), daily new words, reviews per session, pinyin visibility, audio speed, export, import, link to Credits |
| `/credits` | Credits | US5 | Every source with license and attribution; note on machine-translated and authored content |

Unknown routes and unknown ids show a not-found state with a link to Today.

## Cross-screen obligations

- **Gloss display**: wherever a meaning appears it honours `glossLanguages`; a
  machine-translated gloss shows a small marker with an accessible label.
- **Pinyin**: review cards, word list and word detail honour `showPinyin`; when hidden, a
  reveal control is available. Lesson word cards always show pinyin — a word is never
  introduced without it. In tone-recall quiz questions the options are not tone-coloured.
- **Audio**: every word and sound has a play control with an accessible name; if no audio can
  be produced the control shows an unavailable state and listening questions offer "skip".
- **Language**: all interface text comes from the i18n catalogues; switching language updates
  the current screen without reload.
- **Empty and first-run states**: every screen has a defined state for a learner with no data.
- **Persistence**: every graded answer and completed step is written before the UI advances.

## Test hooks

Interactive elements that end-to-end tests drive carry stable `data-testid` attributes:
`today-primary-action`, `today-due-count`, `today-streak`, `lesson-next`, `quiz-option`,
`quiz-feedback`, `review-reveal`, `review-grade-1` … `review-grade-4`, `audio-play`,
`drill-option`, `writer-target`, `words-search`, `words-row`, `settings-gloss-language`,
`settings-ui-language`, `settings-export`, `settings-import`. Tests otherwise select by role
and accessible name.

## Design-review decisions (2026-12-22)

- Today's states (src/core/today.ts), in priority order; each has exactly one primary action or
  is an explicit done state with none, in both languages:
  - **First run**: language switch, primary "Start with sounds and tones".
  - **Reviews due**: primary "Start review" ("Review 30 now" when the due count exceeds the
    session size: backlog). The line under the count is review time only ("About N minutes of
    review"). The next lesson sits beside it with a secondary action; on a busy day it is marked
    optional and "can wait until tomorrow"; with the daily new-word limit reached it says so and
    offers "Learn anyway".
  - **All lessons complete**: celebration, reviews continue; no primary.
  - **Daily limit reached**, nothing due: "Done for today", secondary "Learn anyway"; no primary.
  - **Busy day, reviews cleared**: "Reviews done — that was a full day", the next lesson waits
    for tomorrow, secondary "Learn it anyway"; no primary.
  - Otherwise the next lesson is the task, primary "Start Lesson N: …".
- **Busy review day**: the day's review workload — grades given today at the learner's pace
  (median answer time; about 12 s per card until there is history) plus the reviews still due
  today (each expected "again" adding 1.75 showings) — exceeds the daily study time (Settings: 15, 20 or 30 minutes) minus a 7-minute lesson.
  Because it counts what was already graded, the day stays busy after the reviews are cleared.
- Foundation units are "Recommended first" until a vocabulary lesson is completed, then offered
  as "Revisit the sounds: …"; nothing once every unit is done.
- An example sentence with no translation in the learner's meaning language(s) shows the
  translation it has, tagged with its language (EN / VI); never machine-translated.
- Theme follows the device (light/dark); there is no theme setting in v1.
- Lesson and review summaries are the final step of their flows, not separate routes.
- Visual treatment, components and per-screen layouts are specified in `../design/design.md`,
  with `../design/prototype.html` as the reference rendering.
