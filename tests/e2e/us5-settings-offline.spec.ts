// US5 — personalise, protect and install (quickstart.md "US5", T051).
//
//   1. Gloss language Vietnamese only: lesson and review screens show no English gloss.
//   2. Interface language Vietnamese: navigation and buttons change, progress intact.
//   3. Hide pinyin: review cards hide pinyin until revealed.
//   4. Export → clear all site data → import: Today, settings and the whole schedule match.
//   5. Corrupted / foreign files are rejected with a plain message and nothing changes.
//   6. Production build: load once online, go offline, reload; deep link, lesson step, audio
//      and stroke data still work (served by the service worker).
//   7. Credits lists every source in credits.json with its licence, reached from Settings.
//
// Progress worth exporting is made through the real UI: lesson 1 is completed the way
// us1-daily-loop.spec.ts does it (the quiz helper below is the same approach, trimmed).
// Time is Playwright's clock, so "the next day" is a fastForward away.

import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

interface Gloss {
  text: string[];
  provenance: string;
}
interface ContentWord {
  id: string;
  hanzi: string;
  pinyin: string;
  audio: string | null;
  gloss: { en: Gloss; vi: Gloss };
  examples: { zh: string; en: string | null; vi: string | null }[];
}
interface ContentLesson {
  id: string;
  wordIds: string[];
}
interface Source {
  id: string;
  name: string;
  url: string | null;
  license: string;
  licenseUrl: string;
  attribution: string;
  usedFor: { en: string; vi: string };
  modified: boolean;
}

const readJson = <T,>(path: string): T => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as T;
const words = readJson<{ words: ContentWord[] }>('../../src/content/words.json').words;
const lessons = readJson<{ lessons: ContentLesson[] }>('../../src/content/lessons.json').lessons;
const sources = readJson<{ sources: Source[] }>('../../src/content/credits.json').sources;
const wordById = new Map(words.map((w) => [w.id, w]));
const lessonWords = (id: string) => lessons.find((l) => l.id === id)!.wordIds.map((w) => wordById.get(w)!);

const LESSON_1 = 'l-01';
const L1_WORDS = lessonWords(LESSON_1);

/** 09:00 on Tuesday 22 December 2026 in Ho Chi Minh City. */
const START = new Date('2026-12-22T09:00:00+07:00');

test.use({ timezoneId: 'Asia/Ho_Chi_Minh', locale: 'en-GB' });

const RECORD_AUDIO = `
  window.__plays = [];
  window.__audioReady = [];
  window.__audioErrors = [];
  const original = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function play() {
    const src = this.currentSrc || this.src;
    window.__plays.push({ src, rate: this.playbackRate });
    this.addEventListener('canplay', () => window.__audioReady.push(src), { once: true });
    this.addEventListener('error', () => window.__audioErrors.push(src), { once: true });
    return original.call(this);
  };
`;

// ── Helpers ─────────────────────────────────────────────────────────────────────────────────

const pathOf = (src: string) => decodeURIComponent(new URL(src, 'http://x').pathname);

async function plays(page: Page): Promise<{ src: string; rate: number }[]> {
  const raw: { src: string; rate: number }[] = await page.evaluate('window.__plays.slice()');
  return raw.map((p) => ({ src: pathOf(p.src), rate: p.rate }));
}

async function promptHanzi(page: Page, testId: string): Promise<string> {
  const chars = await page
    .getByTestId(testId)
    .getByRole('img')
    .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
  return chars.join('');
}

/** Which word a quiz question asks about (prompt hanzi, prompt gloss or the recording played). */
async function questionTarget(page: Page, type: string, pool: readonly ContentWord[]): Promise<ContentWord> {
  const prompt = page.getByTestId('quiz-prompt');
  if (type === 'meaning' || type === 'pinyin') {
    const hanzi = await promptHanzi(page, 'quiz-prompt');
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
  const before = (await plays(page)).length;
  await prompt.getByTestId('audio-play').click();
  await expect.poll(async () => (await plays(page)).length).toBeGreaterThan(before);
  const last = (await plays(page)).at(-1)!.src;
  const word = pool.find((w) => w.audio === last);
  if (!word) throw new Error(`No lesson word for recording ${last}`);
  return word;
}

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

/** Complete lesson 1 through the real UI (English interface, both gloss languages) and return to Today. */
async function completeLesson1(page: Page) {
  await page.goto(`/learn/lesson/${LESSON_1}`);
  await page.getByRole('button', { name: 'Start lesson' }).click();
  for (let i = 0; i < L1_WORDS.length; i++) {
    await expect(page.getByText(`Word ${i + 1} of ${L1_WORDS.length}`)).toBeVisible();
    await page.getByTestId('lesson-next').click();
  }
  const summary = page.getByRole('heading', { level: 1, name: /complete/ });
  for (let n = 0; n < 60; n++) {
    const question = page.getByTestId('quiz-question');
    await expect(question.or(summary)).toBeVisible();
    if (await summary.isVisible()) break;
    const type = (await question.getAttribute('data-question-type'))!;
    const id = await question.getAttribute('data-question-id');
    const word = await questionTarget(page, type, L1_WORDS);
    await page.getByTestId('quiz-option').nth(await correctIndex(page, type, word)).click();
    await expect(page.getByTestId('quiz-feedback')).toBeVisible();
    await expect(page.locator(`[data-testid="quiz-question"][data-question-id="${id}"]`)).toHaveCount(0);
  }
  await expect(summary).toBeVisible();
  await page.getByRole('link', { name: 'Back to Today' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByTestId('today-streak')).toContainText('1-day streak');
}

/** Every record in the app's IndexedDB, store by store (keys included), for exact comparison. */
async function dumpDatabase(page: Page): Promise<Record<string, unknown[]>> {
  return page.evaluate(`new Promise((resolve, reject) => {
    const open = indexedDB.open('echinesez');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const names = Array.from(db.objectStoreNames).sort();
      const tx = db.transaction(names, 'readonly');
      const out = {};
      for (const name of names) {
        const store = tx.objectStore(name);
        const keys = store.getAllKeys();
        const values = store.getAll();
        values.onsuccess = () => { out[name] = keys.result.map((k, i) => [k, values.result[i]]); };
      }
      tx.oncomplete = () => { db.close(); resolve(out); };
      tx.onerror = () => reject(tx.error);
    };
  })`);
}

/** The settings record as stored on the device. */
async function storedSettings(page: Page): Promise<Record<string, unknown>> {
  const db = await dumpDatabase(page);
  return (db['settings']?.[0] as [string, Record<string, unknown>] | undefined)?.[1] ?? {};
}

/** Text of every element marked lang="en", ignoring the ≈ machine-translation markers. */
async function englishTexts(page: Page, testId: string): Promise<string[]> {
  const texts = await page
    .getByTestId(testId)
    .locator('[lang="en"]')
    // An example sentence with no Vietnamese translation shows its English one, tagged EN
    // (ui-routes.md); that fallback is checked separately.
    .evaluateAll((els) => els.filter((e) => !e.closest('[data-testid="example-translation-fallback"]')).map((e) => (e.textContent ?? '').replace(/≈/g, '').trim()));
  return texts.filter((t) => t !== '');
}

const nav = (page: Page) => page.getByRole('navigation', { name: /Primary|Điều hướng chính/ });

async function openSettings(page: Page) {
  await nav(page).getByRole('link', { name: /^(Settings|Cài đặt)$/ }).click();
  await expect(page).toHaveURL('/settings');
}

const segment = (page: Page, testId: string, name: string) =>
  page.getByTestId(testId).getByRole('button', { name, exact: true });

/** Clear every kind of site data for the app's origin (IndexedDB, caches, service worker…). */
async function clearSiteData(page: Page) {
  const origin = new URL(page.url()).origin;
  await page.goto('about:blank');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' });
  await cdp.detach();
}

/** Export through Settings; the file has the contract's name for the learner's local day. */
async function exportBackup(page: Page, dir: string, day: string): Promise<string> {
  const download = page.waitForEvent('download');
  await page.getByTestId('settings-export').click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`echinesez-backup-${day}.json`);
  const path = `${dir}/${file.suggestedFilename()}`;
  await file.saveAs(path);
  return path;
}

async function chooseImportFile(page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('settings-import').click();
  await (await chooser).setFiles(file);
}

// ── 1–3: settings take effect on real screens ───────────────────────────────────────────────

test.describe('settings', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(RECORD_AUDIO);
    await page.clock.install({ time: START });
  });

  test('gloss language, hidden pinyin and interface language apply immediately and persist', async ({ page }) => {
    await completeLesson1(page);

    // The settings screen, grouped as designed, h1 matching its navigation label.
    await openSettings(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
    for (const group of ['Language', 'Study', 'Your data']) {
      await expect(page.getByRole('heading', { level: 2, name: group })).toBeVisible();
    }
    await expect(segment(page, 'settings-gloss-language', 'Both')).toHaveAttribute('aria-pressed', 'true');

    // 1. Vietnamese meanings only; survives a reload.
    await segment(page, 'settings-gloss-language', 'Vietnamese').click();
    await expect(segment(page, 'settings-gloss-language', 'Vietnamese')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await storedSettings(page))['glossLanguages']).toEqual(['vi']);
    await page.reload();
    await expect(segment(page, 'settings-gloss-language', 'Vietnamese')).toHaveAttribute('aria-pressed', 'true');

    // A lesson word card shows the Vietnamese gloss and no English one.
    await page.goto(`/learn/lesson/${LESSON_1}`);
    await page.getByRole('button', { name: 'Start lesson' }).click();
    const first = L1_WORDS[0]!;
    const card = page.getByRole('article');
    await expect(card.locator('[lang="vi"]').first()).toContainText(first.gloss.vi.text[0]!);
    await card.evaluate((el) => el.setAttribute('data-testid', 'us5-card'));
    expect(await englishTexts(page, 'us5-card')).toEqual([]);
    const example = first.examples[0];
    const fallback = card.getByTestId('example-translation-fallback');
    if (example && example.vi == null && example.en != null) {
      await expect(fallback.locator('[lang="en"]')).toContainText(example.en);
      await expect(fallback).toContainText(/EN/i);
    } else {
      await expect(fallback).toHaveCount(0);
    }
    // Lesson cards always show pinyin, whatever the setting.
    await page.getByRole('button', { name: 'Exit lesson' }).click();
    await expect(page).toHaveURL('/');

    // 3. Hide pinyin.
    await openSettings(page);
    const pinyinSwitch = page.getByRole('switch', { name: 'Show pinyin' });
    await expect(pinyinSwitch).toHaveAttribute('aria-checked', 'true');
    await pinyinSwitch.click();
    await expect(pinyinSwitch).toHaveAttribute('aria-checked', 'false');

    // Next day: review cards hide pinyin until revealed, and show Vietnamese meanings only.
    await page.clock.fastForward('24:00:00');
    await page.goto('/review');
    const reviewCard = page.getByTestId('review-card');
    await expect(reviewCard).toHaveAttribute('data-direction', 'recognition');
    await expect(reviewCard.getByRole('button', { name: 'Show pinyin' })).toBeVisible();
    await expect(page.getByTestId('review-prompt').locator('[lang="zh-Latn-pinyin"]')).toHaveCount(0);
    const hanzi = await promptHanzi(page, 'review-prompt');
    const word = L1_WORDS.find((w) => w.hanzi === hanzi)!;
    // Tapping "Show pinyin" reveals it in place.
    await reviewCard.getByRole('button', { name: 'Show pinyin' }).click();
    await expect(page.getByTestId('review-prompt').locator('[lang="zh-Latn-pinyin"]').first()).toBeVisible();
    await page.getByTestId('review-reveal').click();
    await expect(reviewCard.locator('[lang="vi"]').first()).toContainText(word.gloss.vi.text[0]!);
    expect(await englishTexts(page, 'review-card')).toEqual([]);
    // The next card starts hidden again.
    await page.getByTestId('review-grade-3').click();
    await expect(page.getByTestId('review-prompt')).not.toHaveText(new RegExp(hanzi));
    await expect(page.getByTestId('review-prompt').locator('[lang="zh-Latn-pinyin"]')).toHaveCount(0);
    await expect(reviewCard.getByRole('button', { name: 'Show pinyin' })).toBeVisible();
    await page.getByRole('button', { name: 'End review (grades so far are saved)' }).click();
    await expect(page).toHaveURL('/');
    const dueBefore = await page.getByTestId('today-due-count').getAttribute('data-count');
    const dbBefore = await dumpDatabase(page);

    // 2. Interface language: the screen switches at once, no reload, nothing lost.
    await openSettings(page);
    // A marker that only survives if the page is not reloaded.
    await page.evaluate('window.__noReload = true');
    await segment(page, 'settings-ui-language', 'Tiếng Việt').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Cài đặt' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
    await expect(nav(page).getByRole('link', { name: 'Hôm nay', exact: true })).toBeVisible();
    await expect(page.getByTestId('settings-export')).toHaveText('Lưu tiến độ ra tệp');
    await expect(page.getByTestId('settings-import')).toHaveText('Khôi phục từ tệp');
    expect(await page.evaluate('window.__noReload')).toBe(true);
    await nav(page).getByRole('link', { name: 'Hôm nay', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: /^Hôm nay, / })).toBeVisible();
    await expect(page.getByTestId('today-due-count')).toHaveAttribute('data-count', dueBefore!);
    await expect(page.getByTestId('today-primary-action')).toHaveText('Bắt đầu ôn tập');
    const dbAfter = await dumpDatabase(page);
    // Only the settings record changed.
    expect({ ...dbAfter, settings: null }).toEqual({ ...dbBefore, settings: null });

    // And it persists.
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: /^Hôm nay, / })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  });

  test('study settings stay within their ranges, persist, and audio speed can be heard', async ({ page }) => {
    await page.goto('/settings');
    const perDay = page.getByRole('group', { name: 'New words per day' });
    const perSession = page.getByRole('group', { name: 'Reviews per session' });
    await expect(perDay.locator('output')).toHaveText('10');
    await expect(perSession.locator('output')).toHaveText('30');

    // Quick taps are not lost: four fast taps, four fewer words.
    const fewerWords = perDay.getByRole('button', { name: 'Fewer new words per day' });
    for (let i = 0; i < 4; i++) await fewerWords.click();
    await expect(perDay.locator('output')).toHaveText(String(L1_WORDS.length));

    // Lower bound: the minus button stops at the minimum.
    const fewer = perSession.getByRole('button', { name: 'Fewer reviews per session' });
    while (await fewer.isEnabled()) await fewer.click();
    await expect(perSession.locator('output')).toHaveText('10');
    await expect(fewer).toBeDisabled();

    // Audio speed: choose 0.75×, then the sample plays at that rate.
    await segment(page, 'settings-audio-rate', '0.75×').click();
    await expect(segment(page, 'settings-audio-rate', '0.75×')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('settings-audio-sample').click();
    await expect.poll(async () => (await plays(page)).at(-1)?.rate).toBe(0.75);

    await expect
      .poll(async () => {
        const s = await storedSettings(page);
        return [s['dailyNewWords'], s['sessionSize'], s['audioRate']];
      })
      .toEqual([L1_WORDS.length, 10, 0.75]);
    await page.reload();
    await expect(perDay.locator('output')).toHaveText(String(L1_WORDS.length));
    await expect(perSession.locator('output')).toHaveText('10');
    await expect(segment(page, 'settings-audio-rate', '0.75×')).toHaveAttribute('aria-pressed', 'true');

    // The daily limit is what Today goes by: one lesson of that many words reaches it.
    await completeLesson1(page);
    await expect(page.getByRole('heading', { name: 'Done for today' })).toBeVisible();
    await expect(page.getByText(`Your daily limit is ${L1_WORDS.length}.`, { exact: false })).toBeVisible();
  });
});

// ── 4–5: backup and restore ─────────────────────────────────────────────────────────────────

test.describe('backup', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(RECORD_AUDIO);
    await page.clock.install({ time: START });
  });

  test('export → clear site data → import restores Today, settings and schedule exactly', async ({ page }, testInfo) => {
    await completeLesson1(page);

    // Before the first backup the screen encourages one.
    await openSettings(page);
    await expect(page.getByText('Not saved to a file yet.')).toBeVisible();
    await expect(page.getByTestId('settings-backup-nudge')).toBeVisible();

    // Personalise everything, including the interface language.
    await segment(page, 'settings-gloss-language', 'Vietnamese').click();
    await page.getByRole('group', { name: 'New words per day' }).getByRole('button', { name: 'Fewer new words per day' }).click();
    await page.getByRole('switch', { name: 'Show pinyin' }).click();
    await segment(page, 'settings-audio-rate', '1.25×').click();
    await segment(page, 'settings-study-time', '30 min').click();
    await segment(page, 'settings-ui-language', 'Tiếng Việt').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Cài đặt' })).toBeVisible();

    // Next day, so Today has a schedule worth checking.
    await page.clock.fastForward('24:00:00');
    await page.goto('/');
    await expect(page.getByTestId('today-due-count')).toHaveAttribute('data-count', String(L1_WORDS.length));

    // Export: one file, the contract's name; the screen records when.
    await openSettings(page);
    const file = await exportBackup(page, testInfo.outputDir, '2026-12-23');
    await expect(page.getByTestId('settings-last-export')).toHaveText('Lần lưu gần nhất: hôm nay');
    await expect(page.getByTestId('settings-backup-nudge')).toHaveCount(0);
    const contents = JSON.parse(readFileSync(file, 'utf8')) as { format: string; data: { cards: unknown[] } };
    expect(contents.format).toBe('echinesez-backup');
    expect(contents.data.cards.length).toBe(L1_WORDS.length);

    await page.goto('/');
    const todayBefore = {
      due: await page.getByTestId('today-due-count').getAttribute('data-count'),
      streak: (await page.getByTestId('today-streak').textContent())!,
      action: (await page.getByTestId('today-primary-action').textContent())!,
    };
    const before = await dumpDatabase(page);

    // Clear all site data: a fresh install in English with nothing learned.
    await clearSiteData(page);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByTestId('today-streak')).toContainText('Welcome');
    await page.getByRole('link', { name: 'Restore from a backup file' }).click();
    await expect(page).toHaveURL('/settings');

    // Import: nothing to replace, so no confirmation; the app switches to the imported language.
    await chooseImportFile(page, file);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'Đã khôi phục' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Cài đặt' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
    await expect(segment(page, 'settings-gloss-language', 'Tiếng Việt')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('switch', { name: 'Hiện pinyin' })).toHaveAttribute('aria-checked', 'false');
    await expect(segment(page, 'settings-audio-rate', '1.25×')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('group', { name: 'Số từ mới mỗi ngày' }).locator('output')).toHaveText('9');
    await expect(segment(page, 'settings-study-time', '30 phút')).toHaveAttribute('aria-pressed', 'true');

    // Every record is back exactly, and Today shows the same schedule and streak.
    expect(await dumpDatabase(page)).toEqual(before);
    await nav(page).getByRole('link', { name: 'Hôm nay', exact: true }).click();
    await expect(page.getByTestId('today-due-count')).toHaveAttribute('data-count', todayBefore.due!);
    await expect(page.getByTestId('today-streak')).toHaveText(todayBefore.streak);
    await expect(page.getByTestId('today-primary-action')).toHaveText(todayBefore.action);
    await page.reload();
    await expect(page.getByTestId('today-due-count')).toHaveAttribute('data-count', todayBefore.due!);
  });

  test('importing over progress asks first; damaged and foreign files are rejected and change nothing', async ({ page }, testInfo) => {
    await completeLesson1(page);
    await openSettings(page);
    const file = await exportBackup(page, testInfo.outputDir, '2026-12-22');
    await expect(page.getByTestId('settings-last-export')).toHaveText('Last saved: today');

    // Change something the backup would undo.
    const perDay = page.getByRole('group', { name: 'New words per day' });
    await perDay.getByRole('button', { name: 'More new words per day' }).click();
    await expect(perDay.locator('output')).toHaveText('11');

    // Confirmation: says it replaces; the safe action has focus; Cancel changes nothing.
    await chooseImportFile(page, file);
    const confirm = page.getByRole('dialog', { name: 'Replace your progress?' });
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText('replaces everything on this device');
    await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await expect(confirm).toHaveCount(0);
    await expect(perDay.locator('output')).toHaveText('11');

    // Confirm: replaced.
    await chooseImportFile(page, file);
    await page.getByRole('dialog', { name: 'Replace your progress?' }).getByRole('button', { name: 'Replace progress' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Restored' })).toBeVisible();
    await expect(perDay.locator('output')).toHaveText('10');

    // Rejections: each kind has its own plain message; nothing changes; no confirmation first.
    const valid = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown> & { data: { cards: Record<string, unknown>[] } };
    const json = (value: unknown) => Buffer.from(JSON.stringify(value));
    const damagedCard = structuredClone(valid);
    damagedCard.data.cards[0]!['due'] = 'not a date';
    const cases: { name: string; buffer: Buffer; mimeType: string; message: RegExp }[] = [
      { name: 'cut-off.json', mimeType: 'application/json', buffer: Buffer.from(readFileSync(file, 'utf8').slice(0, 200)), message: /isn’t a backup file|damaged/ },
      { name: 'other.json', mimeType: 'application/json', buffer: json({ hello: 'world' }), message: /not an EChineseZ backup/ },
      { name: 'future.json', mimeType: 'application/json', buffer: json({ ...valid, formatVersion: 99 }), message: /newer version of EChineseZ/ },
      { name: 'damaged.json', mimeType: 'application/json', buffer: json(damagedCard), message: /damaged/ },
      { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), message: /isn’t a backup file/ },
    ];
    const before = await dumpDatabase(page);
    for (const c of cases) {
      await chooseImportFile(page, { name: c.name, mimeType: c.mimeType, buffer: c.buffer });
      const error = page.getByRole('dialog', { name: 'This file can’t be restored' });
      await expect(error, c.name).toBeVisible();
      await expect(error, c.name).toContainText(c.message);
      await expect(error, c.name).toContainText('Your progress hasn’t changed.');
      await error.getByRole('button', { name: 'OK' }).click();
      await expect(error).toHaveCount(0);
      expect(await dumpDatabase(page), c.name).toEqual(before);
    }
    await expect(perDay.locator('output')).toHaveText('10');
  });
});

// ── 6: offline ──────────────────────────────────────────────────────────────────────────────

test('offline after one online visit: deep links, a lesson step, audio and stroke data work', async ({ page, context }) => {
  await page.addInitScript(RECORD_AUDIO);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: /^Today, / })).toBeVisible();

  // The service worker installs (precaching everything) after load; the app says when it's ready.
  await expect
    .poll(() => page.evaluate('navigator.serviceWorker.ready.then((reg) => reg.active && reg.active.state)'), { timeout: 20_000 })
    .toBe('activated');
  await page.goto('/settings');
  await expect(page.getByTestId('settings-offline')).toHaveText('Ready to use offline');

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();

  // A deep link straight into a lesson, then a step through it with audio.
  await page.goto(`/learn/lesson/${LESSON_1}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Lesson 1: Hello!' })).toBeVisible();
  await page.getByRole('button', { name: 'Start lesson' }).click();
  const first = L1_WORDS[0]!;
  await expect(page.getByText(`Word 1 of ${L1_WORDS.length}`)).toBeVisible();
  await page.getByRole('article').getByTestId('audio-play').first().click();
  await expect.poll(async () => (await plays(page)).map((p) => p.src)).toContain(first.audio);
  await expect
    .poll(async () => ((await page.evaluate('window.__audioReady.slice()')) as string[]).map(pathOf))
    .toContain(first.audio);
  expect(await page.evaluate('window.__audioErrors.length')).toBe(0);
  await page.getByTestId('lesson-next').click();
  await expect(page.getByText(`Word 2 of ${L1_WORDS.length}`)).toBeVisible();

  // Audio (also as the range request Safari makes for media) and stroke data come from the cache.
  const served = await page.evaluate(
    async ({ audio, char }) => {
      const whole = await fetch(audio);
      const range = await fetch(audio, { headers: { Range: 'bytes=0-1' } });
      const strokes = await fetch(`/hanzi/${encodeURIComponent(char)}.json`);
      const data = (await strokes.json()) as { strokes?: unknown[] };
      return {
        audio: whole.status,
        audioType: whole.headers.get('content-type'),
        audioBytes: (await whole.arrayBuffer()).byteLength,
        range: range.status,
        rangeBytes: (await range.arrayBuffer()).byteLength,
        contentRange: range.headers.get('content-range'),
        strokes: strokes.status,
        strokeCount: data.strokes?.length ?? 0,
      };
    },
    { audio: first.audio!, char: first.hanzi[0]! },
  );
  expect(served.audio).toBe(200);
  expect(served.audioType).toContain('audio/');
  expect(served.audioBytes).toBeGreaterThan(1000);
  expect(served.range).toBe(206);
  expect(served.rangeBytes).toBe(2);
  expect(served.contentRange).toMatch(new RegExp(`^bytes 0-1/${served.audioBytes}$`));
  expect(served.strokes).toBe(200);
  expect(served.strokeCount).toBeGreaterThan(0);

  // Other deep links keep working offline.
  await page.goto('/credits');
  await expect(page.getByRole('heading', { level: 1, name: 'Credits and licences' })).toBeVisible();
  await page.goto('/no/such/page');
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  await context.setOffline(false);
});

// ── 7: credits ──────────────────────────────────────────────────────────────────────────────

test('credits list every source with its licence and attribution, in the interface language', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('link', { name: 'Credits and licences' }).click();
  await expect(page).toHaveURL('/credits');
  await expect(page.getByRole('heading', { level: 1, name: 'Credits and licences' })).toBeVisible();

  const list = page.getByRole('list', { name: 'Sources' });
  await expect(list.getByRole('listitem')).toHaveCount(sources.length);
  for (const source of sources) {
    const item = list.getByRole('listitem').filter({ has: page.getByRole('heading', { name: source.name, exact: true }) });
    await expect(item, source.id).toHaveCount(1);
    await expect(item).toContainText(source.usedFor.en);
    await expect(item).toContainText(source.attribution);
    const licence = item.getByRole('link', { name: new RegExp(`^${source.license.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) });
    await expect(licence).toHaveAttribute('href', source.licenseUrl);
    await expect(licence).toHaveAttribute('target', '_blank');
    await expect(licence).toHaveAttribute('rel', /noopener/);
    if (source.url) {
      const home = item.locator(`a[href="${source.url}"]`);
      await expect(home).toHaveCount(1);
      await expect(home).toHaveAttribute('rel', /noopener/);
    }
    if (source.modified) await expect(item).toContainText('Adapted');
  }

  // The provenance markers the learner sees, explained plainly.
  await expect(page.getByRole('heading', { name: 'Machine-translated meanings' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Written by the EChineseZ team' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Machine-translated' }).first()).toBeVisible();

  // Back to Settings; Vietnamese interface shows what each source is used for in Vietnamese.
  await page.getByRole('link', { name: 'Settings' }).first().click();
  await expect(page).toHaveURL('/settings');
  await segment(page, 'settings-ui-language', 'Tiếng Việt').click();
  await page.getByRole('link', { name: 'Nguồn dữ liệu và giấy phép' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Nguồn dữ liệu và giấy phép' })).toBeVisible();
  for (const source of sources) await expect(page.getByText(source.usedFor.vi, { exact: false }).first()).toBeVisible();

  // Also reached from Today's first-run footer and from the Learn path.
  await page.goto('/');
  await page.getByRole('link', { name: 'Nguồn từ vựng và âm thanh' }).click();
  await expect(page).toHaveURL('/credits');
  await page.goto('/learn');
  await page.getByRole('link', { name: 'Nguồn dữ liệu và giấy phép' }).click();
  await expect(page).toHaveURL('/credits');
});
