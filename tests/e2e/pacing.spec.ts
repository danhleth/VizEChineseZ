// Pacing round (T062; qa-report.md › Re-verification): the busy day shapes the whole day (M-8),
// the learner's daily study time (Settings), the new-word limit on Today's lesson card (m-19),
// one primary action or an explicit done state in every Today state, in both languages, and the
// Lesson 15 quiz never offering 爱 and 喜欢 together (M-7).
//
// Learner history is made through the real UI (Lesson 1). Heavier states (many cards due, a
// morning of reviews already graded, the daily limit used up) are written into IndexedDB the
// way the app stores them, so a test does not have to simulate weeks of reviews.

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
}
interface ContentLesson {
  id: string;
  stage: string;
  wordIds: string[];
}

const words: ContentWord[] = JSON.parse(readFileSync('src/content/words.json', 'utf8')).words;
const lessons: ContentLesson[] = JSON.parse(readFileSync('src/content/lessons.json', 'utf8')).lessons;
const hskLessons = lessons.filter((l) => l.stage === 'hsk1');
const wordById = new Map(words.map((w) => [w.id, w]));
const byHanzi = (hanzi: string) => words.find((w) => w.hanzi === hanzi)!;
const lessonWords = (id: string) => lessons.find((l) => l.id === id)!.wordIds.map((w) => wordById.get(w)!);
const LESSON_1 = hskLessons[0]!.id;
const LESSON_2 = hskLessons[1]!.id;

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

interface Seed {
  /** Cards due now (recognition cards of the first course words); every other card next week. */
  due?: number;
  /** New words already learned today (the daily limit is 10). */
  newWordsToday?: number;
  /** Grades already given today, 15 s each (a measured pace once there are 20). */
  gradedToday?: number;
}

/** Write a day's state into the app's IndexedDB, as the app stores it (after Lesson 1). */
async function seedDay(page: Page, seed: Seed) {
  const ids = words.slice(0, seed.due ?? 0).map((w) => w.id);
  await page.evaluate(`new Promise((resolve, reject) => {
    const open = indexedDB.open('echinesez');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(['cards', 'reviewLogs', 'dayActivity'], 'readwrite');
      const cards = tx.objectStore('cards');
      const all = cards.getAll();
      const now = Date.now();
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);
      all.onsuccess = () => {
        const template = all.result[0];
        const later = now + 7 * 86400000;
        for (const c of all.result) cards.put({ ...c, due: later, fsrs: { ...c.fsrs, dueAt: later } });
        for (const wordId of ${JSON.stringify(ids)}) {
          const id = wordId + ':recognition';
          cards.put({ ...template, id, wordId, direction: 'recognition', due: now - 60000, fsrs: { ...template.fsrs, cardId: id, dueAt: now - 60000 } });
        }
        const days = tx.objectStore('dayActivity');
        const row = days.get(day);
        row.onsuccess = () => {
          const graded = ${seed.gradedToday ?? 0};
          days.put({ day, newWords: ${seed.newWordsToday ?? 0}, reviews: graded, lessonsCompleted: 1, active: true, ...(row.result ? { lessonsCompleted: row.result.lessonsCompleted } : {}) });
        };
        const logs = tx.objectStore('reviewLogs');
        for (let i = 0; i < ${seed.gradedToday ?? 0}; i++) {
          logs.add({ cardId: template.id, wordId: template.wordId, direction: 'recognition', reviewedAt: now - 60000 - i * 15000, grade: 3, stateBefore: 2, dueBefore: now - 86400000, dueAfter: now + 3 * 86400000, elapsedMs: 15000 });
        }
      };
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  })`);
}

async function storedStudyMinutes(page: Page): Promise<unknown> {
  return page.evaluate(`new Promise((resolve) => {
    const open = indexedDB.open('echinesez');
    open.onsuccess = () => {
      const db = open.result;
      const get = db.transaction('settings').objectStore('settings').get('settings');
      get.onsuccess = () => { db.close(); resolve(get.result ? get.result.dailyStudyMinutes : null); };
    };
  })`);
}

/** Exactly one primary action, or an explicit done state with none — never both, never neither. */
async function expectOneActionOrDone(page: Page, label: string) {
  const primary = page.getByTestId('today-primary-action');
  const done = page.getByTestId('today-done');
  await expect(primary.or(done).first(), label).toBeVisible();
  const p = await primary.count();
  const d = await done.count();
  expect({ primary: p, done: d }, label).toEqual(p === 1 ? { primary: 1, done: 0 } : { primary: 0, done: 1 });
}

async function reviewAllGood(page: Page) {
  await page.goto('/review');
  const summary = page.getByRole('heading', { level: 1, name: /Review complete|Đã ôn xong/ });
  for (let n = 0; n < 120; n++) {
    const reveal = page.getByTestId('review-reveal');
    await expect(reveal.or(summary)).toBeVisible();
    if (await summary.isVisible()) return;
    await reveal.click();
    await page.getByTestId('review-grade-3').click();
  }
  throw new Error('review did not finish');
}

// ── M-8: a busy day stays busy once its reviews are cleared ─────────────────────────────────

test('a busy day: reviews first with the lesson optional, then "that was a full day" with the lesson only as a secondary action', async ({ page }) => {
  await page.goto('/');
  await completeLesson(page, LESSON_1);
  await page.clock.fastForward('24:00:00'); // Lesson 1's words are due
  await page.goto('/');
  // A morning of reviews: 34 × 15 s = 8.5 min — already more than 15 minutes minus a lesson.
  await seedDay(page, { gradedToday: 34 });
  // Lesson 1's cards were pushed to next week by the seed: make them due again.
  await page.evaluate(`new Promise((resolve) => {
    const open = indexedDB.open('echinesez');
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('cards', 'readwrite');
      const store = tx.objectStore('cards');
      const all = store.getAll();
      all.onsuccess = () => { const now = Date.now(); for (const c of all.result) store.put({ ...c, due: now - 60000, fsrs: { ...c.fsrs, dueAt: now - 60000 } }); };
      tx.oncomplete = () => { db.close(); resolve(); };
    };
  })`);
  await page.reload();

  // Before: reviews are the one primary action; the lesson is optional today.
  await expect(page.getByTestId('today-primary-action')).toHaveText('Start review');
  await expect(page.getByTestId('today-due-minutes')).toHaveText(/^About \d+ minutes? of review\.$/);
  await expect(page.getByTestId('today-busy-day')).toContainText('This lesson can wait until tomorrow.');
  await expect(page.getByTestId('today-next-lesson')).toHaveAttribute('data-optional', 'true');
  await expectOneActionOrDone(page, 'busy, reviews due');

  // After clearing the reviews the day is still busy: done, the lesson only as "Learn it anyway".
  await reviewAllGood(page);
  await page.goto('/');
  const done = page.getByTestId('today-done');
  await expect(done).toHaveAttribute('data-reason', 'busy');
  await expect(done.getByRole('heading', { level: 2 })).toHaveText('Reviews done — that was a full day');
  await expect(done).toContainText('a full day for your 15 minutes of study.');
  await expect(done).toContainText('is waiting for you tomorrow.');
  await expect(page.getByTestId('today-primary-action')).toHaveCount(0);
  await expectOneActionOrDone(page, 'busy, reviews cleared');
  // The learner can still choose to learn.
  await done.getByRole('link', { name: 'Learn it anyway' }).click();
  await expect(page).toHaveURL(`/learn/lesson/${LESSON_2}`);

  // With 20 minutes a day, the same morning (about 10–12 minutes) leaves room for a lesson.
  await page.goto('/settings');
  const studyTime = page.getByTestId('settings-study-time');
  await expect(studyTime.getByRole('button', { name: '15 min' })).toHaveAttribute('aria-pressed', 'true');
  await studyTime.getByRole('button', { name: '20 min' }).click();
  await expect(studyTime.getByRole('button', { name: '20 min' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => storedStudyMinutes(page)).toBe(20);
  await page.goto('/');
  await expect(page.getByTestId('today-done')).toHaveCount(0);
  await expect(page.getByTestId('today-primary-action')).toContainText('Start ');
  await expect(page.getByTestId('today-primary-action')).toHaveAttribute('href', `/learn/lesson/${LESSON_2}`);
});

// ── Daily study time: Settings, export and import ───────────────────────────────────────────

test('daily study time: every choice described, persists, survives export/import; an older backup imports as 15', async ({ page }, testInfo) => {
  await page.goto('/');
  await completeLesson(page, LESSON_1);
  await page.goto('/settings');
  const studyTime = page.getByTestId('settings-study-time');
  await expect(page.getByRole('group', { name: 'Daily study time' })).toBeVisible();
  const options = page.getByTestId('settings-study-time-options').getByRole('listitem');
  await expect(options).toHaveCount(3);
  await expect(options.nth(0)).toHaveAttribute('aria-current', 'true');
  // Durations from the course simulations (T062 report), phrased as approximate.
  await expect(options.nth(0)).toHaveText('15 min: reviews first, and a new lesson when they leave room. HSK 1 takes roughly 6–7 weeks; longer if you answer slowly.');
  await expect(options.nth(1)).toHaveText('20 min: a new lesson on most days. HSK 1 takes roughly 4 weeks; about 7 if you answer slowly.');
  await expect(options.nth(2)).toHaveText('30 min: a new lesson every day. HSK 1 takes roughly 4 weeks.');
  await studyTime.getByRole('button', { name: '30 min' }).click();
  await expect(options.nth(2)).toHaveAttribute('aria-current', 'true');
  await expect.poll(() => storedStudyMinutes(page)).toBe(30);
  await page.reload();
  await expect(page.getByTestId('settings-study-time').getByRole('button', { name: '30 min' })).toHaveAttribute('aria-pressed', 'true');

  // Export with 30; the file carries it.
  const download = page.waitForEvent('download');
  await page.getByTestId('settings-export').click();
  const path = `${testInfo.outputDir}/${(await download).suggestedFilename()}`;
  await (await download).saveAs(path);
  const file = JSON.parse(readFileSync(path, 'utf8')) as { formatVersion: number; data: { settings: Record<string, unknown> } };
  expect(file.formatVersion).toBe(1);
  expect(file.data.settings.dailyStudyMinutes).toBe(30);

  const restore = async (contents: unknown) => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByTestId('settings-import').click();
    await (await chooser).setFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(contents)) });
    await page.getByRole('dialog', { name: 'Replace your progress?' }).getByRole('button', { name: 'Replace progress' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Restored' })).toBeVisible();
  };

  // Change it, then restore the file: 30 again.
  await studyTime.getByRole('button', { name: '20 min' }).click();
  await expect.poll(() => storedStudyMinutes(page)).toBe(20);
  await restore(file);
  await expect(page.getByTestId('settings-study-time').getByRole('button', { name: '30 min' })).toHaveAttribute('aria-pressed', 'true');

  // A backup made before the setting existed: 15 minutes.
  const older = structuredClone(file);
  delete older.data.settings.dailyStudyMinutes;
  await restore(older);
  await expect(page.getByTestId('settings-study-time').getByRole('button', { name: '15 min' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.getByTestId('settings-study-time').getByRole('button', { name: '15 min' })).toHaveAttribute('aria-pressed', 'true');
});

// ── m-19: the daily limit on Today's lesson card ────────────────────────────────────────────

test('with the daily limit reached, the lesson card on Today says so while reviews are due, and the day is done once they are cleared', async ({ page }) => {
  await page.goto('/');
  await completeLesson(page, LESSON_1);
  await seedDay(page, { due: 3, newWordsToday: 10 });
  await page.goto('/');
  await expect(page.getByTestId('today-primary-action')).toHaveText('Start review');
  const lesson = page.getByTestId('today-next-lesson');
  await expect(lesson.getByTestId('today-limit-reached')).toHaveText(
    'You’ve reached today’s new-word limit (10 of 10). New words stick better with a night’s sleep in between.',
  );
  await expect(lesson).toHaveAttribute('data-optional', 'true');
  await expect(lesson.getByTestId('today-busy-day')).toHaveCount(0);
  await expectOneActionOrDone(page, 'limit reached, reviews due');
  // "Learn anyway" goes straight into the lesson: the learner has already been told.
  await lesson.getByRole('link', { name: 'Learn anyway' }).click();
  await expect(page).toHaveURL(`/learn/lesson/${LESSON_2}`);
  await page.getByRole('button', { name: 'Start lesson' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(`Word 1 of ${lessonWords(LESSON_2).length}`)).toBeVisible();

  await reviewAllGood(page);
  await page.goto('/');
  await expect(page.getByTestId('today-done')).toHaveAttribute('data-reason', 'limit');
  await expectOneActionOrDone(page, 'limit reached, reviews cleared');
});

// ── Every Today state, both languages ───────────────────────────────────────────────────────

for (const lang of ['en', 'vi'] as const) {
  test(`Today in every combination of due count, backlog, busy day and daily limit has one primary action or a done state (${lang})`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/');
    await completeLesson(page, LESSON_1);
    await updateSettings(page, { uiLanguage: lang });
    const seen = new Set<string>();
    // 20 due: normal. 40 due: backlog (> 30) and busy at the default pace (> 8 min).
    for (const due of [0, 20, 40]) {
      for (const newWordsToday of [0, 10]) {
        for (const gradedToday of [0, 40]) {
          await seedDay(page, { due, newWordsToday, gradedToday });
          await page.goto('/');
          const label = `${lang} due=${due} limit=${newWordsToday === 10} graded=${gradedToday}`;
          await expectOneActionOrDone(page, label);
          if (due > 0) {
            await expect(page.getByTestId('today-primary-action'), label).toHaveAttribute('href', '/review');
            await expect(page.getByTestId('today-due-count').first(), label).toHaveAttribute('data-count', String(due));
          }
          const done = page.getByTestId('today-done');
          const reason = (await done.count()) > 0 ? await done.getAttribute('data-reason') : null;
          seen.add(due > 0 ? 'review' : (reason ?? 'lesson'));
          // Reset the logs between combinations (the seed only adds).
          await page.evaluate(`new Promise((resolve) => { const o = indexedDB.open('echinesez'); o.onsuccess = () => { const db = o.result; const tx = db.transaction('reviewLogs', 'readwrite'); tx.objectStore('reviewLogs').clear(); tx.oncomplete = () => { db.close(); resolve(); }; }; })`);
        }
      }
    }
    expect([...seen].sort()).toEqual(['busy', 'lesson', 'limit', 'review']);
  });
}

// ── M-7: Lesson 15 never offers two options a learner could defend ─────────────────────────

test('the Lesson 15 quiz (爱, 喜欢 …) never offers two words that share a sense or a sound, re-asks included', async ({ page }) => {
  test.setTimeout(120_000);
  const ai = byHanzi('爱');
  const xihuan = byHanzi('喜欢');
  const lesson15 = hskLessons[14]!;
  expect(lesson15.wordIds).toEqual(expect.arrayContaining([ai.id, xihuan.id]));
  const pool = lessonWords(lesson15.id);
  const enOf = (w: ContentWord) => w.gloss.en.text.join('; ');
  // The comparison the app makes (core/ambiguity.ts › senseKey): case, spacing, end punctuation
  // and the English "to " folded.
  const senses = (w: ContentWord, l: 'en' | 'vi') =>
    new Set(
      w.gloss[l].text
        .flatMap((t) => t.split(/[;；]/))
        .map((t) => t.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim().replace(/[\s?!.。？！]+$/u, ''))
        .map((t) => (l === 'en' ? t.replace(/^to /, '') : t))
        .filter((t) => t !== ''),
    );
  const defensible = (a: ContentWord, b: ContentWord) =>
    a.pinyin.normalize('NFC').toLowerCase().replace(/[^\p{L}]/gu, '') === b.pinyin.normalize('NFC').toLowerCase().replace(/[^\p{L}]/gu, '') ||
    (['en', 'vi'] as const).some((l) => [...senses(a, l)].some((k) => senses(b, l).has(k)));
  // Content 2026.12.22-13 gives 爱 "to love" / "yêu" and 喜欢 "to like" / "thích": no shared sense
  // any more, so the app may offer them together; were a shared sense to return, they never are.
  const aiXihuanConfusable = defensible(ai, xihuan);
  let questions = 0;
  for (let run = 0; run < 3; run++) {
    await page.goto(`/learn/lesson/${lesson15.id}`);
    await page.getByTestId('lesson-start').click(); // 8 new words: within the daily limit
    for (let i = 0; i < pool.length; i++) await page.getByTestId('lesson-next').click();
    const summary = page.getByRole('heading', { level: 1, name: /complete/ });
    for (let n = 0; n < 60; n++) {
      const question = page.getByTestId('quiz-question');
      await expect(question.or(summary)).toBeVisible();
      if (await summary.isVisible()) break;
      questions++;
      const shown = await page.getByTestId('quiz-option').evaluateAll((els) =>
        els.map((el) => ({
          en: el.querySelector('[lang="en"]')?.textContent?.trim() ?? '',
          zh: el.querySelector('[lang="zh-Hans"]')?.textContent?.trim() ?? '',
        })),
      );
      const offered = shown.map((o) => words.find((w) => (o.zh !== '' && w.hanzi === o.zh) || (o.en !== '' && o.en.startsWith(enOf(w)) && o.en.length - enOf(w).length <= 2)) ?? null);
      const type = (await question.getAttribute('data-question-type'))!;
      if (type !== 'pinyin') {
        expect(offered.filter((w) => w !== null).length, JSON.stringify(shown)).toBe(shown.length);
        const ws = offered as ContentWord[];
        for (let i = 0; i < ws.length; i++) {
          for (let j = i + 1; j < ws.length; j++) {
            expect(defensible(ws[i]!, ws[j]!), `run ${run}, ${type}: ${ws[i]!.hanzi} / ${ws[j]!.hanzi}`).toBe(false);
          }
        }
        const hanzi = ws.map((w) => w.hanzi);
        if (aiXihuanConfusable) expect(hanzi.includes('爱') && hanzi.includes('喜欢'), `run ${run}, ${type}`).toBe(false);
      }
      const id = await question.getAttribute('data-question-id');
      const target = await questionTarget(page, type, pool);
      // The second run misses each first attempt once, so re-asked questions are checked too.
      const right = await correctIndex(page, type, target);
      const pick = run === 1 && n % 3 === 0 ? (right + 1) % shown.length : right;
      await page.getByTestId('quiz-option').nth(pick).click();
      const cont = page.getByTestId('session-feedback').getByRole('button', { name: /Continue/ });
      if (pick !== right) {
        await expect(cont).toBeEnabled();
        await cont.click();
      } else if (await cont.isVisible()) await cont.click();
      await expect(page.locator(`[data-testid="quiz-question"][data-question-id="${id}"]`)).toHaveCount(0);
    }
    await expect(summary).toBeVisible();
  }
  expect(questions).toBeGreaterThan(pool.length * 2 * 3 - 1);
});
