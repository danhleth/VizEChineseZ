// US4 — word list and progress (quickstart.md "US4 — Words and progress", T047).
//
// Learner history is made by driving the real UI, as in us1-daily-loop.spec.ts: complete
// Lesson 1 (answering the randomised quiz from the course content) and review on later days
// (Playwright's clock moves whole days). The progress figures are then checked against what the
// test itself did:
//   - words learned / HSK 1 % / sheet: the lessons completed;
//   - streaks: the days on which the test studied;
//   - review accuracy (data-model.md): reviews graded ≥ Hard among cards that were in Review
//     state. The test models each card's state from its own grades (ts-fsrs 6 defaults: Good
//     on a new card → Review; Again → (re)learning; Good after a lapse → Review; Good after
//     Again on a new card → one more learning step) and cross-checks the count against the
//     review log the app stored.
//
// Settings the US5 screen will own (pinyin, meanings, interface language) are written straight
// into the app's IndexedDB record, then the page is reloaded.

import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';

interface ContentWord {
  id: string;
  hanzi: string;
  pinyin: string;
  audio: string | null;
  lessonId: string;
  gloss: { en: { text: string[] }; vi: { text: string[]; provenance: string } };
  examples: { zh: string; pinyin: string; en: string | null; vi: string | null }[];
}
interface ContentLesson {
  id: string;
  stage: string;
  order: number;
  wordIds: string[];
  title: { en: string; vi: string };
}

const words: ContentWord[] = JSON.parse(readFileSync(new URL('../../src/content/words.json', import.meta.url), 'utf8')).words;
const lessons: ContentLesson[] = JSON.parse(readFileSync(new URL('../../src/content/lessons.json', import.meta.url), 'utf8')).lessons;
const wordById = new Map(words.map((w) => [w.id, w]));
const hskLessons = lessons.filter((l) => l.stage === 'hsk1').sort((a, b) => a.order - b.order);
const lessonWords = (id: string) => lessons.find((l) => l.id === id)!.wordIds.map((w) => wordById.get(w)!);
const lessonNumber = (id: string) => hskLessons.findIndex((l) => l.id === id) + 1;
const courseWords = hskLessons.flatMap((l) => l.wordIds.map((id) => wordById.get(id)!));
const byHanzi = (hanzi: string) => words.find((w) => w.hanzi === hanzi)!;

const LESSON_1 = 'l-01';
const L1_WORDS = lessonWords(LESSON_1);
const TOTAL = words.length;
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}+/gu, '').replace(/đ/g, 'd').toLowerCase();

/** 09:00 on Tuesday 22 December 2026 in Ho Chi Minh City. */
const START = new Date('2026-12-22T09:00:00+07:00');

test.use({ timezoneId: 'Asia/Ho_Chi_Minh', locale: 'en-GB' });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(`
    window.__plays = [];
    const original = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function play() {
      window.__plays.push(this.currentSrc || this.src);
      return original.call(this);
    };
  `);
  await page.clock.install({ time: START });
});

// ── Helpers: lesson (as in us1-daily-loop.spec.ts) ──────────────────────────────────────────

async function plays(page: Page): Promise<string[]> {
  const raw: string[] = await page.evaluate('window.__plays.slice()');
  return raw.map((src) => decodeURIComponent(new URL(src, 'http://x').pathname));
}

async function questionTarget(page: Page, type: string, pool: readonly ContentWord[]): Promise<ContentWord> {
  const prompt = page.getByTestId('quiz-prompt');
  if (type === 'meaning' || type === 'pinyin') {
    const chars = await prompt.getByRole('img').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
    return pool.find((w) => w.hanzi === chars.join(''))!;
  }
  if (type === 'character') {
    const en = (await prompt.locator('[lang="en"]').first().innerText()).replace(/^en\s*/, '').trim();
    return pool.find((w) => w.gloss.en.text.join('; ') === en)!;
  }
  const before = (await plays(page)).length;
  await prompt.getByTestId('audio-play').click();
  await expect.poll(async () => (await plays(page)).length).toBeGreaterThan(before);
  const last = (await plays(page)).at(-1)!;
  return pool.find((w) => w.audio === last)!;
}

async function correctIndex(page: Page, type: string, word: ContentWord): Promise<number> {
  const options = await page.getByTestId('quiz-option').evaluateAll((els) =>
    els.map((el) => ({
      en: el.querySelector('[lang="en"]')?.textContent?.trim() ?? '',
      zh: el.querySelector('[lang="zh-Hans"]')?.textContent?.trim() ?? '',
      py: el.querySelector('[lang="zh-Latn-pinyin"]')?.textContent?.trim() ?? '',
    })),
  );
  return options.findIndex((o) =>
    type === 'meaning'
      ? o.en.startsWith(word.gloss.en.text.join('; '))
      : type === 'pinyin'
        ? o.py === word.pinyin.normalize('NFC')
        : o.zh === word.hanzi,
  );
}

/** Opens the lesson, steps through its cards and answers every quiz question right. */
async function completeLesson(page: Page, lessonId: string) {
  const pool = lessonWords(lessonId);
  await page.goto(`/learn/lesson/${lessonId}`);
  await page.getByRole('button', { name: 'Start lesson' }).click();
  for (let i = 0; i < pool.length; i++) {
    await expect(page.getByText(`Word ${i + 1} of ${pool.length}`)).toBeVisible();
    await page.getByTestId('lesson-next').click();
  }
  const summary = page.getByRole('heading', { level: 1, name: /complete/ });
  for (let n = 0; n < 60; n++) {
    const question = page.getByTestId('quiz-question');
    await expect(question.or(summary)).toBeVisible();
    if (await summary.isVisible()) break;
    const type = (await question.getAttribute('data-question-type'))!;
    const id = await question.getAttribute('data-question-id');
    const word = await questionTarget(page, type, pool);
    await page.getByTestId('quiz-option').nth(await correctIndex(page, type, word)).click();
    await expect(page.locator(`[data-testid="quiz-question"][data-question-id="${id}"]`)).toHaveCount(0);
  }
  await expect(summary).toBeVisible();
}

// ── Helpers: reviews, with the card-state model described at the top ───────────────────────

type ModelState = 'new' | 'learning' | 'learning-last' | 'review' | 'relearning';

/** ts-fsrs 6 defaults, as observed: the transitions this test's grades (Again, Good) can make. */
function nextState(state: ModelState, grade: 1 | 3): ModelState {
  if (grade === 1) return state === 'review' || state === 'relearning' ? 'relearning' : 'learning';
  if (state === 'learning') return 'learning-last';
  return 'review'; // new, last learning step, review and relearning all go to Review on Good
}

class History {
  /** Modelled scheduler state of each card (`direction|hanzi`). */
  readonly state = new Map<string, ModelState>();
  readonly activeDays = new Set<number>();
  counted = 0;
  passed = 0;
  reviews = 0;

  stateOf(key: string): ModelState {
    return this.state.get(key) ?? 'new';
  }

  /** Record a grade; returns whether it counts toward accuracy (card was in Review). */
  grade(day: number, key: string, grade: 1 | 3): boolean {
    const before = this.stateOf(key);
    this.state.set(key, nextState(before, grade));
    this.reviews++;
    this.activeDays.add(day);
    const counts = before === 'review';
    if (counts) {
      this.counted++;
      if (grade >= 2) this.passed++;
    }
    return counts;
  }

  /** Consecutive active days ending `today` (or yesterday), and the longest run. */
  streak(today: number): { current: number; best: number } {
    let cursor = this.activeDays.has(today) ? today : today - 1;
    let current = 0;
    while (this.activeDays.has(cursor)) {
      current++;
      cursor--;
    }
    let best = 0;
    let run = 0;
    for (let d = 0; d <= today; d++) {
      run = this.activeDays.has(d) ? run + 1 : 0;
      best = Math.max(best, run);
    }
    return { current, best };
  }
}

/**
 * Reviews everything due now, from Today. Grades Good, except Again for the first card that
 * `again` picks. Returns the number of cards graded.
 */
async function reviewDue(page: Page, history: History, day: number, again: (key: string, state: ModelState) => boolean = () => false) {
  await page.goto('/');
  const due = Number(await page.getByTestId('today-due-count').first().getAttribute('data-count'));
  if (due === 0) return 0;
  await page.getByTestId('today-primary-action').click();
  await expect(page).toHaveURL('/review');
  let graded = 0;
  let againGiven = false;
  const done = page.getByRole('heading', { level: 1, name: 'Review complete' });
  for (let n = 0; n < 80; n++) {
    await expect(page.getByTestId('review-reveal').or(done)).toBeVisible();
    if (await done.isVisible()) break;
    const card = page.getByTestId('review-card');
    const direction = await card.getAttribute('data-direction');
    await page.getByTestId('review-reveal').click();
    const chars = await card
      .getByRole('img')
      .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? '').filter((l) => /^\p{Script=Han}$/u.test(l)));
    const key = `${direction}|${chars.join('')}`;
    const g: 1 | 3 = !againGiven && again(key, history.stateOf(key)) ? 1 : 3;
    if (g === 1) againGiven = true;
    history.grade(day, key, g);
    await page.getByTestId(`review-grade-${g}`).click();
    graded++;
  }
  await expect(done).toBeVisible();
  return graded;
}

/** Review accuracy recomputed from the review log the app stored (data-model.md). */
async function storedAccuracy(page: Page): Promise<{ total: number; passed: number }> {
  return page.evaluate(`new Promise((resolve, reject) => {
    const open = indexedDB.open('echinesez');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const name = [...db.objectStoreNames].find((n) => /log/i.test(n));
      const req = db.transaction(name, 'readonly').objectStore(name).getAll();
      req.onsuccess = () => {
        const inReview = req.result.filter((l) => l.stateBefore === 2);
        db.close();
        resolve({ total: inReview.length, passed: inReview.filter((l) => l.grade >= 2).length });
      };
      req.onerror = () => reject(req.error);
    };
  })`);
}

/**
 * Words whose recognition card is in Review with an interval of 21 days or more AND was created
 * at least 21 days ago (data-model.md › well-known: demonstrated retention).
 */
async function storedWellKnown(page: Page): Promise<number> {
  return page.evaluate(`new Promise((resolve, reject) => {
    const open = indexedDB.open('echinesez');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const req = db.transaction('cards', 'readonly').objectStore('cards').getAll();
      req.onsuccess = () => {
        db.close();
        resolve(req.result.filter((c) => c.direction === 'recognition' && c.fsrs.state === 2 && c.fsrs.scheduledDays >= 21 && Date.now() - c.createdAt >= 21 * 86400000).length);
      };
      req.onerror = () => reject(req.error);
    };
  })`);
}

async function updateSettings(page: Page, patch: Record<string, unknown>) {
  await page.evaluate(`new Promise((resolve, reject) => {
    const open = indexedDB.open('echinesez');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('settings', 'readwrite');
      const store = tx.objectStore('settings');
      const get = store.get('settings');
      get.onsuccess = () => store.put({ ...get.result, ...${JSON.stringify(patch)} }, 'settings');
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  })`);
}

// ── Helpers: screens ────────────────────────────────────────────────────────────────────────

const nav = (page: Page) => page.getByRole('navigation', { name: 'Primary' });
const rows = (page: Page) => page.getByTestId('words-row');
const search = (page: Page) => page.getByTestId('words-search');
const filters = (page: Page) => page.getByRole('group', { name: 'Filter by status' });
const chip = (page: Page, name: string) => filters(page).getByRole('button', { name: new RegExp(`^${name} \\d+$`) });

/** The hanzi of every visible word row, in order. */
async function rowHanzi(scope: Page | Locator): Promise<string[]> {
  return scope.getByTestId('words-row').evaluateAll((els) => els.map((el) => el.querySelector('[lang="zh-Hans"]')?.textContent?.trim() ?? ''));
}

async function typeQuery(page: Page, query: string) {
  await search(page).fill('');
  await search(page).pressSequentially(query);
}

function stat(page: Page, label: string | RegExp): Locator {
  return page.getByTestId('progress-stat').filter({ hasText: label });
}

async function expectProgress(
  page: Page,
  f: { learned: number; known: number; current: number; best: number; accuracy: string; accuracyLabel: string | RegExp; characters: number },
) {
  // From a tab screen through the navigation; from the end of a review session by URL.
  if (await nav(page).isVisible()) await nav(page).getByRole('link', { name: 'Progress', exact: true }).click();
  else await page.goto('/progress');
  await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
  const pct = Math.round((f.learned / TOTAL) * 100);
  await expect(page.getByRole('heading', { level: 2, name: `${pct}% of HSK 1` })).toBeVisible();
  await expect(page.getByText(`${f.learned} of ${TOTAL} words learned, ${f.known} of them well known`)).toBeVisible();
  await expect(page.getByRole('img', { name: `${TOTAL} words: ${f.known} well known, ${f.learned - f.known} learning, ${TOTAL - f.learned} not started` })).toBeVisible();
  await expect(stat(page, 'Current streak, days')).toContainText(String(f.current));
  await expect(stat(page, 'Best streak, days')).toContainText(String(f.best));
  await expect(stat(page, f.accuracyLabel)).toContainText(f.accuracy);
  await expect(stat(page, 'Characters practised')).toContainText(String(f.characters));
}

// ── Tests ───────────────────────────────────────────────────────────────────────────────────

test('first run: the whole course in lesson order, empty filters and an encouraging progress view', async ({ page }) => {
  await page.goto('/words');
  await expect(page.getByRole('heading', { level: 1, name: 'Words' })).toBeVisible();
  await expect(page.getByText(`${TOTAL} in HSK 1`)).toBeVisible();
  await expect(rows(page)).toHaveCount(TOTAL);
  // Course order, grouped by lesson.
  expect(await rowHanzi(page)).toEqual(courseWords.map((w) => w.hanzi));
  await expect(page.getByRole('heading', { level: 2, name: 'Lesson 1: Hello!' })).toBeVisible();
  await expect(chip(page, 'All')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'Not started')).toHaveAccessibleName(`Not started ${TOTAL}`);
  await expect(chip(page, 'Learned')).toHaveAccessibleName('Learned 0');
  // Rows are links to the word detail; status is written out for assistive tech.
  await expect(rows(page).first()).toHaveAttribute('href', `/words/${encodeURIComponent(courseWords[0]!.id)}`);
  await expect(rows(page).first().getByRole('img', { name: 'Not started' })).toBeVisible();

  await chip(page, 'Well known').click();
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByText('No well-known words yet')).toBeVisible();
  await expect(page.getByText('A word becomes well known after about three weeks of good reviews.')).toBeVisible();
  await chip(page, 'Learned').click();
  await expect(page.getByText('No words learned yet')).toBeVisible();

  await expectProgress(page, {
    learned: 0,
    known: 0,
    current: 0,
    best: 0,
    accuracy: '—',
    accuracyLabel: 'Review accuracy: after your first reviews',
    characters: 0,
  });
  await expect(page.getByText('Finish Lesson 1 to start filling this sheet.')).toBeVisible();
  await page.getByRole('link', { name: 'Start Lesson 1: Hello!' }).click();
  await expect(page).toHaveURL(`/learn/lesson/${LESSON_1}`);
});

test('search as you type: hanzi, pinyin with and without tones, English, Vietnamese', async ({ page }) => {
  await page.goto('/words');
  const xuexi = byHanzi('学习');
  const teacher = byHanzi('老师');

  // Hanzi.
  await typeQuery(page, '学');
  await expect.poll(() => rowHanzi(page)).toContain('学习');
  await expect(page.getByText(/^\d+ words? match(es)? “学”$/)).toBeVisible();
  // Pinyin: toneless, toned, tone numbers, with spaces; results follow each keystroke.
  for (const q of ['xuexi', 'xué xí', 'xue2xi2', 'XUE XI']) {
    await typeQuery(page, q);
    await expect.poll(async () => (await rowHanzi(page))[0]).toBe('学习');
  }
  await typeQuery(page, 'xu');
  await expect.poll(() => rowHanzi(page)).toContain('学习');
  // English, with the match highlighted.
  await typeQuery(page, 'teacher');
  await expect.poll(async () => (await rowHanzi(page))[0]).toBe('老师');
  await expect(rows(page).first().locator('mark').first()).toHaveText(/teacher/i);
  // Vietnamese with and without diacritics.
  const vi = teacher.gloss.vi.text[0]!;
  for (const q of [vi, fold(vi)]) {
    await typeQuery(page, q);
    await expect.poll(() => rowHanzi(page)).toContain('老师');
  }
  await typeQuery(page, fold(xuexi.gloss.vi.text[0]!));
  await expect.poll(() => rowHanzi(page)).toContain('学习');

  // Quickstart: ni hao / 你好 / hello / xin chào. HSK 1 teaches 你好 as 你 + 好, so the list
  // shows the two words; "hello" and "xin chào" also lead to Lesson 1, "Hello!" / "Xin chào!".
  for (const q of ['ni hao', 'nǐ hǎo', '你好']) {
    await typeQuery(page, q);
    await expect(page.getByText(`No single word matches “${q}”. HSK 1 teaches it as separate words:`)).toBeVisible();
    await expect.poll(() => rowHanzi(page)).toEqual(['你', '好']);
  }
  await typeQuery(page, 'hello');
  await expect.poll(() => rowHanzi(page)).toContain('喂');
  await expect(page.getByRole('link', { name: /Lesson 1: Hello!/ })).toBeVisible();
  await typeQuery(page, 'xin chào');
  await page.getByRole('link', { name: /Lesson 1: Hello!/ }).click();
  await expect(page).toHaveURL(`/learn/lesson/${LESSON_1}`);
  await page.goBack();
  await expect(search(page)).toHaveValue('xin chào');

  // Nothing matches.
  await typeQuery(page, 'zzzz');
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByText('No words match “zzzz”.')).toBeVisible();
  await expect(page.getByText('Try pinyin without tones, like xuexi, or a meaning in English or Vietnamese.')).toBeVisible();

  // The query lives in the URL: reload keeps it; the clear button empties it.
  await typeQuery(page, 'xuexi');
  await expect(page).toHaveURL(/[?&]q=xuexi/);
  await page.reload();
  await expect(search(page)).toHaveValue('xuexi');
  await expect.poll(async () => (await rowHanzi(page))[0]).toBe('学习');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(search(page)).toHaveValue('');
  await expect(search(page)).toBeFocused();
  await expect(rows(page)).toHaveCount(TOTAL);
  await expect(page).toHaveURL('/words');
});

test('after Lesson 1 and reviews: filters, word detail and progress match what was done', async ({ page }) => {
  test.slow();
  const history = new History();
  const l1 = L1_WORDS.map((w) => w.hanzi);

  // Day 0: Lesson 1.
  await completeLesson(page, LESSON_1);
  history.activeDays.add(0);
  await page.goto('/words');

  // Filters: only Lesson 1's words are learned; the filter lives in the URL.
  await chip(page, 'Learned').click();
  await expect(page).toHaveURL(/[?&]status=learned/);
  await expect(rows(page)).toHaveCount(l1.length);
  expect(new Set(await rowHanzi(page))).toEqual(new Set(l1));
  await expect(chip(page, 'Learned')).toHaveAccessibleName(`Learned ${l1.length}`);
  await chip(page, 'Learning').click();
  await expect(rows(page)).toHaveCount(l1.length);
  await expect(rows(page).first().getByRole('img', { name: 'Learning' })).toBeVisible();
  await chip(page, 'Not started').click();
  await expect(rows(page)).toHaveCount(TOTAL - l1.length);
  expect((await rowHanzi(page)).some((h) => l1.includes(h))).toBe(false);
  await chip(page, 'Well known').click();
  await expect(page.getByText('No well-known words yet')).toBeVisible();
  // Query and filter together, then reload.
  await chip(page, 'Learned').click();
  await typeQuery(page, 'ta');
  // 他 and 她 by pinyin; not 再见 (Vietnamese "tạm biệt": a whole syllable must match); nothing
  // outside Lesson 1.
  await expect.poll(async () => (await rowHanzi(page)).sort()).toEqual(['他', '她'].sort());
  await page.reload();
  await expect(search(page)).toHaveValue('ta');
  await expect(chip(page, 'Learned')).toHaveAttribute('aria-pressed', 'true');
  await expect(rows(page)).toHaveCount(2);

  // Word detail of a learned word: the lesson's word card plus review status.
  const ni = byHanzi('你');
  await search(page).fill('ni');
  await rows(page).filter({ hasText: '你' }).first().click();
  await expect(page).toHaveURL(`/words/${encodeURIComponent(ni.id)}`);
  await expect(page.getByRole('heading', { level: 1, name: '你' })).toBeVisible();
  const card = page.getByRole('article');
  await expect(card.getByRole('img', { name: '你', exact: true }).first()).toBeVisible();
  await expect(card.locator('[lang="zh-Latn-pinyin"]').first()).toBeVisible();
  await expect(card.locator('[lang="en"]').first()).toContainText(ni.gloss.en.text[0]!);
  await expect(card.locator('[lang="vi"]').first()).toContainText(ni.gloss.vi.text[0]!);
  await expect(card.getByTestId('audio-play').first()).toHaveAccessibleName('Play 你');
  await card.getByTestId('audio-play').first().click();
  if (ni.audio) await expect.poll(async () => plays(page)).toContain(ni.audio);
  await expect(card.getByRole('link', { name: /Watch and write 你/ })).toHaveAttribute('href', `/character/${encodeURIComponent('你')}`);
  const status = page.getByRole('region', { name: 'Review status' });
  await expect(status).toContainText('You’re learning this word');
  const directions = status.getByRole('list').first().getByRole('listitem');
  await expect(directions).toHaveCount(3);
  await expect(directions.nth(0)).toHaveText(/^Recall the meaning\s*First review: tomorrow$/);
  await expect(directions.nth(1)).toHaveText(/^Listen and recall\s*Not yet — opens when “Recall the meaning” is a week or more between reviews$/);
  await expect(directions.nth(2)).toHaveText(/^Recall the characters\s*Not yet — opens when “Listen and recall” is a week or more between reviews$/);
  await expect(page.getByRole('link', { name: 'Taught in Lesson 1: Hello!' })).toHaveAttribute('href', `/learn/lesson/${LESSON_1}`);
  // Back keeps the search and filter.
  await page.getByRole('main').getByRole('link', { name: 'Words', exact: true }).click();
  await expect(page).toHaveURL(/status=learned/);
  await expect(search(page)).toHaveValue('ni');

  // A word not learned yet points to its lesson instead of a dead end.
  const ai = byHanzi('爱');
  const n = lessonNumber(ai.lessonId);
  await page.goto(`/words/${encodeURIComponent(ai.id)}`);
  await expect(page.getByText(`Not learned yet — it’s in Lesson ${n}`)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Review status' })).toHaveCount(0);
  await page.getByRole('link', { name: `Open Lesson ${n}` }).click();
  await expect(page).toHaveURL(`/learn/lesson/${ai.lessonId}`);

  // Day 0 progress.
  await page.goto('/words');
  await expectProgress(page, {
    learned: l1.length,
    known: 0,
    current: 1,
    best: 1,
    accuracy: '—',
    accuracyLabel: 'Review accuracy: after your first reviews',
    characters: 0,
  });

  // Day 1: a day of reviews — one Again, the rest Good.
  await page.clock.fastForward('24:00:00');
  const graded = await reviewDue(page, history, 1, () => true);
  // The "again" card comes back for its retry, then once more after the half-hour learning step
  // that follows (both in the same session).
  expect(graded).toBe(l1.length + 2);
  expect(history.counted).toBe(0);
  await expectProgress(page, {
    learned: l1.length,
    known: 0,
    current: 2,
    best: 2,
    accuracy: '—',
    accuracyLabel: 'Review accuracy: counted once words come back a day or more later',
    characters: 0,
  });

  // The detail now shows a scheduled review and the next direction opened.
  await page.goto(`/words/${encodeURIComponent(ni.id)}`);
  const niStatus = page.getByRole('region', { name: 'Review status' });
  await expect(niStatus.getByRole('list').first().getByRole('listitem').nth(0)).toHaveText(/^Recall the meaning\s*(Next review: .+|Due (now|today))$/);

  // Days 2…7: review whatever is due each morning; the first card already in Review state gets
  // Again, so accuracy is not trivially 100 %.
  let againDone = false;
  let lastDay = 1;
  for (let day = 2; day <= 7; day++) {
    await page.clock.fastForward('24:00:00');
    await reviewDue(page, history, day, (_key, state) => {
      if (againDone || state !== 'review') return false;
      againDone = true;
      return true;
    });
    lastDay = day;
  }
  expect(history.counted).toBeGreaterThan(0);
  expect(await storedAccuracy(page)).toEqual({ total: history.counted, passed: history.passed });
  const { current, best } = history.streak(lastDay);
  // A week of Good reviews can stretch an interval past three weeks, but no word has been kept for
  // three weeks yet, so none is well known (well-known = demonstrated retention, M-5).
  const known = await storedWellKnown(page);
  expect(known).toBe(0);
  await expectProgress(page, {
    learned: l1.length,
    known,
    current,
    best,
    accuracy: `${Math.round((history.passed / history.counted) * 100)}%`,
    accuracyLabel: `Review accuracy, ${history.counted} review${history.counted === 1 ? '' : 's'} a day or more apart`,
    characters: 0,
  });
  // The list agrees with the sheet.
  await nav(page).getByRole('link', { name: 'Words', exact: true }).click();
  await expect(chip(page, 'Well known')).toHaveAccessibleName(`Well known ${known}`);
  await expect(chip(page, 'Learning')).toHaveAccessibleName(`Learning ${l1.length - known}`);
});

test('settings: hidden pinyin, Vietnamese-only meanings, unknown word', async ({ page }) => {
  await page.goto('/words');
  await updateSettings(page, { showPinyin: false, glossLanguages: ['vi'] });
  await page.reload();
  const first = rows(page).first();
  await expect(first).toBeVisible();
  await expect(first.locator('[lang="zh-Latn-pinyin"]')).toHaveCount(0);
  // (the ≈ marker's own lang is the interface language, so it is left out here)
  await expect(first.locator('[lang="en"]').filter({ hasNotText: '≈' })).toHaveCount(0);
  await expect(first.locator('[lang="vi"]')).toHaveCount(1);
  // Machine-translated Vietnamese carries the marker with an accessible name (the first course
  // word with an mt Vietnamese meaning and an example sentence).
  const ni = words.find((w) => w.gloss.vi.provenance === 'mt' && w.examples.length > 0)!;
  expect(ni).toBeTruthy();
  await typeQuery(page, ni.hanzi);
  await expect(rows(page).first().getByRole('img', { name: 'Machine-translated' })).toBeVisible();

  await rows(page).first().click();
  const card = page.getByRole('article');
  // No English meaning; the example's translation falls back to English (tagged EN) only when
  // the sentence has no Vietnamese one (M-2).
  const fallback = card.getByTestId('example-translation-fallback');
  await expect(card.locator('[lang="en"]').filter({ hasNotText: '≈' })).toHaveCount(ni.examples[0]?.vi == null ? 1 : 0);
  if (ni.examples[0]?.vi == null) {
    await expect(fallback.locator('[lang="en"]')).toContainText(ni.examples[0]!.en!);
    await expect(fallback).toContainText(/EN/i);
  } else {
    await expect(fallback).toHaveCount(0);
  }
  // All pinyin on the card — the word's and its example sentence's — is hidden behind the one
  // "Show pinyin" control, which reveals both.
  expect(ni.examples.length).toBeGreaterThan(0);
  const pinyin = card.locator('[lang="zh-Latn-pinyin"]');
  await expect(card.getByText(ni.examples[0]!.zh.replace(/[。！？]$/, ''), { exact: false })).toBeVisible();
  await expect(pinyin).toHaveCount(0);
  await expect(card.getByRole('button', { name: 'Show pinyin' })).toHaveCount(1);
  await card.getByRole('button', { name: 'Show pinyin' }).click();
  await expect(card.getByRole('button', { name: 'Show pinyin' })).toHaveCount(0);
  await expect(pinyin.filter({ hasText: ni.examples[0]!.pinyin })).toHaveCount(1);
  await expect(pinyin.first()).toBeVisible();

  await page.goto('/words/w-no-such-word');
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
});

test('Vietnamese interface', async ({ page }) => {
  await page.goto('/words');
  await updateSettings(page, { uiLanguage: 'vi' });
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Từ vựng' })).toBeVisible();
  await expect(page.getByText(`${TOTAL} từ HSK 1`)).toBeVisible();
  await expect(page.getByRole('group', { name: 'Lọc theo trạng thái' }).getByRole('button', { name: /^Đã thuộc \d+$/ })).toBeVisible();
  await page.getByTestId('words-search').fill('hoc');
  await expect(page.getByText(/^\d+ từ khớp với “hoc”$/)).toBeVisible();
  await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: 'Tiến độ', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tiến độ' })).toBeVisible();
  await expect(page.getByText(`Đã học 0/${TOTAL} từ, trong đó 0 từ đã thuộc`)).toBeVisible();
});

test('keyboard: search first, then filters, then rows as links', async ({ page }) => {
  await page.goto('/words');
  await search(page).focus();
  await page.keyboard.type('xuexi');
  await expect.poll(async () => (await rowHanzi(page))[0]).toBe('学习');
  await page.keyboard.press('Tab'); // clear button
  await page.keyboard.press('Tab');
  await expect(chip(page, 'All')).toBeFocused();
  for (let i = 0; i < 5; i++) await page.keyboard.press('Tab');
  await expect(rows(page).first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`/words/${encodeURIComponent(byHanzi('学习').id)}`);
});
