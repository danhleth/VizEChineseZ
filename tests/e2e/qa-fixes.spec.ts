// QA fix round (T061; qa-report.md): one right answer per review card (B-1), example
// translations in a meaning language the learner did not choose (M-2), the first-run interface
// language (M-3) and the warning before a lesson that goes past the daily new-word limit (M-6).
//
// Learner history is made by driving the real UI (Lesson 1 answered from the course content).
// A card that the scheduler would only create days later (a listening or characters-recall card)
// is made by copying a real recognition card record in IndexedDB and changing its direction, so
// the test does not have to simulate weeks of reviews.

import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/** 09:00 on Tuesday 22 December 2026 in Ho Chi Minh City. */
const START = new Date('2026-12-22T09:00:00+07:00');

interface Gloss {
  text: string[];
  provenance: string;
}
interface ContentWord {
  id: string;
  hanzi: string;
  pinyin: string;
  audio: string | null;
  lessonId: string;
  gloss: { en: Gloss; vi: Gloss };
  examples: { zh: string; en: string | null; vi: string | null }[];
}
interface ContentLesson {
  id: string;
  stage: string;
  wordIds: string[];
  title: { en: string; vi: string };
}

const words: ContentWord[] = JSON.parse(readFileSync('src/content/words.json', 'utf8')).words;
const lessons: ContentLesson[] = JSON.parse(readFileSync('src/content/lessons.json', 'utf8')).lessons;
const hskLessons = lessons.filter((l) => l.stage === 'hsk1');
const wordById = new Map(words.map((w) => [w.id, w]));
const byHanzi = (hanzi: string) => words.find((w) => w.hanzi === hanzi)!;
const lessonWords = (id: string) => lessons.find((l) => l.id === id)!.wordIds.map((w) => wordById.get(w)!);
const LESSON_1 = hskLessons[0]!.id;
const LESSON_2 = hskLessons[1]!.id;
const pronunciation = (p: string) => p.normalize('NFC').toLowerCase().replace(/[^\p{L}]/gu, '');

test.use({ timezoneId: 'Asia/Ho_Chi_Minh' });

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

// ── Helpers ─────────────────────────────────────────────────────────────────────────────────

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
    type === 'meaning' ? o.en.startsWith(word.gloss.en.text.join('; ')) : type === 'pinyin' ? o.py === word.pinyin.normalize('NFC') : o.zh === word.hanzi,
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
    const cont = page.getByTestId('session-feedback').getByRole('button', { name: /Continue/ });
    if (await cont.isVisible()) await cont.click();
    await expect(page.locator(`[data-testid="quiz-question"][data-question-id="${id}"]`)).toHaveCount(0);
  }
  await expect(summary).toBeVisible();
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

/**
 * Make `wordId`'s card of `direction` due now, as a copy of its (real, new) recognition card,
 * and push every other card to next week so the review session holds just this one.
 */
async function onlyDueCard(page: Page, wordId: string, direction: 'listening' | 'production') {
  await page.evaluate(`new Promise((resolve, reject) => {
    const open = indexedDB.open('echinesez');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('cards', 'readwrite');
      const store = tx.objectStore('cards');
      const all = store.getAll();
      all.onsuccess = () => {
        const now = Date.now();
        const later = now + 7 * 86400000;
        for (const card of all.result) store.put({ ...card, due: later, fsrs: { ...card.fsrs, dueAt: later } });
        const source = all.result.find((c) => c.id === ${JSON.stringify(`${wordId}:recognition`)});
        const id = ${JSON.stringify(`${wordId}:${direction}`)};
        store.put({ ...source, id, direction: ${JSON.stringify(direction)}, due: now - 60000, fsrs: { ...source.fsrs, cardId: id, dueAt: now - 60000 } });
      };
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  })`);
}

// ── B-1: one right answer per review card ───────────────────────────────────────────────────

test('a listening card whose sound other course words share says so and reveals all of them, its own word first', async ({ page }) => {
  const ta = byHanzi('他');
  const shared = words.filter((w) => pronunciation(w.pinyin) === pronunciation(ta.pinyin));
  expect(shared.map((w) => w.hanzi).sort()).toEqual(['他', '她']); // computed from content
  await page.goto('/');
  await completeLesson(page, ta.lessonId);
  await onlyDueCard(page, ta.id, 'listening');

  await page.goto('/review');
  const card = page.getByTestId('review-card');
  await expect(card).toHaveAttribute('data-direction', 'listening');
  await expect(page.getByTestId('review-homophone-note')).toHaveText(
    `${shared.length} course words have exactly this sound. Recalling any of them counts as right.`,
  );
  // The prompt still gives nothing away.
  await expect(page.getByTestId('review-prompt').locator('[lang="zh-Hans"]')).toHaveCount(0);

  await page.getByTestId('review-reveal').click();
  await expect(card).toContainText('Any of these is right:');
  const items = page.getByTestId('review-homophones').getByRole('listitem');
  await expect(items).toHaveCount(shared.length);
  const ids = await items.evaluateAll((els) => els.map((e) => e.getAttribute('data-word-id')));
  expect(ids[0]).toBe(ta.id);
  expect([...ids].sort()).toEqual(shared.map((w) => w.id).sort());
  for (const w of shared) {
    const item = page.locator(`[data-testid="review-homophones"] li[data-word-id="${w.id}"]`);
    await expect(item.getByRole('img', { name: w.hanzi[0]! }).first()).toBeVisible();
    await expect(item.locator('[lang="en"]').first()).toContainText(w.gloss.en.text[0]!);
  }
  await page.getByTestId('review-grade-3').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Review complete' })).toBeVisible();
});

test('a listening card with a unique sound is unchanged (one word revealed, no note)', async ({ page }) => {
  const lesson = lessonWords(LESSON_1);
  const unique = lesson.find((w) => words.filter((x) => pronunciation(x.pinyin) === pronunciation(w.pinyin)).length === 1)!;
  await page.goto('/');
  await completeLesson(page, LESSON_1);
  await onlyDueCard(page, unique.id, 'listening');
  await page.goto('/review');
  await expect(page.getByTestId('review-card')).toHaveAttribute('data-direction', 'listening');
  await expect(page.getByTestId('review-homophone-note')).toHaveCount(0);
  await page.getByTestId('review-reveal').click();
  await expect(page.getByTestId('review-homophones')).toHaveCount(0);
  await expect(page.getByTestId('review-card').locator('[lang="en"]').first()).toContainText(unique.gloss.en.text[0]!);
});

test('characters-recall prompts: the course has no two words with the same displayed meaning, so no disambiguation line shows', async ({ page }) => {
  // The in-app safeguard (lesson line + other words on reveal) is unit-tested with fixtures
  // (tests/unit/ambiguity.test.ts); the content build guarantees unique senses per language.
  for (const mode of [['en'], ['vi'], ['en', 'vi']] as const) {
    const shown = (w: ContentWord) => mode.map((l) => w.gloss[l].text.join('; ').toLowerCase()).join('\n');
    const seen = new Map<string, string>();
    for (const w of words) {
      expect(seen.get(shown(w)), `${w.hanzi} in ${mode.join('+')}`).toBeUndefined();
      seen.set(shown(w), w.hanzi);
    }
  }
  // 你 and 朋友 both read "bạn…" in Vietnamese: in Vietnamese-only mode the card for 你 shows
  // its own meaning, and no extra line, because the two prompts now differ.
  const ni = byHanzi('你');
  await page.goto('/');
  await completeLesson(page, ni.lessonId);
  await updateSettings(page, { glossLanguages: ['vi'] });
  await onlyDueCard(page, ni.id, 'production');
  await page.goto('/review');
  const prompt = page.getByTestId('review-prompt');
  await expect(page.getByTestId('review-card')).toHaveAttribute('data-direction', 'production');
  await expect(prompt.locator('[lang="vi"]')).toContainText(ni.gloss.vi.text.join('; '));
  await expect(prompt.locator('[lang="en"]').filter({ hasNotText: '≈' })).toHaveCount(0);
  await expect(page.getByTestId('review-meaning-context')).toHaveCount(0);
  await page.getByTestId('review-reveal').click();
  await expect(page.getByTestId('review-meaning-others')).toHaveCount(0);
});

// ── M-2: example translation in another language, tagged ────────────────────────────────────

test('with Vietnamese-only meanings, an example with no Vietnamese translation shows the English one tagged EN', async ({ page }) => {
  const she = byHanzi('她');
  const example = she.examples[0]!;
  expect(example.vi).toBeNull();
  expect(example.en).not.toBeNull();
  await page.goto('/');
  await updateSettings(page, { glossLanguages: ['vi'] });
  await page.goto(`/words/${encodeURIComponent(she.id)}`);
  const card = page.getByRole('article');
  const fallback = card.getByTestId('example-translation-fallback');
  await expect(fallback).toBeVisible();
  await expect(fallback.locator('[lang="en"]')).toContainText(example.en!);
  // The tag reads EN (the tag itself is decorative; the line's lang attribute carries the language).
  await expect(fallback.locator('[aria-hidden="true"]').first()).toHaveCSS('text-transform', 'uppercase');
  await expect(fallback.locator('[aria-hidden="true"]').first()).toHaveText('en');
  // The meanings themselves stay Vietnamese only.
  await expect(card.locator('[lang="en"]').filter({ hasNotText: '≈' })).toHaveCount(1);

  // With English shown, the same example needs no fallback.
  await updateSettings(page, { glossLanguages: ['en', 'vi'] });
  await page.reload();
  await expect(page.getByRole('article').getByTestId('example-translation-fallback')).toHaveCount(0);
  await expect(page.getByRole('article')).toContainText(example.en!);

  // An example that has a Vietnamese translation shows it, with no fallback.
  const withVi = words.find((w) => w.examples[0]?.vi != null)!;
  await updateSettings(page, { glossLanguages: ['vi'] });
  await page.goto(`/words/${encodeURIComponent(withVi.id)}`);
  await expect(page.getByRole('article')).toContainText(withVi.examples[0]!.vi!);
  await expect(page.getByRole('article').getByTestId('example-translation-fallback')).toHaveCount(0);
});

// ── M-3: first-run interface language ───────────────────────────────────────────────────────

test.describe('a Vietnamese browser', () => {
  test.use({ locale: 'vi-VN' });

  test('starts in Vietnamese, offers English / Tiếng Việt on Today, and a choice persists', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Hôm nay');
    const switcher = page.getByTestId('today-ui-language');
    await expect(switcher).toBeVisible();
    await expect(switcher.getByRole('button', { name: 'Tiếng Việt' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('today-primary-action')).toHaveText('Bắt đầu với âm và thanh điệu');

    await switcher.getByRole('button', { name: 'English' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByTestId('today-primary-action')).toHaveText('Start with sounds and tones');
    await page.reload();
    await expect(page.getByTestId('today-primary-action')).toHaveText('Start with sounds and tones');
    await expect(page.getByTestId('today-ui-language').getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');

    // Once the learner has started, the switch makes way (Settings keeps the choice).
    await completeLesson(page, LESSON_1);
    await page.goto('/');
    await expect(page.getByTestId('today-ui-language')).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

test.describe('an English browser', () => {
  test.use({ locale: 'en-US' });

  test('starts in English and can switch to Vietnamese from Today', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const switcher = page.getByTestId('today-ui-language');
    await expect(switcher.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');
    await switcher.getByRole('button', { name: 'Tiếng Việt' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
    await page.reload();
    await expect(page.getByTestId('today-primary-action')).toHaveText('Bắt đầu với âm và thanh điệu');
  });
});

// ── M-6: a lesson that would go past the daily limit ────────────────────────────────────────

test('starting a lesson that goes past the daily new-word limit says how many are left, and the learner chooses', async ({ page }) => {
  await page.goto('/');
  await completeLesson(page, LESSON_1); // 6 of 10 new words today
  const next = lessonWords(LESSON_2);
  expect(next.length).toBeGreaterThan(4);

  await page.goto(`/learn/lesson/${LESSON_2}`);
  await page.getByRole('button', { name: 'Start lesson' }).click();
  const dialog = page.getByRole('dialog', { name: 'This lesson goes past today’s new-word limit' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(`This lesson has ${next.length} new words, and you have 4 left for today (your limit is 10).`);
  await dialog.getByRole('button', { name: 'Stop for today' }).click();
  await expect(page).toHaveURL('/');

  await page.goto(`/learn/lesson/${LESSON_2}`);
  await page.getByRole('button', { name: 'Start lesson' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Learn anyway' }).click();
  await expect(page.getByText(`Word 1 of ${next.length}`)).toBeVisible();
});

test('a lesson within the limit starts without asking', async ({ page }) => {
  await page.goto('/');
  await page.goto(`/learn/lesson/${LESSON_1}`);
  await page.getByRole('button', { name: 'Start lesson' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(`Word 1 of ${lessonWords(LESSON_1).length}`)).toBeVisible();
});
