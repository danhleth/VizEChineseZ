// US1 — the daily learn-and-review loop (quickstart.md "US1 — Daily loop", T033).
//
// Time is driven by Playwright's clock: the app reads "now" from Date.now() (src/core/clock.ts
// systemClock), so page.clock.install() fakes it and fastForward() moves a whole day ahead
// (also firing the 30-second refresh timer of the Today hooks).
//
// Audio: headless browsers make no sound and may have no Chinese voice, so the tests assert
// what the app does: the audio control exists, and pressing it asks the browser to play the
// word's recording (HTMLMediaElement.play is wrapped to record what was requested).
//
// The quiz is randomised. The helper reads each question (its type, the prompt hanzi or gloss,
// or — for listening questions — the recording the app asked to play) and finds the right
// option from the course content, so it can answer right or wrong on purpose.

import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

interface ContentWord {
  id: string;
  hanzi: string;
  pinyin: string;
  audio: string | null;
  gloss: { en: { text: string[] }; vi: { text: string[] } };
}
interface ContentLesson {
  id: string;
  stage: string;
  wordIds: string[];
  title: { en: string; vi: string };
}

const words: ContentWord[] = JSON.parse(readFileSync(new URL('../../src/content/words.json', import.meta.url), 'utf8')).words;
const lessons: ContentLesson[] = JSON.parse(readFileSync(new URL('../../src/content/lessons.json', import.meta.url), 'utf8')).lessons;
const wordById = new Map(words.map((w) => [w.id, w]));
const lessonWords = (id: string) => lessons.find((l) => l.id === id)!.wordIds.map((w) => wordById.get(w)!);

const LESSON_1 = 'l-01';
const LESSON_2 = 'l-02';
const L1_WORDS = lessonWords(LESSON_1);

/** 09:00 on Tuesday 22 December 2026 in Ho Chi Minh City. */
const START = new Date('2026-12-22T09:00:00+07:00');

test.use({ timezoneId: 'Asia/Ho_Chi_Minh', locale: 'en-GB' });

test.beforeEach(async ({ page }) => {
  // Record every recording the app asks the browser to play (string script: no DOM types here).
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

// ── Helpers ─────────────────────────────────────────────────────────────────────────────────

async function plays(page: Page): Promise<string[]> {
  const raw: string[] = await page.evaluate('window.__plays.slice()');
  return raw.map((src) => decodeURIComponent(new URL(src, 'http://x').pathname));
}

async function expectOnePrimaryAction(page: Page) {
  await expect(page.getByTestId('today-primary-action')).toHaveCount(1);
}

interface QuizRecord {
  key: string;
  type: string;
  correct: boolean;
}

/** The word a quiz question asks about. */
async function questionTarget(page: Page, type: string, pool: readonly ContentWord[]): Promise<ContentWord> {
  const prompt = page.getByTestId('quiz-prompt');
  if (type === 'meaning' || type === 'pinyin') {
    const chars = await prompt.getByRole('img').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
    const hanzi = chars.join('');
    const word = pool.find((w) => w.hanzi === hanzi);
    if (!word) throw new Error(`No lesson word for prompt ${hanzi}`);
    return word;
  }
  if (type === 'character') {
    const en = (await prompt.locator('[lang="en"]').first().innerText()).replace(/^en\s*/, '').trim();
    const word = pool.find((w) => w.gloss.en.text.join('; ') === en);
    if (!word) throw new Error(`No lesson word for gloss ${en}`);
    return word;
  }
  // listening: play the prompt and read which recording the app asked for
  const before = (await plays(page)).length;
  await prompt.getByTestId('audio-play').click();
  await expect.poll(async () => (await plays(page)).length).toBeGreaterThan(before);
  const last = (await plays(page)).at(-1)!;
  const word = pool.find((w) => w.audio === last);
  if (!word) throw new Error(`No lesson word for recording ${last}`);
  return word;
}

/** Index of the option that answers `type` for `word`. */
async function correctIndex(page: Page, type: string, word: ContentWord): Promise<number> {
  const options = await page.getByTestId('quiz-option').evaluateAll((els) =>
    els.map((el) => ({
      en: el.querySelector('[lang="en"]')?.textContent?.trim() ?? '',
      zh: el.querySelector('[lang="zh-Hans"]')?.textContent?.trim() ?? '',
      py: el.querySelector('[lang="zh-Latn-pinyin"]')?.textContent?.trim() ?? '',
    })),
  );
  const index = options.findIndex((o) =>
    type === 'meaning'
      ? o.en.startsWith(word.gloss.en.text.join('; '))
      : type === 'pinyin'
        ? o.py === word.pinyin.normalize('NFC')
        : o.zh === word.hanzi,
  );
  if (index < 0) throw new Error(`No ${type} option for ${word.hanzi}: ${JSON.stringify(options)}`);
  return index;
}

/**
 * From the lesson intro: start, step through every word card, take the quiz (answering the
 * first question wrong when `missFirst`), and stop on the summary. Returns what was asked.
 */
async function takeLesson(page: Page, lessonId: string, { missFirst }: { missFirst: boolean }): Promise<QuizRecord[]> {
  const pool = lessonWords(lessonId);
  await page.getByRole('button', { name: 'Start lesson' }).click();

  // Word cards, one at a time.
  for (const [i, word] of pool.entries()) {
    await expect(page.getByText(`Word ${i + 1} of ${pool.length}`)).toBeVisible();
    const card = page.getByRole('article');
    for (const char of word.hanzi) await expect(card.getByRole('img', { name: char, exact: true }).first()).toBeVisible();
    // Pinyin with tone marks (always shown on lesson cards), both glosses, an audio control.
    await expect(card.locator('[lang="zh-Latn-pinyin"]').first()).toBeVisible();
    await expect(card.locator('[lang="en"]').first()).toContainText(word.gloss.en.text[0]!);
    await expect(card.locator('[lang="vi"]').first()).toContainText(word.gloss.vi.text[0]!);
    const audio = card.getByTestId('audio-play').first();
    await expect(audio).toHaveAccessibleName(`Play ${word.hanzi}`);
    await audio.click();
    if (word.audio) await expect.poll(async () => plays(page)).toContain(word.audio);
    const next = page.getByTestId('lesson-next');
    await expect(next).toHaveText(i === pool.length - 1 ? 'Start quiz' : 'Next word');
    await next.click();
  }

  // Quiz.
  const asked: QuizRecord[] = [];
  const summary = page.getByRole('heading', { level: 1, name: /complete/ });
  for (let n = 0; n < 60; n++) {
    const question = page.getByTestId('quiz-question');
    await expect(question.or(summary)).toBeVisible();
    if (await summary.isVisible()) break;
    const type = (await question.getAttribute('data-question-type'))!;
    const id = await question.getAttribute('data-question-id');
    const word = await questionTarget(page, type, pool);
    const right = await correctIndex(page, type, word);
    const wrong = missFirst && asked.length === 0;
    const pick = wrong ? (right + 1) % 4 : right;
    await page.getByTestId('quiz-option').nth(pick).click();
    const feedback = page.getByTestId('quiz-feedback');
    await expect(feedback).toBeVisible();
    asked.push({ key: `${type}|${word.id}`, type, correct: !wrong });
    if (wrong) {
      // Immediate feedback restating the correct answer, and the promise to ask again.
      await expect(feedback).toContainText('Not quite');
      await expect(feedback).toContainText(word.hanzi);
      await expect(feedback).toContainText('again before the lesson ends');
      await expect(page.getByTestId('quiz-option').nth(right)).toHaveAttribute('data-state', 'correct');
      await expect(page.getByTestId('quiz-option').nth(pick)).toHaveAttribute('data-state', 'wrong');
      await feedback.getByRole('button', { name: 'Continue' }).click();
    } else {
      await expect(feedback).toContainText('Correct');
      // Correct answers move on by themselves.
    }
    await expect(page.locator(`[data-testid="quiz-question"][data-question-id="${id}"]`)).toHaveCount(0);
  }
  await expect(summary).toBeVisible();
  return asked;
}

// ── The loop ────────────────────────────────────────────────────────────────────────────────

test('daily loop: first lesson, quiz, persistence, next-day review, streak', async ({ page }) => {
  // 1. First run: nothing due, the first step offered, exactly one primary action.
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Today, Tuesday 22 December' })).toBeVisible();
  await expect(page.getByTestId('today-due-count')).toHaveAttribute('data-count', '0');
  await expect(page.getByTestId('today-streak')).toContainText('Welcome');
  await expectOnePrimaryAction(page);
  await expect(page.getByTestId('today-primary-action')).toHaveText('Start with sounds and tones');

  // 2. The first vocabulary lesson, every word card.
  await page.getByRole('link', { name: 'Or go straight to Lesson 1: Hello!' }).click();
  await expect(page).toHaveURL(`/learn/lesson/${LESSON_1}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Lesson 1: Hello!' })).toBeVisible();

  // 3. Quiz with one deliberate wrong answer: feedback, and the item asked again before the end.
  const asked = await takeLesson(page, LESSON_1, { missFirst: true });
  const missed = asked[0]!;
  expect(missed.correct).toBe(false);
  expect(asked.slice(1).some((q) => q.key === missed.key && q.correct)).toBe(true);
  // A mix of question types.
  expect(new Set(asked.map((q) => q.type)).size).toBeGreaterThanOrEqual(3);
  await expect(page.getByText('right first time')).toBeVisible();
  await expect(page.getByText('These come back for review from tomorrow.')).toBeVisible();

  // 4. Back on Today: lesson completed, the next one offered, streak 1, nothing due yet.
  const checkDayOne = async () => {
    await expect(page.getByTestId('today-streak')).toContainText('1-day streak');
    await expect(page.getByTestId('today-due-count')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('today-due-count')).toContainText('Next reviews: tomorrow');
    await expectOnePrimaryAction(page);
    await expect(page.getByTestId('today-primary-action')).toHaveText('Start Lesson 2: Yes or no?');
  };
  await page.getByRole('link', { name: 'Back to Today' }).click();
  await expect(page).toHaveURL('/');
  await checkDayOne();
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Learn' }).click();
  await expect(page.getByRole('link', { name: /Lesson 1: Hello!.*Completed/ })).toBeVisible();
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Today' }).click();

  // 5. Persistence across a reload.
  await page.reload();
  await checkDayOne();

  // 6. Next day: the six words are due (picked up by Today's refresh timer, no reload).
  await page.clock.fastForward('24:00:00');
  await expect(page.getByRole('heading', { level: 1, name: 'Today, Wednesday 23 December' })).toBeVisible();
  await expect(page.getByTestId('today-due-count')).toHaveAttribute('data-count', String(L1_WORDS.length));
  await expect(page.getByTestId('today-streak')).toContainText('1-day streak');
  await expectOnePrimaryAction(page);
  await expect(page.getByTestId('today-primary-action')).toHaveText('Start review');
  await page.getByTestId('today-primary-action').click();
  await expect(page).toHaveURL('/review');

  const promptOf = async () =>
    (await page.getByTestId('review-prompt').getByRole('img').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).join('');
  let again: string | null = null;
  let againReturned = false;
  for (let n = 0; n < 20; n++) {
    const done = page.getByRole('heading', { level: 1, name: 'Review complete' });
    await expect(page.getByTestId('review-reveal').or(done)).toBeVisible();
    if (await done.isVisible()) break;
    const prompt = await promptOf();
    if (n === 0) await page.keyboard.press('Space');
    else await page.getByTestId('review-reveal').click();
    // Each grade shows when the card would come back.
    for (const g of [1, 2, 3, 4]) await expect(page.getByTestId(`review-grade-${g}`)).toHaveText(/\d/);
    if (again === null) {
      again = prompt;
      await page.getByTestId('review-grade-1').click();
      await expect(page.getByText('1 to repeat')).toBeVisible();
    } else {
      if (prompt === again) againReturned = true;
      await page.getByTestId('review-grade-3').click();
    }
  }
  expect(againReturned).toBe(true);
  await expect(page.getByRole('heading', { level: 1, name: 'Review complete' })).toBeVisible();
  await expect(page.getByText(`${L1_WORDS.length} reviewed, ${L1_WORDS.length - 1} recalled`)).toBeVisible();

  // 7. Today: reviews done with the next due time, streak 2.
  await page.getByRole('link', { name: 'Back to Today' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByTestId('today-due-count')).toHaveAttribute('data-count', '0');
  await expect(page.getByTestId('today-due-count')).toContainText(/Reviews done\. Next: (today|tomorrow)/);
  await expect(page.getByTestId('today-streak')).toContainText('2-day streak');
  await expect(page.getByTestId('today-streak')).toContainText('You studied today');
  await expectOnePrimaryAction(page);
});

// ── 8. Daily new-word limit ─────────────────────────────────────────────────────────────────

async function setDailyLimit(page: Page, limit: number) {
  // Settings screen is US5; write the setting straight into the app's IndexedDB record.
  await page.evaluate(`new Promise((resolve, reject) => {
    const open = indexedDB.open('echinesez');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('settings', 'readwrite');
      const store = tx.objectStore('settings');
      const get = store.get('settings');
      get.onsuccess = () => store.put({ ...get.result, dailyNewWords: ${limit} }, 'settings');
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  })`);
}

test('daily limit: Today says done for today, and a further lesson asks first', async ({ page }) => {
  await page.goto(`/learn/lesson/${LESSON_1}`);
  await takeLesson(page, LESSON_1, { missFirst: false });
  await page.getByRole('link', { name: 'Back to Today' }).click();

  // Limit = the lesson size: reached.
  await setDailyLimit(page, L1_WORDS.length);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Done for today' })).toBeVisible();
  await expect(page.getByTestId('today-primary-action')).toHaveCount(0);
  await expect(page.getByText(`You’ve learned ${L1_WORDS.length} new words today.`)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Learn anyway' })).toBeVisible();

  // A further lesson from the path: the notice, with a deliberate way to continue or stop.
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Learn' }).click();
  await page.getByRole('link', { name: /Lesson 2: Yes or no\?/ }).click();
  await expect(page).toHaveURL(`/learn/lesson/${LESSON_2}`);
  await page.getByRole('button', { name: 'Start lesson' }).click();
  const notice = page.getByRole('dialog', { name: 'You’ve reached today’s new-word limit' });
  await expect(notice).toBeVisible();
  await expect(notice.getByRole('button', { name: 'Stop for today' })).toBeFocused();
  await notice.getByRole('button', { name: 'Stop for today' }).click();
  await expect(page).toHaveURL('/');

  await page.getByRole('link', { name: 'Learn anyway' }).click();
  await expect(page).toHaveURL(`/learn/lesson/${LESSON_2}`);
  await page.getByRole('button', { name: 'Start lesson' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(`Word 1 of ${lessonWords(LESSON_2).length}`)).toBeVisible();
});
