# QA report: EChineseZ 001 (beginner HSK 1 app)

Independent QA review, 2026-12-22. Content version 2026.12.22-4. Reviewed against spec.md,
contracts/, data-model.md, quickstart.md, design/design.md and the constitution.

**How it was tested.** I tested a production build (`vite build`, served by `vite preview` on port
4207 from `dist-qa/`) in Playwright Chromium:

- **Sizes:** 360×640 and 390×844 with touch, and 1280×800.
- **Settings combinations:** light and dark themes; English and Vietnamese interface; glosses in
  English, Vietnamese or both.
- **Simulated time:** Playwright clock control for two weeks and longer.

I wrote the scripts myself and did not read the engineers' test files first. The scripts and about
400 screenshots are in the session scratch directory (`…/scratchpad/qa/`, with screenshots in
`shots/`). Screenshot names are cited below. Findings marked **[observed]** were reproduced in the
browser. Findings marked **[inferred]** come from reading code or content files and were not
exercised.

---

## Current verdict (final verification, 2026-12-23, content 2026.12.22-13): **ship — no blocker and no major remains**

**Fixed this round:**

- **M-7:** I scanned 450 lesson-quiz questions across all 23 lessons and found no defensible
  answer marked wrong. With the app's own normalisation, no two words share or contain each
  other's senses in English, Vietnamese or both, and recall prompts are distinct in all three
  modes. 爱 and 喜欢 now appear in the same question, and I judge that acceptable.
- **M-8:** after a busy day's reviews, Today shows "Đã ôn xong — hôm nay vậy là đủ" ("Reviews
  done — that's enough for today"), with the lesson as a secondary button only.
- **B-1** is now fully fixed, and m-18 to m-21, m-23 and m-24 are fixed.

**Pacing** (my own guided learners, 6 weeks; details at the end):

| Setting | HSK 1 finished | Longest day |
|---|---|---|
| 15 min | projected day 44–46 (22/23 lessons on day 42) | 14.7 min |
| 20 min | day 25 | 19.3 min |
| 20 min, slow learner (about 22 s per card) | projected day 53–56 (19/23 on day 42) | 21.5 min, on one review-only day |

The engineer's 44 and 25 days are confirmed. The amended SC-002 and SC-005 are met. The amendment
is an honest, documented trade-off, not a hidden one.

**Open, all minor:**

- **m-22 / m-27:** a 1-card "Ôn thêm 1 từ" ("Review 1 more") session still appears when 31 or
  61 cards are due.
- **m-25:** at the end of a session, a failed card comes back within seconds, sometimes back to
  back. For a weak learner the session tail becomes 1–2 cards repeated many times. It is not a
  loop, the counter stays honest, and nothing is lost. Worth a gap rule soon.
- **m-26:** 看 and 太 examples use senses their trimmed glosses no longer list.
- **m-28:** "Xong — tiếp theo" ("Done — next") on the first foundation unit leads away from
  Lesson 1.
- **m-29:** the Settings write race. A change is lost only if the page is reloaded within about
  10 ms, or closed within about 30 ms, of the tap; freezing the page (as backgrounding does)
  loses nothing. No practical risk.
- **m-30:** the done-state copy.
- **m-31:** "about 7 weeks if slow" should say about 8 weeks.

Still partly fixed, unchanged: M-2 (23 of 254 examples in Vietnamese) and M-5 (first review
offers "Easy 1.8 months"). m-17 was not re-checked.

## Re-verification verdict (2026-12-23, content 2026.12.22-8, kept as history): ship as is — no blocker remains — but fix M-7 and M-8 before the learner reaches week 3

The original blocker (B-1) is fixed for the cases that made it a blocker:

- Listening cards for the same-sounding pairs 他/她 and 坐/做 now say that two course words share
  the sound and reveal both.
- No two words share a whole Vietnamese or English gloss any more.

I re-ran the regression checks and found no regressions:

- the backup round trip;
- importing pre-fix backups with cards unlocked under the old rule;
- 17 bad-file cases;
- offline use and the same-origin request audit;
- keyboard use through the new dialog and the first-run language switch;
- double taps;
- 200% text.

Most minor findings are fixed.

**Still open:**

- **M-7 (new):** answers that partly overlap still get a defensible answer marked wrong.
  - Observed: the lesson quiz marks 爱 wrong for "to like; to be fond of", and both senses are in
    爱's own gloss.
  - Observed: in a review prompt in English mode, the word 年 shows only "year", which is also a
    sense of 岁.
- **M-8 (new):** the busy-review-day state does not take the lesson off the day. Once the
  learner clears the reviews, Today makes the lesson the main button again.
- **SC-002 still fails.** In the four-week simulation the day took 15–18 min at the pace I
  simulated in week 3, and 22–28 min at 20 s per card. A learner who follows Today still does a
  lesson every day.
- **SC-002 and SC-005 conflict.** A third run skipped the lesson whenever Today opened busy.
  That learner kept days at about 8–15 min, but was on lesson 17/23 at day 28, with a projected
  finish around day 49. So fixing M-8 makes SC-002 hold and SC-005 (30 days) fail. That is a
  product decision, not a bug.

None of these loses data or blocks a flow. The learner meets the 喜欢/爱 case in Lesson 15 and the
heavy days from about day 15, so that is the deadline for M-7 and M-8.

**Status of the 24 original findings:**

- 16 fixed;
- 6 partly fixed (B-1, M-1, M-2, M-5, m-17, and M-4, which has a residual 1-card session);
- 2 not fixed, both by decision (m-6, m-11);
- 0 regressed.

**New this round:** 2 major (M-7, M-8) and 7 minor (m-18 to m-24). The full re-verification
section is at the end of this file.

## Original verdict (2026-12-22, kept as history): ship after fixing the blocker

The engineering is solid where it matters most for a first real learner:

- **Data safety:** export and import round-trip two weeks of real history exactly. Every damaged,
  truncated, wrong-format and future-version file I tried was rejected cleanly, with state left
  unchanged.
- **Offline:** every route, the audio and the stroke data work. No request left the origin in
  about 1,050 requests.
- **Stability:** keyboard use, double-tap guards, clock and time-zone changes, and lost IndexedDB
  were all handled without a crash or any data corruption.
- **Teaching material:** the lesson notes and the pinyin foundation are accurate and good. The
  Vietnamese notes use Sino-Vietnamese (Hán Việt) links well.

**The blocker.** Some review cards have two correct answers but reveal only one:

- the exact homophones 他/她 and 坐/做 get audio→meaning cards;
- with Vietnamese-only glosses, 你/朋友 ("bạn"), 年/五 ("năm"), 不/零 ("không") and 会/能
  ("có thể") get meaning→hanzi prompts that cannot be told apart.

The learner is then taught that a correct answer is wrong, again and again, on some of the most
common words. The fix is small.

**The majors to plan for.** They do not stop day one, but this learner will feel them within two
weeks:

1. The daily workload goes past SC-002's 15 minutes from about day 8 and keeps growing.
2. With Vietnamese-only glosses, about 89% of example sentences show no translation.
3. On first open the interface is in English, with no prompt to choose a language.
4. Today misreports normal days as a backlog.
5. "Well known" is awarded after about a week, not the "about three weeks" the app's own copy
   promises.

If the owner sets the interface to Vietnamese for the learner before handing it over, and keeps
glosses on "both" until the blocker is fixed, the remaining risk is mostly fatigue from the
workload in week 2–3.

**Counts:** 1 blocker, 6 major, 17 minor.

---

## Findings

### Blocker

#### B-1: Review cards with two correct answers (homophone listening cards; ambiguous Vietnamese-only meaning→hanzi prompts) [observed]

- **Violates:**
  - Constitution (teach correct Chinese; do not mislead the learner).
  - FR-014 intent: a direction that cannot be answered uniquely is not a fair test.
  - The quiz already excludes homophones (core/quiz.ts `confusable()`), but review does not.
- **Repro (listening):**
  1. Complete the lessons with 坐 and 做 (or 他 and 她 in Lesson 1).
  2. Wait until listening cards exist (after recognition reaches Review, about day 3–7).
  3. In review, the card "Nghe và nhớ lại" plays *zuò*.
  4. Reveal shows only 坐 "ngồi; đi (xe buýt, máy bay)".
- **Observed:**
  - `shots/18-amb-listening-坐.png`.
  - A learner who recalled 做 "làm" was right, but the card tells them otherwise and invites
    "Quên".
  - This happens in every gloss mode.
  - The same applies to 他/她 (tā), which Lesson 1's own note says "sound exactly the same".
- **Repro (production, Vietnamese-only glosses):**
  1. In Settings, set glosses to Vietnamese only.
  2. Production cards ("Nhớ lại chữ Hán") show only the Vietnamese gloss.
- **Observed:**
  - `shots/18-amb-production-你.png` and `18-amb-production-朋友.png` both show just "bạn ≈".
  - `18-amb-production-年.png` shows "năm ≈", which is also the first sense of 五 "năm; 5".
- **From content [inferred, computed from words.json]:**
  - **Identical full Vietnamese gloss:** 你/朋友.
  - **Same first Vietnamese sense:** 不/零 "không", 会/能 "có thể", 年/五 "năm".
  - **Also a risk:** 岁 includes "năm".
  - **In English,** 会/能 "can", 看/看见 "to see" and 怎么/怎么样 "how?" share a first sense, but
    the full English glosses differ.
- **Expected:** every review card has exactly one answer that the learner can reach.
- **Fix direction:**
  - Do not create listening cards for exact homophones, or reveal every homophone with its
    meaning and accept either.
  - For production prompts, add a disambiguator when another course word shares a gloss: a second
    sense, a usage hint (bạn (đại từ) / bạn (bè)), the English gloss, or an example with the word
    blanked.
  - Add a content-validate check for gloss collisions within each gloss language.

### Major

#### M-1: Daily workload exceeds SC-002 (15 min) from about day 8 and keeps rising [observed]

- **Requirement:** SC-002, "clearing a day's due reviews plus one new lesson takes 15 minutes or
  less at the default daily limit".
- **Repro:** the two-week simulation below. One lesson a day, all due reviews cleared, a realistic
  grade mix (about 12% again, 15% hard, 63% good, 10% easy).
- **Observed:**
  - Grades per day were 50–55 on days 9–12 and 69–73 on days 13–15.
  - At the app's own 20 s per card (SECONDS_PER_CARD), that is 17–24 min of review plus about
    5 min of lesson.
  - Even at an optimistic 10 s per card, days 13–14 exceed 15 min.
  - On day 15 the forecast was 50 due the next day.
- **Cause [inferred]:** every word becomes three cards (recognition, then listening, then
  production). At one lesson a day, about 18 cards a day enter the pipeline, and review load rises
  until intervals lengthen.
- **Expected:** about 15 min per day, or the app keeps the day at 15 min.
- **Fix direction (any of):**
  - Gate new lessons on the review load (suggest a lighter day when due exceeds N).
  - Introduce production for a subset only, or later.
  - Fold the listening and recognition directions together in the early weeks.
  - Show an honest time estimate for the whole day on Today.

#### M-2: Example sentences have no Vietnamese translation, and the English one is hidden in Vietnamese-only mode [observed]

- **Requirement:** FR-006 ("an example sentence with pinyin and translation where available"),
  US1, and teaching quality for a Vietnamese-only beginner.
- **Repro:** set glosses to Vietnamese only, then open 你, 好 or 是 in a lesson, a review or the
  word page.
- **Observed:**
  - Chinese and pinyin appear with no translation: 你好，汤姆。 (`shots/18-amb-production-你.png`).
  - 不是吗？ on 是 (`shots/24-noaudio-word.png`).
- **Content [inferred, from content:validate]:** examples exist for 138 words (258 sentences). 258
  have English and only 29 have Vietnamese.
- **Expected:**
  - A translation the learner can read.
  - "Where available" is met in English, but the setting suppresses it.
- **Fix direction:**
  - When no Vietnamese translation exists, show the English one with a small "EN" tag, or use
    machine translation marked ≈.
  - Prioritise team-written Vietnamese translations for the first 5 lessons.

#### M-3: A Vietnamese browser gets an English interface with no language prompt [observed]

- **Requirement:**
  - SC-001 (first lesson within 10 min without outside help) for the target learner.
  - Spec Assumptions set the default interface to English, so this is a spec gap rather than a
    deviation.
- **Repro:**
  1. Open a fresh context with locale `vi-VN`.
  2. Open `/`.
- **Observed:**
  - Today is in English: "Start with sounds and tones…".
  - The only route to Vietnamese is the 设 "Settings" tab, then "Interface language".
  - A reader with no English has no cue.
- **Expected:**
  - Either default to `navigator.language` when it is `vi`,
  - or show a one-time bilingual "English / Tiếng Việt" choice on first run.

#### M-4: Today reports a backlog that is not one, and forces a second mini-session [observed]

- **Requirement:**
  - design.md §6 Today: the backlog state applies only when due exceeds session size (30).
  - FR-001 (one clear primary action).
- **Repro:** the simulation from day 4. 19 cards due, session size 30.
- **Observed:**
  - Today says "Ôn theo từng lượt 18 từ. Làm một lượt bây giờ, phần còn lại để sau." ("Review in
    sessions of 18 words. Do one session now and the rest later.") The button reads "Ôn 18 từ
    bây giờ" ("Review 18 now").
  - After finishing, a new 1–2 card session is offered.
  - The same happened with 21 due ("sessions of 20") and 30 due ("27").
  - Evidence: `shots/sim2-d04-today-before.png`, `sim2-d05-today-before.png`,
    `sim2-d07-today-before.png` and the matching `*-today-mid.png`.
- **Cause [inferred]:**
  - TodayScreen.tsx:167 sets `backlog = dueCount > nextSessionSize`.
  - selectSessionCards takes at most one card per word, so when two directions of a word are due,
    nextSessionSize < dueCount even though dueCount ≤ 30.
- **Expected:** "19 words to review · about 6 minutes" and one session that clears the day,
  including sibling cards later in the session.
- **Fix direction:**
  - Take the backlog decision from dueCount against sessionSize.
  - Let a session include a word's second direction once the first has been answered, spaced
    apart, or queue it at the end.

#### M-5: "Well known" and long first intervals arrive far sooner than the app promises [observed]

- **Requirement:**
  - design.md copy: "A word becomes well known after about three weeks of good reviews."
  - FR-013 intent: honest progress.
- **Observed:**
  - A new card's first review offered "Dễ 1,8 tháng" (Easy, 1.8 months) and "Nhớ 5 ngày" (Good,
    5 days). See the simulation logs and `shots/sim2-d02-*`.
  - In the simulation, 3 words were "well known" on day 5 and 38 on day 15. That is 38 of 90
    learned words, with recognition at ≥21 days after only 2–3 successful reviews.
  - One tap of "Easy" the day after a lesson hides the word for about 54 days.
- **Expected:**
  - "Well known" reflects about three weeks of demonstrated retention.
  - First-review intervals suit a beginner who has seen the word once.
- **Fix direction:**
  - Define well known by elapsed successful history (for example, at least 3 successful Review
    grades and at least 21 days since first learned) rather than by scheduledDays alone.
  - Consider capping the first-review Easy interval, for example at 7–10 days, during the first
    month.
  - Or rephrase the copy.

#### M-6: The time estimate understates the day, and the daily limit can be overshot without notice [observed]

- **Requirement:** FR-003 ("tell them when it is reached") and SC-002 transparency.
- **Observed:**
  - Simulation day 8: lesson 7 brought the day to 6/10 new words.
  - Lesson 8 (6 words) started without a prompt, because the check runs only at lesson start,
    and ended at 12/10.
  - Today's "about N minutes" counts only the next session, never the day's total (see M-4).
- **Expected:**
  - Warn before a lesson that would cross the limit ("This lesson has 6 words; you have 4 left
    today").
  - Give a realistic estimate for the day.
- **Note:** this may be acceptable by design (finishing a started lesson). I list it as major
  because together with M-1 it hides how heavy the day is.

### Minor

| ID | Finding | Evidence | Fix direction |
|---|---|---|---|
| m-1 | After a missed day (and after a month away), Today's heading reads "Chào mừng bạn" ("Welcome"), the same as first run, rather than "Welcome back". Streak reset is correct. | [observed] `shots/sim2-d07-today-before.png`, `27-break-today.png` | Separate copy for "streak broken" and "returning after a break". |
| m-2 | Word list with "hide pinyin" on: rows show no per-row reveal control (ui-routes contract). | [observed] `shots/14-words-hidepinyin.png` | Add the tap-to-reveal affordance from the contract. |
| m-3 | Review answer shows pinyin twice after reveal (once under the hanzi, again in the answer block). | [observed] `shots/14-review-vionly-revealed.png` | Show it once. |
| m-4 | With IndexedDB unavailable, Progress renders blank, unlike Today, which warns. | [observed] t15 | Use the same storage-unavailable state on Progress. |
| m-5 | Two tabs can grade the same card twice (log has `w-他:recognition` graded 3 in tab A and 1 in tab B, within seconds). No crash, and the schedule stays coherent (last write wins). | [observed] t09 | Re-read the card before applying a grade and skip it if it was already reviewed after the session started. |
| m-6 | Reload mid-quiz restarts the lesson at its intro (allowed by spec as a clean restart). Browser Back mid-lesson leaves without the exit confirmation that the ✕ button gives. | [observed] t09 | Use the same confirm for history navigation, or keep quiz position in sessionStorage. |
| m-7 | Progress accuracy reads "90 % · 176 lần ôn" (176 reviews) when about 560 grades were given. The figure counts only Review-state logs (data-model), but the label suggests all reviews. | [observed] `shots/sim2-d15-progress.png` | Relabel, for example "176 lượt ôn từ đã nhớ" ("176 reviews of remembered words"), or count all reviews. |
| m-8 | Search: "thank you", "bye" and full-width "ＸＵＥ" find nothing. Meanings match from word starts ("to thank", "goodbye"). | [observed] t12 | Normalise NFKC; match within words for multi-word queries. |
| m-9 | Pinyin questions for neutral-tone words (吗, 呢) use unrelated pinyin as distractors (wǒ, mǎi, nián), so they are trivial. | [observed] t04 | Use ma/mā/má/mǎ-style variants and keep the neutral form as the key. |
| m-10 | Pinyin question for 不客气 may offer "bù kèqi" (citation tone) as a wrong option, while the app teaches tone sandhi as written "bú". | [inferred] quiz.ts tone variants | Exclude the citation-tone variant of sandhi syllables from the distractors. |
| m-11 | Character page "Built from" and memory hints are English-only in the Vietnamese interface (labelled "(bằng tiếng Anh)", "in English"). | [observed] t11 | Translate later; the label is honest. |
| m-12 | Focus after navigation: on Today, focus lands on `<body>`, while lesson routes focus the h1. Keyboard and screen-reader users lose their place. | [observed] t08 | Move focus to the h1 on every route. |
| m-13 | Unit title mismatch: English "Simple finals" vs Vietnamese "Vần đơn và vần ghép" ("simple and compound finals"). | [observed] Learn screen | Align the titles. |
| m-14 | Copy inconsistencies: 对不起 vi gloss "Tôi xin lỗi" (capitalised sentence among lower-case glosses); 的 vi "~(hậu tố sở hữu)" (machine-translation artifact). | [observed] word pages | Content edit. |
| m-15 | The quiz counter total grows on each miss ("1 of 12", then "2 of 13"). Honest, but discouraging. | [observed] t24 | Show "+1 to repeat" separately, as review does. |
| m-16 | At 200% text size on 360 px, grade buttons and "Từ tiếp theo" ("Next word") break mid-syllable ("Qu/ên", "ph/út", "tiế/p the/o"). The review answer is visible only in a strip about 260 px tall above the 372 px fixed footer, so the learner must scroll. No content is lost and there is no horizontal overflow. | [observed] `shots/23-zoom200-REVEAL.png`, `23-zoom200-WORD.png`, `30-zoom-reveal-scrolled.png` | Stack the grade buttons 2×2 at large text, use `word-break: keep-all` / `hyphens: none`, and avoid fixed footers when the root font is large. |
| m-17 | Repository: README says "The generated content is committed", but the repository has no commits (everything is untracked; content:validate also prints "no committed words.json yet"). `npm ci` reports 4 moderate advisories in dev dependencies (0 in production) and a deprecated glob@11. | [observed] scratch `npm ci` | Commit before hand-off, or reword. Update the dev dependencies. |

Dropped after checking: Vietnamese hint for b, "Gần với p trong “pin”" ("close to the p in
“pin”"). I first read this as English "pin" (aspirated), but it means the Vietnamese loanword
*pin* (battery), whose p is unaspirated. That matches Mandarin b, and the hint is correct. It
contrasts properly with p's "Tiếng Việt không có âm này" ("Vietnamese has no such sound").
Optional: write "pin (cục pin)" so that it cannot be read as English.

---

## FR / SC table

| Req | Result | Basis |
|---|---|---|
| FR-001 | Pass | Today seen in first-run, due, backlog, limit reached, done-for-today, all-lessons-done and after-break states; one primary action each (`shots/22-alldone-*`, `14-today-limit.png`, `27-break-today.png`). The backlog wording is wrong (M-4). |
| FR-002 | Pass | Simulation: +1 per active local day, reset after a missed day, best kept. A time-zone change (LA, +14) kept the streak. Ending a review after 1 grade counted the day (t27). |
| FR-003 | Pass (with M-6) | Limit 6: "Done for today", and a dialog offering "Learn anyway" / "Stop for today". The limit can be overshot inside a started lesson. |
| FR-004 | Pass | 9 foundation units (216 sound items in content). Initials, finals, four tones and the neutral tone are each playable (bo1.mp3 observed) with Vietnamese and English explanations. |
| FR-005 | Pass | 150 words, 23 lessons of 6–8, each word in exactly one lesson (computed from content). |
| FR-006 | Partial | Hanzi, tone-marked pinyin, both glosses and audio present for all 150 (8 via syllable fallback, all files exist). Examples for 138/150 words; only 29/258 examples have Vietnamese, and none show in Vietnamese-only mode (M-2). |
| FR-007 | Pass | ≈ mark with accessible name "Machine-translated"/"Dịch máy" on 143 machine-translated Vietnamese glosses. Notes carry the team-written green rule, explained in Credits. The 7 team-written Vietnamese glosses carry no mark (not required). |
| FR-008 | Pass | Lesson notes in the selected languages; accurate (see content section). |
| FR-009 | Pass | Words one at a time, then a quiz mixing meaning, listening, pinyin and character (t03, t04). |
| FR-010 | Pass | Immediate feedback with the correct answer; misses re-asked 2 questions later and before the summary (t03, t24). |
| FR-011 | Pass | Lesson marked complete; all lessons reachable from the start; words enter review the next day. |
| FR-012 | Pass | Tone drill (10 of 40, replay, per-answer comparison, 9/10 stored) and syllable drill (8/10 stored) (`shots/19-*`). |
| FR-013 | Pass (with M-5) | FSRS via ts-fsrs. Intervals lengthen with success and shorten after "Again" (export log: new card Good → 5 d; 好 Again → 1 min, then Good → 16 min, then next day; Review-state Good intervals grow to 17–24 d). |
| FR-014 | Partial | Three directions exist, introduced in stages. Some cards have two correct answers (B-1). |
| FR-015 | Pass | Four grades, each showing its interval (Quên/Khó/Nhớ/Dễ, plus English). Keys 1–4 and Enter work. |
| FR-016 | Pass | "Again" cards return in the session ("1 to repeat"; 7 grades for 6 cards on day 2). |
| FR-017 | Pass | Ending early kept the grades (t27: 5 graded, 222 → 217 due). Reload mid-review kept the grades given (t09). |
| FR-018 | Pass | Stroke animation and replay seen for 你, 谢 and 人, offline too. 178/178 characters have stroke data. |
| FR-019 | Pass | Mouse and real CDP touch strokes accepted; wrong strokes rejected; hint ("follow the highlighted stroke") after 3 misses; "Done! 3 mistakes", stored as best (t20, t21). Page did not scroll while drawing. |
| FR-020 | Pass | Radical and components shown for 你 (English-only text in the Vietnamese UI, m-11). |
| FR-021 | Pass | Every quickstart query behaves as written, including "xin chào" (lesson hit) and "ta". Filters Learned/Learning/Not started/Well known work (t32). Gaps: m-8. |
| FR-022 | Pass | Progress figures match my own computation from the exported data (90/150, 38 well known, 90%, best 9, characters practised 2 after t20). |
| FR-023 | Pass | Gloss and interface language take effect immediately, including in an open review in another tab. |
| FR-024 | Pass (m-2) | Hide pinyin works in review ("Show pinyin"); audio speed setting present with a preview button. The word-list per-row reveal is missing. |
| FR-025 | Pass | Persistent profiles across restarts; reload keeps state. |
| FR-026 | Pass | Export (one download on double tap); import validated, with confirm and summary before replace; 13 bad-file cases rejected with state unchanged (t06, t07, t17). |
| FR-027 | Pass (Chromium) | No installability errors (CDP); manifest valid; 665 precached; full lesson, review, drills, audio and stroke data offline. Real-device install not verified. |
| FR-028 | Pass | No account; 0 cross-origin requests out of 1,051; no analytics found. |
| FR-029 | Pass | Credits lists 19 sources with licenses; NOTICE has the same 19. |
| FR-030 | Partial | Phone and laptop OK; keyboard OK; accessible names and lang attributes good. 200% text usable but awkward (m-16). Screen reader not verified. |
| SC-001 | Pass (English reader) / at risk (Vietnamese-only) | Lesson 1 completed in about 4–6 min of simulated use. A Vietnamese-only reader starts in English (M-3). |
| SC-002 | **Fail** | 17–29 min per day from day 8 when clearing all reviews (M-1). |
| SC-003 | Pass | 150/150 reachable, each with hanzi, pinyin, English, Vietnamese and audio (8 by syllable fallback). |
| SC-004 | Pass | 178/178 characters have stroke data; the writing quiz worked on every one I tried (人, 你, 谢). |
| SC-005 | Pass (inferred from pace) | One lesson a day finishes 23 lessons in 23 days, within the 10-word limit. The simulation reached lesson 14 by day 15 with one missed day. |
| SC-006 | Pass (desktop CPU, 4× throttle) | Routes usable 124–176 ms after navigation from the service-worker cache; first load about 1.8 s. Not measured on a real mid-range phone. |
| SC-007 | Pass | Offline: lessons, review, drills, audio and characters all worked (t05). |
| SC-008 | Pass | Real two-week history (258 cards, 566 logs) round-trip: all tables identical; Today, Progress and Words identical. |
| SC-009 | Pass | Sweep of 11 screens × 2 languages × 2 themes × 2 sizes found no untranslated interface text. Character "Built from" content is English by design and labelled. |
| SC-010 | Pass | credits.json, the Credits page and NOTICE agree (19 entries). Bundled transitive MIT packages (scheduler, html-parse-stringify, void-elements) are not listed [inferred]; arguably covered by the "React" and "i18next" entries. |

---

## Two-week simulation

**Setup.**

- Vietnamese interface, Vietnamese-only glosses, Asia/Ho_Chi_Minh time zone, start Monday
  2027-01-04 at 08:00.
- Each day: clear all due reviews, then one lesson.
- Grade mix: about 12% again, 15% hard, 63% good, 10% easy.
- Day 6 missed. Day 8 has two lessons (a large-backlog day).

**How minutes are estimated.** Review minutes = grades × 20 s (the app's own SECONDS_PER_CARD).
Each lesson is about 5 min (6–8 word cards plus a 12–16-question quiz).

| Day | Date | Due at start | Grades given | New words | Est. minutes | Streak (start → end) |
|---|---|---|---|---|---|---|
| D1 | Mon 4 Jan | 0 | 0 | 6 (L1) | 5 | 0 → 1 |
| D2 | Tue 5 Jan | 6 | 7 | 6 | 7 | 1 → 2 |
| D3 | Wed 6 Jan | 12 | 12 | 6 | 9 | 2 → 3 |
| D4 | Thu 7 Jan | 19 (shown as "sessions of 18") | 22 | 6 | 12 | 3 → 4 |
| D5 | Fri 8 Jan | 21 | 25 | 6 | 13 | 4 → 5 |
| D6 | Sat 9 Jan | missed | 0 | 0 | 0 | 5 → 0 |
| D7 | Sun 10 Jan | 30 | 36 | 6 | 17 | 0 ("Chào mừng bạn") → 1 |
| D8 | Mon 11 Jan | 36 | 41 | 12 (two lessons, 12/10, no prompt) | 24 | 1 → 2 |
| D9 | Tue 12 Jan | 46 | 50 | 6 | 22 | 2 → 3 |
| D10 | Wed 13 Jan | 45 | 50 | 7 | 22 | 3 → 4 |
| D11 | Thu 14 Jan | 43 | 55 | 7 | 23 | 4 → 5 |
| D12 | Fri 15 Jan | 46 | 54 | 7 | 23 | 5 → 6 |
| D13 | Sat 16 Jan | 62 | 72 | 7 | 29 | 6 → 7 |
| D14 | Sun 17 Jan | 63 | 73 | 8 | 29 | 7 → 8 |
| D15 | Mon 18 Jan | 63 | 69 | 0 | 23 | 8 → 9 |

**Day 15 state.**

- **Progress:** 60% (90/150 learned), 38 well known, accuracy 90% over 176 Review-state reviews,
  best streak 9. This matches my independent computation from the export.
- **Cards:** recognition 90, listening 86, production 82.
- **Forecast:** 50 due on 19 Jan, then 29 and 22.

**Other observations.**

- **Large backlog:** a separate run that did one 30-card session a day without clearing reached
  101 due on day 15. Today handled it calmly ("101 words to review · Review in sessions of 30 ·
  Review 30 now", `shots/11-light-en-1280-_.png`).
- **Month away:** after a 31-day break, 222 were due. Re-learning intervals were sensible (1 d,
  2 d, 17 d). Nothing stranded the learner.
- **Clock moved back 7 days:** no crash, nothing due, no negative intervals. Restoring the clock
  restored everything.

---

## Teaching quality and content doubts

**Overall.** The lesson notes, foundation explanations and tone descriptions are accurate and
well judged for a Vietnamese speaker:

- f is likened to "ph"; p and the retroflex sounds are explained as absent from Vietnamese;
- Hán Việt links are given;
- third-tone sandhi is explained in 你好;
- 他/她 are flagged as homophones.

**Pinyin and tones.** Across the 150 words, pinyin and tone marks were correct as far as I
checked: high confidence for the whole list. The written sandhi forms I looked at (不客气 bú
kèqi, 不是 bú shì in examples) are handled.

**Marking.** Machine-translated Vietnamese glosses are marked ≈ (143 of 150).

| Word | Issue | Confidence |
|---|---|---|
| 会 | Gloss says "can", but the example teaches the "will" sense. Contradictory to a beginner. | High |
| 个 | Example 哪个是汤姆的？ translated "Which ones are Tom's?"; 哪个 is singular ("Which one"). | High |
| 先生 | Example pinyin "qián xiānsheng": the surname should be capitalised, "Qián xiānsheng". | High |
| 你/朋友, 年/五, 不/零, 会/能 | Same Vietnamese gloss or first sense (B-1). | High |
| 上 | Example teaches 上个月 "last month" while the gloss leads with "above". | Medium |
| 想 | Example rendered "We think of him"; the natural sense is "miss". | Medium |
| 很 | Vietnamese example "Hôm nay cực nóng" ("extremely hot today") overstates 很 ("rất"). | Medium |
| 喂 | Example "Hey, is it 120?" is odd. | Medium |
| 时候 | English gloss "length of time" misleads for 什么时候 ("when"). | Medium |
| 大 | Vietnamese includes "vĩ đại" ("great", grand), wrong register for HSK 1. | Medium |
| 吃 | Vietnamese "tiêu thụ" ("consume") is a calque from the English gloss. | Medium-high |
| 的 | Vietnamese "~(hậu tố sở hữu)" ("possessive suffix") is a machine-translation artifact. | High (cosmetic) |
| 后面 / 前面 | Pinyin treated inconsistently (hòumian neutral vs qiánmiàn full tone). Both are attested, but the difference is unexplained. | Low-medium |
| 都 | Vietnamese "hoàn toàn" ("completely") is not the HSK 1 sense ("đều"). | Low-medium |
| 住 | Example 我和汤姆住 is unnatural without a place. | Low |
| 多 | Example lacks final punctuation. | High (cosmetic) |
| 汤姆 | "Tom" appears in many examples with no note on who or what it is. | — |

---

## What I could not verify

- **Real sound.** I confirmed that playback was requested (`HTMLMediaElement.play` and
  `speechSynthesis.speak` calls) and that files fetch and decode. I could not judge recording
  quality or the zh-CN voice fallback by ear, or Range-request seeking on iOS Safari.
- **Real devices:**
  - iOS Safari and Android Chrome install;
  - standalone display;
  - the silent switch;
  - storage eviction and persistence prompts;
  - touch writing with a finger (I used CDP touch events);
  - performance on a real mid-range phone (SC-006).
- **Screen readers** (VoiceOver, TalkBack). I checked only accessible names, roles and `lang`
  attributes in the DOM.
- **The service-worker update prompt** (a new version deployed while the app is open).
- **Long-term scheduling** beyond 45 simulated days, and the 365-day cap.
- **Learner experience:** whether a real beginner understands self-grading ("Quên/Khó/Nhớ/Dễ")
  without guidance.
- **English-only gloss mode** was spot-checked through the live setting switch only, not walked
  end to end.

## What I would test next

1. A real Vietnamese learner, or a Vietnamese speaker, on an Android phone for 3 days with a
   think-aloud. Watch whether they find the language setting, how they grade, and how long days
   8–15 take.
2. An iOS Safari install: offline, audio after the silent switch, writing with a finger,
   storage persistence after 7 days unused.
3. A VoiceOver/TalkBack pass on lesson, quiz, review and writing.
4. Re-run the simulation after fixes to B-1, M-1 and M-4, with a less diligent learner (40% again)
   to see whether the backlog becomes unrecoverable.
5. A native-speaker review of all 258 example sentences, and of the Vietnamese glosses for the
   first 6 lessons.

---

## Re-verification, 2026-12-23 (content version 2026.12.22-8)

**Method.**

- **Build and browser:** a fresh production build (`vite build` into `dist-qa/`, served by
  `vite preview` on port 4207) in Playwright Chromium, with the same device sizes as before.
  Scripts `t41`–`t52` and `sim3.mjs` are in the scratch `qa/` folder; screenshots in
  `qa/shots/` are cited by name.
- **No reliance on the engineers' tests:** I did not read their tests or the change list beyond
  the coordinator's summary. I read code only to explain what I observed.
- **Labels:** [observed] means seen in the browser. [inferred] means taken from code or content
  files.

### Status of every original finding

| ID | Status | Evidence |
|---|---|---|
| B-1 | **Partly fixed** | **Listening, fixed [observed]:** listening cards for 他/她 and 坐/做 say "Có 2 từ trong khoá học phát âm giống hệt nhau. Nhớ ra từ nào trong số đó cũng tính là đúng." ("2 course words sound exactly the same. Recalling either counts as right.") and reveal both words with their meanings. Checked in all three gloss modes (t42, `shots/42-*`). **Exact collisions, fixed [observed]:** "recall the characters" prompts for all 22 words of the old collision pairs and their neighbours were walked in English-only, Vietnamese-only and both modes, and no two prompts are identical (t42 logs). **Lesson-context line, not exercised:** it could not be triggered, because no exact collisions remain in the content. **Still open:** partial overlaps (new M-7). |
| M-1 | **Partly fixed** | Load now arrives later and peaks lower: 27–46 grades a day in days 9–16, against 50–73 before. SC-002 still fails in week 3 and from week 2 at 20 s per card (see the four-week table). The busy-day guard does not work in practice (M-8). |
| M-2 | **Partly fixed** | [observed] With Vietnamese-only meanings, examples without a Vietnamese translation now show the English one with an "EN" tag (t42: "你好，汤姆。 … EN Hello, Tom."). Only 26 of 256 examples have a Vietnamese translation [inferred, words.json], so a learner who reads no English is no better off in practice. |
| M-3 | **Fixed** | [observed] Browser locales `vi-VN` and `vi` open in Vietnamese; `en-US`, `zh-CN` and `fr-FR` open in English. First-run Today shows an "English / Tiếng Việt" switch (group "Language · Ngôn ngữ"). It works by Tab and Enter or Space, focus stays on the button, the choice persists across reload, Settings agrees, and the switch disappears once learning starts (t43, t43b, `shots/43-firstrun-vi-VN.png`). |
| M-4 | **Partly fixed** (main fix works; residual) | [observed] The backlog message now appears only when more than 30 are due (day 13, 29 due: one session; day 14, 36 due: "sessions of 30"). Residual: on 4 of 28 days a trailing **1-card** third session was still forced (day 14: 30 + 5 + 1; also days 16, 21 and 25), from the rule that keeps two directions of a word apart (m-22). |
| M-5 | **Partly fixed** | [observed] "Well known" now needs about three weeks: 0 until day 21, then 26–27 on day 28 in both runs, so the copy "about three weeks of good reviews" is now true. Two issues remain. First, the first-review intervals are unchanged ("Easy 1.8 months", `shots/47-review-reveal.png`). Second, Progress shows "0 từ đã thuộc" ("0 words well known") for three weeks with no explanation (m-20). |
| M-6 | **Fixed** | [observed] A dialog warns before a lesson that would pass the limit ("Bài này vượt quá giới hạn từ mới hôm nay … có 6 từ mới, còn … 4 từ" — "This lesson goes past today's new-word limit … 6 new words, 4 left"; simulation day 8, t44, t49). Today's estimate now covers every due review at the measured pace. Its wording overstates what it covers (m-18). |
| m-1 | Fixed | "Chào mừng bạn quay lại" ("Welcome back") after the missed day (simulation day 7). |
| m-2 | Fixed (different approach) | One "Show pinyin" button for the whole list reveals the pinyin for every row (t47, `shots/47-words-hidepinyin.png`). |
| m-3 | Fixed | Pinyin appears once after reveal (`shots/47-review-reveal.png`). |
| m-4 | Fixed | With IndexedDB unavailable, Progress shows the storage warning (t15 re-run). |
| m-5 | Fixed | The second tab's grade for a card already graded is not logged (only `w-他:recognition:3` in the logs). Small quirk: tab B then shows "1 to repeat" for its ignored "Again". |
| m-6 | Not fixed (by decision) | Browser Back mid-lesson still leaves without the exit confirmation (t09 re-run). |
| m-7 | Fixed | "Độ chính xác khi ôn, 176 lượt ôn cách nhau từ một ngày" ("review accuracy, 176 reviews at least a day apart") explains what is counted. |
| m-8 | Fixed | "thank you" finds 谢谢; "bye" and "goodbye" find 再见; "ＸＵＥ" finds 学生/学校/学习/同学 (t12 re-run). |
| m-9 | Fixed | 吗 is offered as ma/mā/má/mǎ/mà and 呢 as ne/nē/né/ně/nè (t50). |
| m-10 | Fixed | The 不客气 options never include "bù kèqi" in 3 runs (t50). |
| m-11 | Not fixed (by decision) | Unchanged. |
| m-12 | Fixed | Focus moves to the h1 on Today and on Words after navigation (t47). |
| m-13 | Fixed | The English title is now "Simple and compound finals". |
| m-14 | Fixed | 对不起 vi "xin lỗi; xin thứ lỗi"; 的 vi "của; (trợ từ sở hữu)". |
| m-15 | Fixed | The counter reads "3 of 12 · 1 to repeat" and the total no longer grows (t24 re-run, `shots/51-喜欢-character-fb.png`). |
| m-16 | Fixed | At 200% text on 360 px, the grade buttons sit 2×2 with no breaks inside words. Review, Today busy state and the new dialog have no horizontal overflow (`shots/44-zoom-*`). |
| m-17 | Partly fixed | The README now says truthfully that nothing is committed. `npm audit` still reports 4 moderate advisories (dev dependencies). |

### New findings

#### M-7 (Major): overlapping meanings still mark a defensible answer wrong, in the lesson quiz and in review [observed]

- **Violates:** the constitution and the B-1 decision ("would a real learner be marked wrong for a
  defensible answer?").
- **Repro (quiz, auto-graded):**
  1. Set glosses to English (or keep the default "both").
  2. Take Lesson 15.
  3. Answer the question "Which word means this? — to like; to be fond of" with 爱.
- **Observed:**
  - The quiz says "Not quite", marks 喜欢 as correct and re-asks the item
    (`shots/51-喜欢-character-fb.png`). This happened in 2 of 2 attempts.
  - The app's own gloss for 爱 is "to love; to be fond of; to like" and, in Vietnamese,
    "yêu; thích". So **every sense the prompt shows is a listed sense of 爱** in English, and
    "thích" is shared in Vietnamese.
  - A scan of about 950 quiz questions (all 23 lessons twice, plus Lessons 11, 12, 15 and 23 six times each) found the same pattern for 岁 (meaning question with the
    option "year", which is 年's gloss and also one of 岁's English senses).
  - 怎么 and 怎么样 appear as options of the same question.
- **Review prompts [observed, t42]:**
  - In English mode, the 年 card shows only "year", which is also a sense of 岁.
  - 喜欢's card shows "to like; to be fond of", which is contained in 爱.
  - Vietnamese mode has no exact subsets, but there are near-overlaps: 怎么样 "ra sao?; thế nào?"
    against 怎么 "như thế nào?; tại sao?", 很 "rất; khá" against 太 "quá (nhiều); rất", and
    喜欢/爱 "thích".
- **Cause [inferred]:**
  - The content check rejects only a shared *first* sense or an identical *whole* list.
  - The quiz's `confusable()` compares first senses only (core/quiz.ts:159).
  - Computed from words.json: in English, 年⊆岁 and 喜欢⊆爱 (every sense of the first is a sense
    of the second). Pairs sharing any sense: 会/能 "can", 喜欢/爱, 太/很 "very", 岁/年 "year",
    看/读 "to read". In Vietnamese: 三/爸爸 "ba", 喜欢/爱 "thích", 太/很 "rất", 好/是 "đúng".
- **Expected:** no question offers two options that the displayed glosses both support, and no
  recall prompt is fully covered by another word's senses.
- **Fix direction:**
  - In the quiz, treat words sharing *any* displayed sense as confusable.
  - Extend the content check to the "subset" case for each gloss mode.
  - Trim misleading senses: 爱 "to like" (keep "to love; to be fond of"), 岁 "year" (keep "years
    of age"), 看 "to read". Or let the prompt show a disambiguator for those words.

#### M-8 (Major): on a busy review day the lesson becomes the main button again as soon as the reviews are done [observed]

- **Violates:** SC-002 and the fix decision for M-1 ("makes the lesson optional").
- **Repro:** the four-week simulation (guided learner, who taps whatever Today's main button
  offers). On day 17, 40 were due at an estimated 8 min.
- **Observed:**
  - Before reviewing, Today correctly shows "Bài tiếp theo · hôm nay không bắt buộc" ("Next
    lesson · optional today") and "Hôm nay nhiều từ cần ôn … Bài này có thể để đến mai" ("A lot
    to review today … this lesson can wait until tomorrow"), with "Ôn 30 từ bây giờ" ("Review 30
    now") as the main button (`shots/sim3-guided-d17-before.png`).
  - After clearing the reviews, Today shows "Bài 16: Mua sắm" with the dark main button "Bắt đầu
    Bài 16" ("Start Lesson 16") and no busy note (`shots/sim3-guided-d17-step1.png`).
  - On every busy day (days 17–24 in the guided run, days 15–23 in the diligent run), the learner
    who follows Today did the lesson. The guided learner finished all 23 lessons on day 24,
    exactly the pace of the "lesson every day" learner, so the busy-day state never reduced a
    day's load.
- **Cause [inferred]:** busy is computed from the reviews *still due* (`due.length > 0 &&
  isBusyReviewDay`, db/queries.ts:111). Once they are cleared it is false.
- **Expected:** on a day that started busy, after the reviews, Today says the day is done and
  offers the lesson only as a secondary "Vẫn học bài này" ("Learn this lesson anyway").
- **Fix direction:** base "busy" on the day's whole review workload (graded today plus still
  due), or remember the decision for the rest of the local day.

#### Minor

| ID | Finding | Evidence | Fix direction |
|---|---|---|---|
| m-18 | Today says "Tổng cộng hôm nay khoảng N phút" / "About N minutes in all today", but N counts reviews only, even when a lesson (the app itself assumes 7 min) is on offer. Example: 20 due shows "khoảng 4 phút" next to "Bắt đầu bài học". | [observed] `shots/45-st-vi-20-0.png` | Say "Reviews: about N minutes", or add the lesson when it is offered. |
| m-19 | With the daily limit already reached (10/10) and reviews due, the lesson card still offers "Bắt đầu bài học", or only the busy note, with no limit notice. Only the dialog on the lesson page says so. | [observed] `shots/45-st-vi-20-10.png`, `45-st-vi-40-10.png` | Show the limit state on the card as well. |
| m-20 | Progress shows "Đã học 90/150 từ, trong đó 0 từ đã thuộc" ("90 of 150 learned, 0 of them well known") with an empty "Đã thuộc" ("well known") legend for the first three weeks. Nothing explains why. The explanation exists only in the Words filter's empty state. Discouraging for a learner on a 14-day streak. | [observed] `shots/sim3-diligent-d14-progress.png` | Under the 0, add "Từ sẽ được tính là đã thuộc sau khoảng ba tuần ôn tốt" ("Words count as well known after about three weeks of good reviews"), or show "đang vững dần" ("getting stronger") counts. |
| m-21 | "Nên học trước: Bốn thanh điệu" ("Recommended first: The four tones"), or the next foundation unit, stays on Today for a learner on Lesson 16 with an 11-day streak. | [observed] `shots/sim3-guided-d17-step1.png` | Stop recommending foundation "first" once vocabulary lessons are under way, or reword it as "Ôn lại âm: …" ("Review the sounds: …"). |
| m-22 | Trailing 1-card sessions: after "Ôn thêm 5 từ" ("Review 5 more"), the learner is offered "Ôn thêm 1 từ" ("Review 1 more"), on 4 of 28 days. | [observed] scratch `sim3-diligent/cards.jsonl` session ends | Allow a smaller gap when only the sibling remains, or merge the card into the previous session's end. |
| m-23 | Edited glosses keep the machine-translation mark: 你 "bạn (ngôi thứ hai)≈" (the part in brackets was written by the team), and 对不起. Provenance is still `mt`. | [observed] word pages; [inferred] words.json | Mark edited entries as team-written. |
| m-24 | Example sentences (review of the replacements): 我怎么回家? uses a half-width "?"; 零在一前面。 is unnatural; 你不是我。 ("You're not me") is an odd teaching sentence; 年 has two near-identical examples; the Vietnamese "Anh ta …" for 他 has a slightly cold tone; 我认识这些学生 is rendered "sinh viên" (university students) while the gloss of 学生 is "học sinh" (pupil). | [inferred] words.json, partly [observed] on cards | Content pass. |

### Content re-read: changed Vietnamese glosses, as they appear on a card

| Word | Now | Verdict |
|---|---|---|
| 你 | bạn (ngôi thứ hai) | Correct and card-sized. "ngôi thứ hai" ("second person") is grammar jargon but clear. "bạn (đại từ)" ("pronoun") would read more naturally. |
| 朋友 | bạn bè; người bạn | Natural. |
| 年 | năm (thời gian) | Correct, but slightly odd ("year (time)"). "năm (12 tháng)" ("year (12 months)") would read better. |
| 五 | số năm; 5 | Natural. |
| 不 | không (phủ định); không phải | Correct. |
| 零 | số không | Natural. |
| 会 | biết (làm gì); sẽ | Good: separates it from 能 and matches the new examples ("Can he write…", "Will it rain…"). |
| 能 | có thể; có khả năng | Natural. |
| 岁 | tuổi | Ideal. |
| 都 | đều; tất cả; cả hai | Good; the old "hoàn toàn" ("completely") is gone. |
| 的 | của; (trợ từ sở hữu) | Good. |
| 怎么 | như thế nào?; tại sao? | Correct. Overlaps 怎么样 (M-7). |
| 怎么样 | ra sao?; thế nào? | Correct. Overlaps 怎么 (M-7). |
| 时候 | lúc; khi; thời gian | "lúc; khi" are right. "thời gian" ("time", the word for 时间) is a stretch. |
| 上 | phía trên; lên; trước | Fine. "trước" ("previous") supports the 上个月 ("last month") examples. |

The five example sentences I flagged are replaced or fixed (confidence high):

- 会: "Can he write…" and "Will it rain…" now match its two senses.
- 个: "这个人很高兴 / This man is happy" (人 is "person", but acceptable).
- 先生: "Qián xiānsheng".
- 想: "我很想你。 I miss you."
- 很: "Chúng tôi rất muốn đi" ("We really want to go").

Remaining doubts are in m-24.

### Four-week simulation (diligent learner: clears all due reviews, then one lesson a day)

**Setup.**

- Browser locale vi-VN (the interface opened in Vietnamese by itself), Vietnamese-only meanings,
  time zone Asia/Ho_Chi_Minh, start Monday 2027-01-04.
- Grade mix about 12% again, 15% hard, 63% good, 10% easy.
- Day 6 missed. Two lessons on day 8 (the new limit dialog appeared and I chose "Vẫn học tiếp",
  "continue anyway").
- **Simulated answer time:** 4–10 s before reveal plus 2–6 s before grading. The median is about
  11 s per card. The app measured this pace, and its own Today estimates matched it (for example,
  50 due shown as "10 phút").

**How the minutes columns are computed.**

- "@20 s" = grades × 20 s, plus 7 min per lesson (the app's own LESSON_MINUTES).
- "@measured" = simulated answer time, plus 7 min per lesson.
- "Shown" is the figure on Today ("Tổng cộng hôm nay khoảng N phút", "about N minutes in all
  today"), which counts reviews only.

| Day | Date | Due at start | Today state at start | Shown | Grades | Sessions | New words | Min @20 s | Min @measured | Streak (start → end) |
|---|---|---|---|---|---|---|---|---|---|---|
| D1 | Mon 4 Jan | 0 | first run (VI switch) | – | 0 | 0 | 6 | 7 | 7 | 0 → 1 |
| D2 | Tue 5 Jan | 6 | normal | 1 | 7 | 1 | 6 | 9 | 8 | 1 → 2 |
| D3 | Wed 6 Jan | 9 | normal | 2 | 11 | 1 | 6 | 11 | 9 | 2 → 3 |
| D4 | Thu 7 Jan | 10 | normal | 2 | 12 | 1 | 6 | 11 | 9 | 3 → 4 |
| D5 | Fri 8 Jan | 12 | normal | 3 | 12 | 1 | 6 | 11 | 9 | 4 → 5 |
| D6 | Sat 9 Jan | missed | – | – | 0 | 0 | 0 | 0 | 0 | 5 → 0 |
| D7 | Sun 10 Jan | 16 | normal, "Chào mừng bạn quay lại" ("Welcome back") | 3 | 17 | 1 | 6 | 13 | 11 | 0 → 1 |
| D8 | Mon 11 Jan | 20 | normal; limit dialog before 2nd lesson | 4 | 22 | 1 | 12 | 21 | 18 | 1 → 2 |
| D9 | Tue 12 Jan | 22 | normal | 4 | 27 | 1 | 6 | 16 | 12 | 2 → 3 |
| D10 | Wed 13 Jan | 28 | normal | 6 | 28 | 1 | 7 | 16 | 12 | 3 → 4 |
| D11 | Thu 14 Jan | 23 | normal | 5 | 24 | 1 | 7 | 15 | 11 | 4 → 5 |
| D12 | Fri 15 Jan | 24 | normal | 5 | 29 | 1 | 7 | 17 | 12 | 5 → 6 |
| D13 | Sat 16 Jan | 29 | normal | 6 | 33 | 1 | 7 | 18 | 13 | 6 → 7 |
| D14 | Sun 17 Jan | 36 | backlog (30 + 5 + 1) | 7 | 41 | 3 | 8 | 21 | 14 | 7 → 8 |
| D15 | Mon 18 Jan | 41 | **busy** + backlog | 8 | 46 | 2 | 8 | 22 | 15 | 8 → 9 |
| D16 | Tue 19 Jan | 45 | busy + backlog | 9 | 47 | 3 | 8 | 23 | 15 | 9 → 10 |
| D17 | Wed 20 Jan | 43 | busy + backlog | 8 | 50 | 2 | 6 | 24 | 16 | 10 → 11 |
| D18 | Thu 21 Jan | 43 | busy + backlog | 8 | 50 | 2 | 6 | 24 | 16 | 11 → 12 |
| D19 | Fri 22 Jan | 43 | busy + backlog | 9 | 47 | 2 | 7 | 23 | 16 | 12 → 13 |
| D20 | Sat 23 Jan | 50 | busy + backlog | 10 | 59 | 2 | 7 | 27 | 18 | 13 → 14 |
| D21 | Sun 24 Jan | 55 | busy + backlog | 11 | 64 | 3 | 6 | 28 | 18 | 14 → 15 |
| D22 | Mon 25 Jan | 53 | busy + backlog | 11 | 60 | 2 | 6 | 27 | 18 | 15 → 16 |
| D23 | Tue 26 Jan | 54 | busy + backlog (last lesson) | 11 | 60 | 2 | 6 | 27 | 18 | 16 → 17 |
| D24 | Wed 27 Jan | 52 | backlog (no lesson left, so no busy label) | 10 | 58 | 2 | 0 | 19 | 11 | 17 → 18 |
| D25 | Thu 28 Jan | 52 | backlog | 10 | 63 | 3 | 0 | 21 | 11 | 18 → 19 |
| D26 | Fri 29 Jan | 64 | backlog | 13 | 71 | 3 | 0 | 24 | 13 | 19 → 20 |
| D27 | Sat 30 Jan | 55 | backlog | 11 | 63 | 2 | 0 | 21 | 12 | 20 → 21 |
| D28 | Sun 31 Jan | 53 | backlog | 11 | 58 | 2 | 0 | 19 | 11 | 21 → 22 |

**End state (day 28).**

- **Progress:** 100% (150/150), 26 well known. 0 well known through day 21.
- **Cards:** recognition 150, listening 127, production 83.
- **Errors:** no page errors or console errors other than Playwright's own "Service Worker
  registration blocked" warning.

**Guided learner** (a second run that taps Today's main button each time):

- Practically the same curve: 7–61 grades, busy days 17–24.
- It still did a lesson on every busy day (M-8) and finished all lessons on **day 24**.
- Day 28: 27 well known; cards 150/121/70.
- It did one foundation unit (the tones) on day 1. After that Today offered lessons as the main
  action.

**SC-002 by week** (one lesson a day at the default limit, clearing all due reviews):

| Week | @20 s per card | @measured pace (≈11 s) | Holds? |
|---|---|---|---|
| 1 (D1–7) | 7–13 min | 7–11 min | **Yes** |
| 2 (D8–14) | 15–21 min | 11–14 min (18 on the two-lesson day) | Only at the measured pace |
| 3 (D15–21) | 22–28 min | 15–18 min | **No** |
| 4 (D22–28) | 27 min with a lesson; 19–24 reviews only | 18 with a lesson; 11–13 reviews only | No while lessons remain; reviews alone fit after the course ends |

Compared with the first round, week 2 is much lighter (peak 41 grades, against 73). The load moved
into week 3, and the busy-day guard does not stop the lesson (M-8).

**Projected days to finish HSK 1:**

- **Diligent learner:** day 23.
- **Following Today's main button:** day 24.
- **Learner who actually skips the lesson when Today opens on a busy day:** about **day 49**.
  This is a third 28-day run, `sim3-str.log`. That learner matched the others until day 14
  (13 lessons, 82 words). Today then opened busy on **10 of the 14 days** from day 15 to day 28
  (40–50 due, 8–11 min of reviews), so only 4 lessons were done in those two weeks (L14–L17).
  - **Day 28:** 17/23 lessons, 112/150 words, 23 well known.
  - **Projection:** at about one lesson every 3.5 days, the remaining 6 lessons take about 3
    more weeks [inferred].
  - **Day length:** at the measured pace this learner's days stayed at about 8–15 min (reviews
    alone 8–11 min on busy days), so SC-002 held. At 20 s per card the busy days were still
    15–19 min of reviews alone.

**What this means.** Once M-8 is fixed, the busy-day guard will make SC-002 hold at a realistic
pace. But **SC-005 (all HSK 1 lessons in 30 days or fewer) then fails, at about 7 weeks.** With
three card directions per word, 150 words do not fit into 15 minutes a day *and* 30 days at the
current unlock rules. The owner has to choose one of these:
- a longer course;
- a higher daily budget;
- fewer directions for some words (for example, no production cards for grammar particles);
- a lighter unlock schedule.

### Is delaying listening and production sound for this learner?

**What the simulation shows [observed].**

- A typical word's listening card appeared about a week after its lesson, after a second
  successful recognition review.
- Its production card appeared about two weeks after the lesson.
- An "Easy" on the first review unlocks listening the next day, because the first Easy interval is
  ≥ 7 days.

**Production.** Delaying production (recalling characters from the meaning) by about two weeks is
sound. It is the hardest direction. Recognising a word before producing it is the usual order, and
the earlier build showed what happens otherwise: a wall of early failures and a growing load.

**Listening.** Delaying listening by about a week is the weaker choice for Mandarin.

- Hearing a word and knowing it, tones included, is the core early skill.
- A Vietnamese speaker has a tonal first language and can practise this early.
- The delay is partly made up elsewhere:
  - every lesson quiz has listening questions;
  - every review card plays the word's audio when the answer is shown;
  - the foundation drills train tones.

So I would not call it unsound. My recommendation is to unlock listening after the first
successful recognition review (interval ≥ 1 day) and keep production at ≥ 7 days. That would add
back some early load, and M-8 would then need to work.

### Regression checks

| Check | Result |
|---|---|
| **Backup made before this round, imported now** (`backup/real.json`: content -4, two weeks, 258 cards including listening and production cards created under the old unlock rule) | [observed] Restored with no warning; 258 cards and 566 logs. Re-exported: settings, cards, reviewLogs, lessonProgress, characterPractice, drillResults and dayActivity are **deep-equal** to the original; only meta (contentVersion, lastExportAt) differs. Today was sensible and Progress recomputed "well known" under the new rule (38 to 0, because cards are under 21 days old). Old-rule sibling cards are kept and scheduled normally. |
| **Round trip of history made under the new rules** | [observed] The 28-day diligent profile (360 cards, 1,059 logs, 23 lessons) was exported, imported into a fresh profile and re-exported. Every table is deep-equal (cards differ only in JSON key order), and Today and Progress read the same text before and after (t53). |
| **Bad files** (empty, not JSON, truncated, array, wrong format, future version, bad fields, missing data, nulls, duplicate cards, PNG, version 0) | [observed] All rejected with a clear dialog; card count unchanged (258 → 258). BOM file accepted. Unknown lesson, card or character ids: "Restored. 1 item from an older version was skipped." |
| **Offline and same-origin audit** | [observed] All routes offline, audio fetched and decoded, a full lesson completed offline, character SVG drawn. 1,060 requests, **0 foreign-origin**. |
| **Keyboard** | [observed] Today, to the lesson, to the limit dialog: focus starts on the safe default "Hôm nay dừng ở đây" ("Stop for today"); Escape closes it and returns focus to "Bắt đầu bài học" ("Start lesson"); "Vẫn học tiếp" ("Continue anyway") by Tab and Enter starts the lesson with focus on the h1. First-run switch: see M-3. Review: Space reveals, 1–4 grade, the listening skip button is reachable by Tab, Escape exits. |
| **Double taps** | [observed] Unchanged and correct: one grade per double tap, one export download, lesson start and Next advance as before. |
| **200% text at 360 px** | [observed] No horizontal overflow on review (homophone reveal, English fallback example), Today busy state or the new dialog. Grade buttons 2×2. The review answer still needs scrolling (expected). |
| **Today in combination**, both languages | [observed] I checked 20, 33, 40 and 120 due, each with 0/10 and 10/10 new words, plus a fast-pace profile (6 s per card: 40 due is about 4 min and not busy; 80 due is about 9 min and busy). **Every state had exactly one filled main button** ("Bắt đầu ôn tập" / "Ôn 30 từ bây giờ" / "Review 30 now"). Busy days show the lesson as optional with "Vẫn học bài này" / "Start it anyway". At the default pace, busy (more than 8 min, about 36 cards) almost always comes with the backlog state (more than 30). Issues: m-18 and m-19. |
| **Console noise** | [observed] None in 28 + 28 simulated days, apart from the Playwright warning above. |

### FR/SC rows that changed

| Req | Result | Basis |
|---|---|---|
| FR-001 | Pass, with M-8 | One clear main action in every state; but on busy days that action becomes the lesson once reviews are done. |
| FR-003 | Pass | Warning dialog before passing the limit; "Done for today" when reached. Limit not shown on the lesson card when reviews are due (m-19). |
| FR-006 | Partial | English fallback with a tag; only 26/256 Vietnamese example translations. |
| FR-010 | Partial | Feedback is immediate, but 喜欢/爱 marks a defensible answer wrong (M-7). |
| FR-014 | Partial | Homophones and exact collisions fixed; subset overlaps remain (M-7). |
| FR-021 | Pass | m-8 fixed. |
| FR-022 | Pass | "Well known" now truthful; first-weeks zero unexplained (m-20). |
| FR-030 | Pass (Chromium) | 200% text fixed. Screen reader still not verified. |
| SC-001 | Pass | A Vietnamese browser opens in Vietnamese, with a first-run switch. |
| SC-002 | **Fail** | Week 3: 15–18 min at the measured pace and 22–28 min at 20 s per card. Holds in week 1, and in week 2 only at the measured pace. |
| SC-005 | Pass, conditional | A learner who does the lesson Today offers every day finishes on day 23 or 24 (one missed day). A learner who skips lessons on busy days, as Today advises, is projected to finish around day 49: 17/23 lessons on day 28. Fixing M-8 turns this into a fail unless the load model changes. |

### Could not verify this round

- Whether real learners' pace is near the 11 s per card I simulated. All SC-002 numbers depend on
  it.
- The lesson-context line on recall prompts: no exact collisions remain in the content to
  trigger it.
- Everything listed before: real devices, real sound, screen readers, and the update prompt.

---

## Final verification, 2026-12-23 (content version 2026.12.22-13)

This pass covered what changed since the re-verification. I used a fresh production build
(`vite build --bypass-lock`, `E2E_OUT_DIR=dist-qa`), served by `vite preview` on port 4207, in
Playwright Chromium. I confirmed the content version 2026.12.22-13 in the build. Scripts and
screenshots are in the scratch directory, as before.

I also ran a short engine-level model in places: the app's own `core/session.ts` and
`core/scheduler.ts`, run with `tsx` from a scratch script against 200 simulated sessions. Those
rows say **[engine]**. Everything else is **[observed]** in the browser or **[inferred]** from
code or content.

### Status of M-7, M-8, m-18 to m-24 and the six partly fixed originals

| Id | Status | Evidence |
|---|---|---|
| **M-7** | **Fixed** | See "M-7 in detail" below. |
| **M-8** | **Fixed** | [observed] When a busy day's reviews are finished, Today shows a done state: "Đã ôn xong — hôm nay vậy là đủ" ("Reviews done — that's enough for today") with no main button. The lesson is only an outlined "Vẫn học bài này" ("Learn this lesson anyway"). This held on every busy day of both guided runs: `shots/sim4-guided-15-d16-step1.png`, `58-busy-done.png`. Switching to 20 minutes on the same day turns the lesson back into the main button (`58-after-switch-to-20.png`). |
| m-18 | Fixed | [observed] "Khoảng 5 phút ôn tập." ("About 5 minutes of review.") The figure is now labelled as review time. |
| m-19 | Fixed | [observed] With 10/10 new words already learned, the lesson card says "Bạn đã đạt giới hạn từ mới hôm nay (10/10)…" ("You've reached today's new-word limit (10/10)…"), with "Vẫn học tiếp" ("Continue anyway") as its only button. Checked in Vietnamese and English, with 20 and 40 due (t45). |
| m-20 | Fixed | [observed] Progress: "Đã học 36/150 từ, trong đó 0 từ đã thuộc · Một từ được tính là đã thuộc sau khoảng ba tuần ôn tốt." ("36 of 150 words learned, 0 of them well known · A word counts as well known after about three weeks of good reviews.") |
| m-21 | Fixed | [observed] Before the first lesson the link reads "Nên học trước: …" ("Recommended first: …"). After it, the link reads "Ôn lại âm: …" ("Revisit the sounds: …"), and the main action is the next lesson (t59, sim day 2 onward). |
| m-22 | **Partly fixed** | [observed] The rule that kept two directions of a word apart no longer leaves a 1-card session. A new cause remains: sessions are cut at 30. With 31 due, the learner gets 30 and then "Ôn thêm 1 từ" ("Review 1 more"). This happened on 15-min day 30 (31 due) and 20-min day 22 (61 due → 30 + 30 + 1). That is 2 of 82 learner-days. See m-27. |
| m-23 | Fixed | [observed] I opened all 150 word pages with Vietnamese meanings. The "Dịch máy" (machine-translated) marker appears on exactly the 130 words whose Vietnamese provenance is `mt`, and on none of the 20 team-written ones (t60: 0 mismatches). The Credits page example still shows a marked word: "Ví dụ · 爱 · yêu≈" ("Example"). |
| m-24 | Fixed | [inferred, words.json] 我怎么回家？ now uses a full-width question mark, and no example has ASCII punctuation. The unnatural 零 sentence and 你不是我 are gone. 他 now uses "anh ấy". 年's two examples now differ. 学生 now glosses "học sinh; sinh viên", which matches the "sinh viên" example. Remaining nits: 认识's two examples mirror each other (她认识你吗？ / 你认识她吗？), and 我们怎么来这的？ is colloquial. |
| B-1 | **Fixed** | [observed] I walked recall prompts for 24 collision-prone words, plus the 他/她 and 坐/做 listening cards, in English-only, Vietnamese-only and both modes (t55, 28 prompts per mode). Every recall prompt is distinct. The listening cards still say that two course words share the sound. [inferred] Computed from words.json with the app's own normalisation: no sense is shared, and no word's senses are a subset of another's, in any of the three modes. |
| M-1 | **Fixed against the amended SC-002** | [observed] On the 15-minute setting, a learner who follows Today never went above 14.7 min a day at the simulated pace in 6 weeks (table below). At 20 s per card the same grades would take 14–22 min; see the SC section. |
| M-2 | Partly fixed (unchanged) | [inferred] 23 of 254 examples have a Vietnamese translation (26 of 256 before). The English fallback with its tag is unchanged. |
| M-4 | Partly fixed | The 30-card chunk residual is described under m-22 and m-27. |
| M-5 | Partly fixed (unchanged) | [observed] The first review of a new card still offers "Dễ 1,8 tháng" ("Easy 1.8 months") (t64, weak-learner logs). The empty "well known" count is now explained (m-20). |
| m-17 | Not re-checked | `npm audit` needs the network registry, so I did not run it. |

### M-7 in detail

**Quiz scan.**

- [observed] All 23 lessons, 310 questions (t40b, seed 4). I flagged any option whose sense is
  contained in the target's, or the reverse, at word level and in either language. 19 candidate
  pairs came up, and I judged none defensible. Examples:
  - 书 "sách" (book) next to 本 "lượng từ cho sách" (measure word for books);
  - 日 "ngày" (day) next to 星期 "ngày trong tuần" (day of the week);
  - 去 "to go" next to 回 "to go back";
  - 做 "to make" next to 打电话 "to make a telephone call".
  In each, the correct option is the only one that matches.
- [observed] Lessons 15 and 23 were each run five times (t48b, 140 questions), with the strict
  subset rule in English, Vietnamese and both. **No defensible option** was found.

**爱 and 喜欢 now appear in the same question.** I saw this 5 times in 140 questions, as
meaning:喜欢/爱, character:爱/喜欢 and meaning:爱/喜欢. I judge this acceptable and useful:

- "to love / yêu" against "to like; to be fond of / thích; ưa thích" is a contrast every
  beginner is taught.
- Neither gloss contains the other.

The closest remaining pair is 怎么 "how?; why? / bằng cách nào?; tại sao?" against 怎么样
"how about?; how was it?; how are things? / ra sao?; thế nào? (hỏi ý kiến)" ("how is it?; what
is it like? (asking an opinion)"). It is distinguishable and also a contrast worth teaching.

**Review prompts.** [observed] As described under B-1. The new "subset" flag on recall prompts
cannot fire with the current content, because no subset case remains. I could not exercise it
in the browser.

**Are the trimmed glosses still true?**

| Word | Now | Judgement |
|---|---|---|
| 爱 | to love / yêu | Adequate for HSK 1: love for people and things. The lost "to be fond of" use (我爱吃… "I love eating…") is still covered by "love". |
| 岁 | years old / tuổi | Better than before. |
| 太 | too (much); extremely / quá (nhiều); cực kỳ | True for 太…了 ("太好了" = "great!"). But one of its examples is 不太好 "That wasn't very good", where 太 means "very", a sense the gloss no longer lists (m-26). "quá (nhiều)" reads a little oddly; plain "quá" would do. |
| 几 / 多少 | how many? (small numbers); several; a few / mấy; vài — how much?; how many? / bao nhiêu? | Good, and the contrast is explicit. |
| 三 | three; 3 / số ba; 3 | Fine. "số" keeps it apart from 爸爸 "ba". |
| 看 | to look at; to watch / nhìn; xem | True but narrow. Both its examples use the senses that were cut: 明天来看我 "Come and see me tomorrow" (visit) and 我没看医生 "I haven't seen a doctor". 看书 ("to read") is not covered either. See m-26. |
| 会 / 能 | to know how to; can (learned skill); to be likely to / biết (làm gì); sẽ — to be able to; can (ability, permission) / có thể; có khả năng | Good: this is the distinction a teacher would draw. |
| 怎么 / 怎么样 | see above | Correct. |
| 认识 | to know; to recognize / quen biết; nhận ra | Correct. |
| 没 | have not; not / chưa; không có | Correct. |

M-7 is fixed. The cost is that two glosses (看, and 太 in one example) now under-describe the
examples beside them. That is minor.

### Pacing: my guided learners, 6 weeks

**Setup.** Same as before:

- Browser locale vi-VN, Vietnamese meanings, start Monday 2027-01-04, day 6 missed.
- On every visit the learner taps Today's main action. It does a foundation unit when offered,
  and stops when Today has no main action left.
- Study time was chosen in Settings on day 1.
- "Typical" grades: 12% Again, 15% Hard, 63% Good, 10% Easy. Answer time 6–16 s, about 11 s
  median.
- "Slow" doubles the answer time (about 22 s).
- "Weak" grades: 40% Again, 20% Hard, 35% Good, 5% Easy, at typical speed.
- Day totals add 7 min per lesson (the app's own LESSON_MINUTES). I did not time lessons.

| Run | Lessons done by day 42 | HSK 1 finished | Max day @ simulated pace | Day range @20 s per card | Lesson days, weeks 3–6 |
|---|---|---|---|---|---|
| 15 min, typical | 22 / 23 | **projected day 44–46** (lessons every 2–3 days in weeks 3–6) | **14.7 min** | 7–22 min | 10 of 28 |
| 20 min, typical | 23 / 23 | **day 25** | **19.3 min** | 7–29 min | 10 of 11 until the course ended |
| 20 min, slow (≈22 s) | 19 / 23 | **projected day 53–56 (7.5–8 weeks)** (a lesson every 3–4 days from week 3) | **21.5 min** (reviews alone, day 35) | – | 8 of 28 |
| 15 min, weak (40% Again), 14 days | 8 by day 14 (12 for typical) | not run to the end | 13.6 min | 7–21 min | – |

**15 minutes, typical (by week).**

| Week | Lessons | Days ending in the done state | Grades/day | Review min | Day total | Day total @20 s |
|---|---|---|---|---|---|---|
| 1 | 6 | 0 | 0–25 | 0–4 | 7–11 | 7–15 |
| 2 | 6 | 1 | 22–53 | 4–10 | 10–12 | 14–18 |
| 3 | 3 | 4 | 30–50 | 5–9 | 8–15 | 15–21 |
| 4 | 3 | 4 | 24–60 | 4–11 | 8–15 | 15–21 |
| 5 | 3 | 4 | 35–60 | 6–11 | 8–15 | 14–21 |
| 6 | 1 | 6 | 33–65 | 6–12 | 8–13 | 14–22 |

**20 minutes, typical.**

| Week | Lessons | Days ending in the done state | Grades/day | Review min | Day total | Day total @20 s |
|---|---|---|---|---|---|---|
| 1 | 6 | 0 | 0–25 | 0–4 | 7–11 | 7–15 |
| 2 | 7 | 0 | 22–53 | 4–10 | 11–17 | 14–25 |
| 3 | 7 | 0 | 39–67 | 7–12 | 14–19 | 20–29 |
| 4 | 3 (course done on day 25) | 1 busy, then all-done | 54–78 | 10–14 | 12–18 | 22–27 |
| 5–6 | – | all-done | 34–70 | 6–14 | 6–14 | 11–23 |

**20 minutes, slow (about 22 s per card).**

| Week | Lessons | Days ending in the done state | Grades/day | Review min | Day total |
|---|---|---|---|---|---|
| 1 | 6 | 0 | 0–23 | 0–8 | 7–15 |
| 2 | 5 | 2 | 21–34 | 7–12 | 12–18 |
| 3 | 2 | 5 | 29–48 | 11–17 | 13–19 |
| 4 | 2 | 5 | 25–44 | 9–16 | 13–18 |
| 5 | 3 | 4 | 24–60 | 9–22 | 12–22 |
| 6 | 1 | 5 | 29–48 | 10–18 | 14–18 |

**Comparison with the engineer's claims and the Settings copy.**

- **15 min.** The engineer reports day 44. My learner had 22 of 23 lessons on day 42, with a
  lesson every 2–3 days, so it finishes around day 44–46. The claim agrees.
  - "Minutes at measured pace never above 15" agrees: my maximum was 14.7.
  - The copy "ôn tập trước, học bài mới khi còn thời gian. Học xong HSK 1 mất khoảng 6–7 tuần;
    lâu hơn nếu bạn trả lời chậm" ("reviews first, a new lesson when there's time. HSK 1 takes
    about 6–7 weeks; longer if you answer slowly") is **honest**. One caveat: from week 3 a
    lesson comes only every 2–3 days, and in week 6 only once. "Khi còn thời gian" ("when
    there's time") is accurate, but a learner may not expect that, so the copy could say "about
    every other day from week 3".
- **20 min.** The engineer reports day 25; I measured **day 25**. The day maximum was 19.3 min.
  "Học bài mới hầu hết các ngày" ("a new lesson on most days") is honest: there was a lesson on
  24 of the 25 study days until the course ended.
  - "Khoảng 7 tuần nếu bạn trả lời chậm" ("about 7 weeks if you answer slowly") is **slightly
    optimistic.** My slow learner (about 22 s per card, twice my typical pace) had 19 of 23
    lessons on day 42, with a lesson every 3–4 days. That projects to day 53–56, or 7.5–8 weeks
    (m-31). On one day, day 35, the reviews alone took 21.5 min, over the 20.
- **30 min.** [inferred] Not simulated. At 30 minutes a day is busy only above 23 min of
  reviews. My 20-minute learner never went above 14 min of reviews, so "a new lesson every day,
  about 4 weeks" follows from the 20-minute run.
- **Weak learner (40% Again).** The app protects the time budget: 5 of 13 study days ended in
  the done state, and no day went above 13.6 min. The price is pace: 8 lessons in two weeks
  against 12. The copy speaks only of slow answers, not of many lapses. That is acceptable,
  because the learner sees the pace on Today every day.

**Is the busy logic right?** [observed] Yes, as specified. Busy is decided on the whole day: what
was graded today plus what is still due, at the learner's measured pace and Again rate. Several
days started "not busy" and still ended in the done state after the reviews. Examples: 15-min
days 16, 18, 23 and 37; for the weak learner, days 4, 7, 9 and 10. The done-state text quotes the
real figure: "Hôm nay bạn đã ôn khoảng 9 phút" ("You reviewed about 9 minutes today"), against 8.9
min simulated.

**Setting persistence.** [observed]

- An older backup (content -4, no study-time field) imports as **15 minutes** (t58, t62). Its
  re-export is deep-equal in every table except the new settings field (`dailyStudyMinutes: 15`)
  and meta.
- The 42-day 20-minute profile (423 cards, 1,797 logs) was exported, imported into a fresh
  browser and re-exported. Every table is deep-equal, `dailyStudyMinutes: 20` survives, and
  Today and Progress read the same before and after (t65).

### Sessions: the in-session return

**What changed.** A card graded Again, or given any grade whose next due time is under an hour
away, comes back in the same session. It comes back when its step has elapsed, or as soon as no
fresh cards are left, whichever is first.

**Typical learner** (12% Again), 30-card session. Engine model, 200 runs [engine]:

- Median 34 showings (maximum 43) instead of 30.
- About 0.8 min longer.
- A failed card returns a median 16 cards and 3 min later.
- Back-to-back repeats: median 0, maximum 4 per session.
- Fine.

**What a failed card does**, in the browser [observed] (t64, six cards from Lesson 1, each failed
once):

- The first return comes about 1 minute and 5 cards later. That distance is sensible.
- The card then needs a second success. Good after Again is labelled "Nhớ 27 phút" ("Good: 27
  min"), but the card came back **12–72 s later**, because no fresh cards were left. Once it came
  straight back, with no card between.
- Each Again therefore costs two extra showings.

**Weak learner** (40% Again):

- [observed] On day 4, 12 due cards took **54 grades** (9.8 min). From grade 29 to grade 54 only
  one or two cards were left. The counter stood at "12/12", alternating between "1 từ cần ôn
  lại" ("1 word to repeat") and none, so the same card came back-to-back several times.
- [engine] 30-card sessions took a median 55 showings and 11 min (maximum 74 showings and 15 min).
  One card was shown up to 18 times. There was a median of 3 back-to-back repeats per session
  (maximum 12).
- [engine] Giving the learner a short-term memory bonus (15% Again right after seeing the
  answer) softens this: median 52 showings, maximum 9 per card, at most 6 back-to-back.
- At 60% Again, sessions reached 100–150 showings (16–30 min).

**My judgement.**

- **Not a loop.** It always ends: a Good on a relearning card, or two Goods on a learning card,
  takes it out. The learner can leave at any time without loss (FR-017, unchanged).
- **The counter is honest.** It shows distinct cards done, "N/N", plus "N từ cần ôn lại" ("N
  words to repeat"). The end screen says "Đã ôn 6 từ, nhớ được 1 từ" ("Reviewed 6 words,
  remembered 1"). The one gap: the "to repeat" note disappears while the last repeating card is
  on screen.
- **The button labels are true about the schedule but not about the session.** The label equals
  the stored due time in every engine case (0 mismatches). But in the tail of a session "Quên 1
  phút" ("Again: 1 min") and "Nhớ 27 phút" ("Good: 27 min") cards come back within seconds. The
  same card shown again with nothing between tests the answer the learner saw 10 s ago. That has
  little memory value and feels like a loop to a struggling learner.
- The behaviour matches Anki's "learn ahead", so it is a defensible convention, and it removed
  the "Review 1 more" sessions it was meant to remove. I rate it **minor (m-25)**, not major. It
  breaks no flow, loses nothing, and the time budget logic absorbs the extra showings, as the weak
  run showed.
- **Fix:** keep at least 2–3 other cards, or about a minute, between showings of the same card
  when possible. Once only repeats remain, either wait (show "1 từ sẽ quay lại sau 40 giây",
  "1 word comes back in 40 seconds") or end the session and leave the remaining learning steps
  for later today. Consider capping returns at about 3 per card per session.

### The Settings write race (known, not fixed)

[observed] t57 and t61, study-time control, 5 tries per cell:

| What happens right after the tap | Lost |
|---|---|
| Reload at 0 ms | 5/5 |
| Reload after 10, 30, 60, 100 or 250 ms | 0/5 each |
| Tab closed at 0, 10 or 30 ms | 5/5 each |
| Tab closed at 60, 100 or 250 ms | 0/5 each |
| Page frozen (as when the installed app is backgrounded), then killed 1.5 s later, at 0, 20, 50 or 100 ms | 0/4 each |
| Interface language changed, then immediate reload | 5/5 |

**Time from tap to IndexedDB holding the value:** 29–76 ms, measured including Playwright's own
overhead.

**Rating: minor, no action needed before release (m-29).**

- A person cannot reload or close a tab within 30–60 ms of a tap. Swiping the app away on a
  phone takes several hundred milliseconds.
- Backgrounding does not lose the write: it is already queued.
- The only realistic exposure is a scripted reload, or the app's own "Tải lại" ("Reload") update
  prompt fired by code in the same tick.
- If it is ever fixed, awaiting the settings write before any programmatic reload is enough.

### New findings (numbered on from m-24; no new blocker or major)

| Id | Finding | Evidence | Suggestion |
|---|---|---|---|
| m-25 | In-session returns ignore the step shown on the button. At the end of a session a failed or learning card comes back within seconds, sometimes back to back. For a weak learner the tail becomes 1–2 cards repeated many times. | [observed] t64 (log in `t64.log`), `sim4-guided-15-weak/cards.jsonl` day 4; [engine] `ts/weak.mts` | See the session section above. |
| m-26 | The trimmed glosses no longer cover the senses used in their own examples. 看 is "to look at; to watch", but its examples are "Come and see me tomorrow" and "I haven't seen a doctor". 太 is "too (much); extremely", but one example is 不太好 "That wasn't very good". | [inferred] words.json | Choose examples that match the kept senses: 看电视 ("watch TV"), 看书 (and add "to read" if it does not clash), 太好了 ("great!"). |
| m-27 | Sessions are cut strictly at 30. With 31 or 61 due, the learner is offered "Ôn thêm 1 từ" ("Review 1 more"). This is the residual of m-22 and M-4. | [observed] 15-min day 30, 20-min day 22 (`sim4-guided-*/cards.jsonl` session ends) | When 5 or fewer would remain, let the session run over 30. |
| m-28 | On first run, Today says to start with the tones, "Sau đó học 你 và 5 từ khác trong Bài 1" ("Then learn 你 and 5 other words in Lesson 1"). But the tones unit ends with "Xong — tiếp theo: Phụ âm đầu: b p m f d t n l" ("Done — next: Initials: b p m f d t n l"), which leads into the next foundation unit, not Lesson 1. A learner who keeps tapping "Xong" ("Done") works through every foundation unit before any vocabulary. This is probably not new this round; I noticed it now. | [observed] t59 and t63, `shots/63-after-xong.png` | On first run, end the tones unit with "Bắt đầu Bài 1" ("Start Lesson 1") as the main button and the next unit as a link. |
| m-29 | Settings write race, as above. | [observed] t57, t61 | Await the write before any programmatic reload. |
| m-30 | The done-after-busy text says "Hôm nay bạn đã ôn khoảng 9 phút: đủ cho 15 phút học mỗi ngày của bạn" ("You reviewed about 9 minutes today: enough for your 15 minutes a day"). The learner may wonder why 9 of 15 minutes is "enough". The reason, that a lesson takes about 7 minutes, is not given. | [observed] `shots/sim4-guided-15-d16-step1.png` | "…khoảng 9 phút; một bài mới mất thêm khoảng 7 phút" ("…about 9 minutes; a new lesson takes about 7 more"). |
| m-31 | The 20-minute description says "khoảng 7 tuần nếu bạn trả lời chậm" ("about 7 weeks if you answer slowly"). My slow learner (about 22 s per card) is projected to finish on day 53–56 (19/23 on day 42). A slow learner's lessons will also take longer than the 7 minutes the app assumes. | [observed] `sim4-s20.log` | Say "khoảng 8 tuần" ("about 8 weeks") or "7–8 tuần" ("7–8 weeks"). |

### SC-002 and SC-005 as amended

- **SC-002 (amended): met at the stated pace.**
  - At about 11 s per card, the 15-minute learner never went above 14.7 min, and the 20-minute
    learner never went above 19.3 min.
  - On days when the reviews alone fill the time, the lesson is offered only as an optional
    extra.
  - For a slow learner (about 22 s) on the 20-minute setting, the app adapted (21.5 min
    maximum) because it measures the pace.
  - It cannot keep a slow learner on the 15-minute setting under 15 on days when the reviews
    alone take longer. The slow run had review-only days of up to 21.5 min. The amended
    wording allows for that.
- **SC-005 (amended): met.** 15 minutes: about day 44–46, against "about 7 weeks". 20 minutes:
  day 25, against "about 4 weeks". 30 minutes: inferred from the 20-minute run.
- **Fair statement or moved goalpost?** It is a moved goalpost in the literal sense: the default
  went from 30 days to about 7 weeks. But it is an honest move, for three reasons:
  - The old pair could not both be met. I showed that in the re-verification.
  - The amendment says why.
  - The learner is told the trade-off and can choose 20 minutes and finish in about 4 weeks.
- **Two reservations:**
  - "About 11 s per card" is the pace of my simulation, which both the engineer and I used. It is
    not a measured beginner pace. The app's own pace measurement is what protects real learners,
    and the slow run shows it works.
  - LESSON_MINUTES is a fixed 7. A slow learner's lesson will take longer, and the app does not
    measure it.

### Regression checks (brief)

| Check | Result |
|---|---|
| Round trip of history made under the current rules | [observed] 42 days, 423 cards, 1,797 logs, study time 20: deep-equal in every table, with identical Today and Progress (t65). |
| Older backup and bad files | [observed] The pre-fix `real.json` imports, with the setting defaulting to 15. Cards, logs, lessons and day activity are deep-equal on re-export. All 17 bad files are rejected as before, and the BOM file is accepted (t62). |
| Offline and same-origin audit | [observed] 1,066 requests, **0 foreign-origin**. A lesson was completed offline and character SVGs were drawn (t05). |
| Keyboard | [observed] The Settings study-time control is reachable by Tab, and Enter selects. The choice persists across reload, and the chosen description is marked `aria-current`. Done-after-busy state: the first Tab stop is "Vẫn học bài này", followed by the navigation. A full review was done by keyboard only (Space, then 1 or 3; 47 grades). |
| 200% text, Vietnamese, 360 px | [observed] No horizontal overflow on the done state or on the Settings study-time control (document width 360). The three-option control wraps "15 / phút" inside each segment, and the descriptions wrap cleanly (`58-busy-done-200.png`, `58-settings-study-200.png`). |
| First run, Vietnamese browser, to the first completed lesson (SC-001) | [observed] Vietnamese from the start. Today → tones unit (5 rows played) → back to Today → "Bắt đầu Bài 1" ("Start Lesson 1") → 6 words → 14 quiz questions → "Hoàn thành Bài 1" ("Lesson 1 complete"). Simulated steps took under 2 min. Estimated human time is about 6–8 min: tones unit 2 min, 6 words at about 25 s, 14 questions at about 8 s. **SC-001: pass**, with m-28 as a trap for a learner who keeps tapping "Xong" ("Done"). |
| Console | [observed] No page errors in 42 + 42 + 42 + 14 simulated days, apart from Playwright's "Service Worker registration blocked" warning. |

### FR/SC rows that changed

| Req | Result | Basis |
|---|---|---|
| FR-001 | Pass | M-8 fixed: after a busy day's reviews there is no main action, and the lesson is secondary. |
| FR-003 | Pass | The limit notice now shows on the lesson card (m-19). |
| FR-010 | Pass | No defensible answer marked wrong in 450 scanned questions. |
| FR-014 | Pass | No shared or subset senses in any mode; homophones flagged. |
| FR-016 | Pass, with m-25 | Again cards return until recalled. In the session tail they return too soon. |
| FR-022 | Pass | "Well known" is explained on Progress (m-20). |
| SC-002 (amended) | Pass | 15 min: ≤ 14.7 min at the stated pace; 20 min: ≤ 19.3 min. |
| SC-005 (amended) | Pass | 15 min: about day 44–46. 20 min: day 25. |
| SC-001 | Pass | As above. |
| SC-008 | Pass | The new setting round-trips. Older backups default to 15. |

### Could not verify (final pass)

- **Real devices:** real phones, an installed PWA being backgrounded or killed by the OS (I
  simulated it with a CDP page freeze), real audio output, screen readers, and the update prompt.
  These are unchanged from earlier rounds.
- **Real learners' pace and lesson time.** All minutes depend on my simulated 11 s and 22 s per
  card and on the app's fixed 7-minute lesson.
- **The 30-minute setting** was not simulated. Its claims are inferred from the 20-minute run.
- **The 15-minute finish day.** The run stopped at day 42 with 22 of 23 lessons done, so "day
  44–46" is a projection.
- **The new subset flag on recall prompts.** No word in the content triggers it now.
- **`npm audit`** (m-17), which needs the network.
- **The weak learner** ran for 14 days only. Its long-run finish date is not measured.
