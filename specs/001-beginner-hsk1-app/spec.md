# Feature Specification: Beginner Mandarin Learning App (HSK 1 MVP)

**Feature Branch**: `001-beginner-hsk1-app`

**Created**: 2026-12-22

**Status**: Draft

**Input**: User description: "Beginner Mandarin learning app (v1 MVP): a web PWA for one learner starting from zero, following a balanced HSK 1 path, with meanings and interface in English and Vietnamese. Daily loop of spaced-repetition review, one short new lesson, and optional free practice. Pinyin and tones foundation, HSK 1 vocabulary in short themed lessons, character stroke order and writing practice, dictionary, progress, settings, export/import, credits. Offline, installable, no account."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Daily learn-and-review loop (Priority: P1)

A learner who knows no Chinese opens the app and lands on a "Today" screen. It tells them how
many reviews are due, which lesson is next, and how their streak is going. They clear their due
reviews, then take one short lesson that introduces a handful of new words — each with hanzi,
pinyin, meaning in their chosen language(s), and audio — followed by a short quiz. The words
they just learned are scheduled to come back for review at increasing intervals. Tomorrow the
app remembers everything and presents what is due.

**Why this priority**: This loop *is* the product. With only this story built, the learner can
study HSK 1 vocabulary every day and retain it.

**Independent Test**: On a fresh install, complete the first vocabulary lesson and its quiz,
confirm the learned words appear in the review queue, close and reopen the app, and confirm
progress and due reviews persist; advance the date and confirm the words become due and can be
reviewed and graded.

**Acceptance Scenarios**:

1. **Given** a first-time learner with no progress, **When** they open the app, **Then** the
   Today screen shows zero reviews due, the first lesson as the next step, and a clear single
   call to action to start.
2. **Given** the learner starts a vocabulary lesson, **When** each new word is presented,
   **Then** they see the hanzi, pinyin with tone marks, the gloss in the selected language(s),
   can play its audio, and see an example sentence where one is available.
3. **Given** the learner has viewed all new words in a lesson, **When** they take the end-of-lesson
   quiz, **Then** they are asked a mix of question types (meaning recognition, listening,
   pinyin/tone recall, character recognition), get immediate right/wrong feedback with the
   correct answer shown, and missed items are asked again before the lesson completes.
4. **Given** the learner completes a lesson, **When** they return to the Today screen, **Then**
   the lesson is marked complete, the next lesson is offered, and the lesson's words are
   scheduled for review.
5. **Given** words are due for review, **When** the learner starts a review session, **Then**
   each card shows a prompt (hanzi, meaning, or audio), lets them reveal the answer, and records
   their grade (again / hard / good / easy), with each grade showing when the card will next
   appear.
6. **Given** the learner grades a card "again", **When** the session continues, **Then** that card
   reappears later in the same session until it is answered successfully.
7. **Given** the learner has finished all due reviews, **When** they look at the Today screen,
   **Then** it shows the reviews as done and when the next reviews are due.
8. **Given** the learner has reached their daily new-word limit, **When** they try to start
   another lesson, **Then** the app tells them the limit is reached and lets them consciously
   continue anyway or stop for the day.
9. **Given** the learner studied on consecutive days, **When** they open the Today screen,
   **Then** their streak count reflects those days, and a missed day resets it.

---

### User Story 2 - Pinyin and tones foundation (Priority: P2)

Before (or alongside) vocabulary, the learner works through a short foundation course on how
Mandarin sounds: the initials, the finals, and the four tones plus the neutral tone. Each sound
can be played. They then drill their ear: hear a syllable and pick which tone it was, or hear a
syllable and pick which pinyin spelling it was.

**Why this priority**: A beginner who cannot hear or read tones mislearns every word that
follows. It is second only because vocabulary lessons are usable (with audio) without it.

**Independent Test**: Open the pinyin foundation, play the audio for initials, finals and each
tone, complete a tone-identification drill and a syllable-identification drill, and confirm the
results are recorded and the stage is marked complete.

**Acceptance Scenarios**:

1. **Given** the learner opens the pinyin foundation, **When** they browse initials and finals,
   **Then** each one can be tapped to hear it, with a short explanation in the selected
   language(s) of how it is pronounced.
2. **Given** the learner opens the tones lesson, **When** they tap a tone, **Then** they hear the
   same syllable in that tone and see the tone's mark and pitch shape.
3. **Given** a tone drill is running, **When** the learner hears a syllable and picks a tone,
   **Then** they get immediate feedback, can replay the audio, and see their score at the end.
4. **Given** a syllable drill is running, **When** the learner hears a syllable and picks from
   similar-looking pinyin options, **Then** they get immediate feedback and the correct answer.
5. **Given** the learner has not finished the foundation, **When** they view the Today screen,
   **Then** the foundation is recommended as the first step but vocabulary lessons are not locked.

---

### User Story 3 - Character stroke order and writing practice (Priority: P3)

For each new character in a lesson, the learner can watch its strokes animate in the correct
order, then write it themselves with a finger or mouse, stroke by stroke, with guidance when
they go wrong. They can see what the character is built from (radical/components) when that
information exists.

**Why this priority**: Writing cements recognition and is a core part of a balanced path, but
the learner can read, listen and review without it.

**Independent Test**: Open any learned word, view a character's stroke-order animation, complete
the write-it-yourself quiz, and confirm the character is recorded as practised.

**Acceptance Scenarios**:

1. **Given** the learner views a character, **When** they play the animation, **Then** strokes
   are drawn one at a time in the correct order and can be replayed.
2. **Given** the learner starts the writing quiz, **When** they draw a correct stroke, **Then** it
   snaps into place; **When** they draw a wrong stroke, **Then** it is rejected and, after repeated
   mistakes, a hint shows the expected stroke.
3. **Given** the learner completes all strokes, **When** the quiz ends, **Then** they see how many
   mistakes they made and the character is recorded as practised.
4. **Given** component information exists for a character, **When** the learner views it,
   **Then** the radical and components are shown; when none exists the section is simply absent.

---

### User Story 4 - Word list and progress (Priority: P4)

The learner can browse and search everything in the course — by hanzi, pinyin (with or without
tones), or meaning in either language — and see which words they have learned. A progress view
shows how far they are through HSK 1 and how well reviews are going.

**Why this priority**: Looking things up and seeing progress keeps a learner going, but neither
is needed to study.

**Independent Test**: Search for a word by hanzi, by toneless pinyin and by an English and a
Vietnamese meaning; open a word's detail; open the progress view and confirm its figures match
the learner's actual history.

**Acceptance Scenarios**:

1. **Given** the word list, **When** the learner types hanzi, pinyin without tone marks, or a
   meaning in English or Vietnamese, **Then** matching words appear as they type.
2. **Given** the word list, **When** the learner filters by status, **Then** they can see only
   not-yet-learned, learning, or well-known words.
3. **Given** a word in the list, **When** the learner opens it, **Then** they see the same detail
   as in a lesson (hanzi, pinyin, glosses, audio, example, characters) plus its review status.
4. **Given** the learner has study history, **When** they open the progress view, **Then** they
   see words learned, characters practised, review accuracy, current and best streak, and
   percentage of HSK 1 completed.

---

### User Story 5 - Personalise, protect and install (Priority: P5)

The learner sets the app up the way they like: glosses in English, Vietnamese or both; interface
in English or Vietnamese; how many new words per day; whether pinyin is always visible; audio
speed. They can save all their progress to a file and restore it on another device. They can
install the app to their home screen and keep studying with no connection. A credits page lists
every open data source the app uses.

**Why this priority**: These make the product pleasant and safe to rely on, and satisfy license
obligations, but the learning loop works with defaults.

**Independent Test**: Change each setting and confirm it takes effect immediately and survives a
restart; export progress, wipe the app, import the file and confirm everything is restored;
install the app, go offline and complete a review session; open the credits page.

**Acceptance Scenarios**:

1. **Given** the settings screen, **When** the learner switches gloss language to Vietnamese only,
   **Then** every screen that shows meanings shows Vietnamese only, immediately.
2. **Given** the settings screen, **When** the learner switches interface language, **Then** all
   interface text changes language without losing progress.
3. **Given** "hide pinyin" is on, **When** a word is shown in review, **Then** pinyin is hidden
   until the learner reveals it.
4. **Given** the learner has progress, **When** they export, **Then** they receive a single file;
   **When** they import that file on a fresh install, **Then** all progress, schedule and settings
   are restored.
5. **Given** the learner tries to import an invalid or damaged file, **When** the import runs,
   **Then** it is rejected with a clear message and existing progress is untouched.
6. **Given** the app has been opened once online, **When** the device is offline, **Then** the
   learner can still open the app, take lessons, hear audio and do reviews.
7. **Given** any screen, **When** the learner opens the credits page, **Then** every data source
   and its license is listed with attribution.

---

### Edge Cases

- A word has no example sentence, no Vietnamese gloss from a vetted source, or a character has
  no stroke data: the item is still taught, the missing part is absent or clearly marked (for
  example a machine-translated gloss carries a visible marker), and nothing breaks.
- Audio cannot be played (device muted, no voice available, autoplay blocked): the learner sees
  that audio is unavailable and can continue; listening questions can be skipped without penalty.
- The learner returns after a long break with a large backlog: the Today screen shows the
  backlog honestly and lets them review in manageable sessions rather than one endless queue.
- The learner's device clock or time zone changes: streak and due dates are based on the
  learner's local day and never produce negative intervals or lose progress.
- The learner quits mid-lesson or mid-review: answered items are kept; the lesson resumes or
  restarts cleanly.
- The learner imports a file while already having progress: they are warned that import replaces
  current progress and must confirm.
- The learner finishes every HSK 1 lesson: the Today screen celebrates completion and continues
  to serve reviews.
- Storage on the device is cleared or unavailable: the app starts as a fresh install and tells
  the learner that exported backups can be restored.
- Very small screens and one-handed use: all primary actions remain reachable and readable.

## Requirements *(mandatory)*

### Functional Requirements

**Today and daily loop**

- **FR-001**: The app MUST open to a Today screen showing reviews due, the next recommended
  lesson or stage, the current streak, and one primary call to action.
- **FR-002**: The app MUST track a daily streak based on the learner's local calendar day, counting
  a day when at least one lesson or foundation drill is completed or at least one review is
  graded (an abandoned review session never costs the learner their streak).
- **FR-003**: The learner MUST be able to set a daily new-word limit; the app MUST tell them when
  it is reached and allow them to continue deliberately.

**Course content**

- **FR-004**: The app MUST include a pinyin foundation covering all initials, all finals, the four
  tones and the neutral tone, each playable as audio, with short explanations.
- **FR-005**: The app MUST include the full HSK 1 vocabulary, organised into an ordered sequence of
  short lessons of roughly 5–8 new words, grouped by theme where practical.
- **FR-006**: Each word MUST present hanzi, pinyin with tone marks, an English gloss, a Vietnamese
  gloss, playable audio, and an example sentence with pinyin and translation where available.
- **FR-007**: Glosses or sentences that were machine-generated or machine-translated MUST be
  flagged in the content and visibly marked to the learner.
- **FR-008**: Lessons MAY carry a brief usage or grammar note in the selected language(s).

**Lessons and quizzes**

- **FR-009**: A lesson MUST introduce its words one at a time and then run a mixed quiz covering
  meaning recognition, listening, pinyin/tone recall and character recognition.
- **FR-010**: Quiz answers MUST receive immediate feedback showing the correct answer; items
  answered wrongly MUST be asked again before the lesson can complete.
- **FR-011**: Completing a lesson MUST mark it complete, unlock nothing artificially (later lessons
  remain reachable), and add its words to the review schedule.
- **FR-012**: Pinyin foundation drills MUST include hear-and-pick-the-tone and
  hear-and-pick-the-syllable exercises with replayable audio and an end score.

**Review**

- **FR-013**: The app MUST schedule each learned item for review at intervals that lengthen with
  successful recall and shorten after failure, using an established spaced-repetition method.
- **FR-014**: Review MUST support at least three card directions: hanzi → meaning,
  meaning → hanzi, and audio → meaning.
- **FR-015**: The learner MUST be able to grade each review as again / hard / good / easy, and MUST
  see the resulting next-review interval for each option.
- **FR-016**: Cards graded "again" MUST return within the same session until recalled.
- **FR-017**: The learner MUST be able to stop a review session at any point without losing
  the grades already given.

**Characters**

- **FR-018**: For each character in the course with available stroke data, the app MUST show a
  replayable stroke-order animation.
- **FR-019**: The app MUST offer a write-it-yourself quiz per character that accepts touch and
  pointer input, validates stroke order and shape, and gives hints after repeated mistakes.
- **FR-020**: The app MUST show a character's radical and components when that data exists.

**Word list and progress**

- **FR-021**: The learner MUST be able to search all course words by hanzi, by pinyin with or
  without tone marks, and by English or Vietnamese meaning, and filter by learning status.
- **FR-022**: The app MUST show a progress view with words learned, characters practised, review
  accuracy, current and best streak, and percentage of HSK 1 completed.

**Settings, data and platform**

- **FR-023**: The learner MUST be able to choose gloss language (English, Vietnamese, or both) and
  interface language (English or Vietnamese), each taking effect immediately.
- **FR-024**: The learner MUST be able to show or hide pinyin by default and set audio playback
  speed.
- **FR-025**: All progress and settings MUST be stored on the learner's device and MUST survive
  closing and reopening the app.
- **FR-026**: The learner MUST be able to export all progress and settings to a single file and
  import such a file, with validation and a confirmation before existing progress is replaced.
- **FR-027**: The app MUST be installable to a device home screen and MUST be fully usable offline
  after the first successful load, including audio.
- **FR-028**: The app MUST NOT require an account, MUST NOT send learner data anywhere, and MUST
  NOT include analytics or tracking.
- **FR-029**: The app MUST provide a credits page listing every third-party data source and
  library that requires attribution, with its license.
- **FR-030**: The app MUST be usable on phone-sized and laptop-sized screens, with keyboard
  operation for review grading and quiz answers on devices with a keyboard, and MUST meet common
  accessibility expectations for contrast, text size and screen-reader labels.

### Key Entities

- **Word**: a vocabulary item in the course — hanzi, pinyin, English gloss, Vietnamese gloss,
  audio, HSK level, provenance flags (e.g. machine-translated), and the characters it contains.
- **Character**: a single hanzi — stroke data, radical, components, and the words it appears in.
- **Example Sentence**: a Chinese sentence tied to a word, with pinyin and translations.
- **Lesson**: an ordered, themed group of words (or a pinyin-foundation unit) with an optional
  note; belongs to a stage of the path.
- **Sound Unit**: an initial, final, tone or full syllable used by the pinyin foundation, with
  audio and explanation.
- **Review Card**: the learner's memory state for one word in one direction — when it is next
  due, how stable the memory is, and its history.
- **Review Log Entry**: one graded answer — which card, when, which grade.
- **Learner Profile**: settings, lesson completion, streak, daily counts; the unit that is
  exported and imported.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first-time learner reaches their first completed lesson within 10 minutes of first
  opening the app, without instructions from outside the app.
- **SC-002**: A learner who follows the Today screen's main action stays within their chosen daily
  study time (15 minutes by default; 20 or 30 selectable) at a typical answering pace of about
  11 seconds per card: on days when the reviews alone fill that time, the new lesson is offered
  only as an optional extra. *(Amended 2026-12-23 after QA simulation showed that a lesson every
  day cannot fit in 15 minutes once three card directions per word are in review.)*
- **SC-003**: 100% of HSK 1 words are reachable through lessons, and each has hanzi, pinyin, an
  English gloss, a Vietnamese gloss and playable audio.
- **SC-004**: At least 95% of characters used in HSK 1 words have a stroke-order animation and a
  working writing quiz.
- **SC-005**: A learner who follows the Today screen's main action every day completes all HSK 1
  lessons in about 7 weeks at the default 15 minutes a day, or in about 4 weeks at 20 or 30
  minutes a day (simulated: day 44, day 25 and day 24). A learner who answers much more slowly
  takes longer, and the study-time setting says so. *(Amended 2026-12-23; previously "30 days or
  fewer at the default daily limit", which conflicted with SC-002.)*
- **SC-006**: Every screen responds to a tap or key press without perceptible delay, and the app
  is ready to use within 3 seconds of opening on a mid-range phone after first install.
- **SC-007**: With the device offline, 100% of lessons, reviews, drills and audio remain usable.
- **SC-008**: An export followed by an import on a fresh install restores 100% of progress,
  schedule and settings.
- **SC-009**: Switching gloss or interface language leaves no untranslated interface text on any
  screen.
- **SC-010**: Every third-party data source used is listed on the credits page with its license.

## Assumptions

- "HSK 1" means the classic HSK 2.0 level 1 list (about 150 words); it is small, stable and widely
  available as open data. The newer HSK 3.0 band 1 (about 500 words) is a later expansion.
- Simplified characters and Hanyu Pinyin with tone marks only; traditional characters are out of
  scope.
- One learner per device/browser profile; no multi-profile support.
- Default settings: both gloss languages shown, interface in the browser's language when it is
  Vietnamese, otherwise English (with an English / Tiếng Việt switch on the first-run Today
  screen), 10 new words per day,
  pinyin visible, normal audio speed.
- Lessons are recommended in order but not locked; the pinyin foundation is recommended first.
- Where no vetted open Vietnamese gloss exists for a word, a machine-assisted gloss is acceptable
  provided it is flagged and visibly marked (constitution principle IV).
- Audio may come from recorded open audio or from the device's built-in Chinese voice; either
  satisfies "playable audio" as long as it works offline on the learner's devices.
- Typing Chinese (IME input) is not required; quiz answers are selected or drawn, not typed.
- Out of scope for v1: HSK 2 and above, speech recognition or pronunciation scoring, a full
  grammar course, accounts and cloud sync, social features, an AI chat tutor, notifications.
