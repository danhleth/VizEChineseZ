// Accessibility checks that are cheap and robust to automate (T056; design.md §7, §9; FR-030,
// SC-009). No axe: the rules are written out here.
//
//   - every route: exactly one h1; every button and link has an accessible name (icon-only
//     controls included); Chinese text sits inside a zh lang; no sideways scrolling at 360 px,
//     also with text at 200 %;
//   - in Vietnamese, no English interface string shows on the main screens;
//   - keyboard only: one lesson question and one review card from start to finish, with focus
//     moved sensibly at every step and a visible focus ring; Esc ends a session;
//   - after a navigation, focus is on the new screen's heading.
//
// The quiz is randomised; as in us1-daily-loop.spec.ts the helpers read each question and find
// the right option from the course content.

import { readdirSync, readFileSync } from 'node:fs';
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
  wordIds: string[];
}

const words: ContentWord[] = JSON.parse(readFileSync(new URL('../../src/content/words.json', import.meta.url), 'utf8')).words;
const lessons: ContentLesson[] = JSON.parse(readFileSync(new URL('../../src/content/lessons.json', import.meta.url), 'utf8')).lessons;
const wordById = new Map(words.map((w) => [w.id, w]));
const lessonWords = (id: string) => lessons.find((l) => l.id === id)!.wordIds.map((w) => wordById.get(w)!);
const LESSON_1 = 'l-01';

/** Every route of contracts/ui-routes.md, with a real id where it takes one. */
const ROUTES = [
  '/',
  '/learn',
  `/learn/lesson/${LESSON_1}`,
  '/review',
  '/learn/foundation/u-tones',
  '/learn/foundation/u-initials-1',
  '/learn/foundation/u-finals-3',
  '/learn/foundation/u-tone-drill',
  '/learn/foundation/u-tone-drill/drill',
  '/learn/foundation/u-syllable-drill/drill',
  `/character/${encodeURIComponent('你')}`,
  '/words',
  `/words?q=${encodeURIComponent('ni hao')}`,
  `/words/${encodeURIComponent('w-你')}`,
  '/progress',
  '/settings',
  '/credits',
  '/no/such/page',
];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(`
    window.__plays = [];
    const original = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function play() {
      window.__plays.push(this.currentSrc || this.src);
      return original.call(this);
    };
  `);
});

// ── Helpers ─────────────────────────────────────────────────────────────────────────────────

async function plays(page: Page): Promise<string[]> {
  const raw: string[] = await page.evaluate('window.__plays.slice()');
  return raw.map((src) => decodeURIComponent(new URL(src, 'http://x').pathname));
}

async function setSettings(page: Page, patch: Record<string, unknown>) {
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

/** Problems on the current screen: h1 count, unnamed controls, Chinese outside a zh lang.
 *  (A string script: the e2e type-check has no DOM types, as in the other specs.) */
const SCREEN_PROBLEMS = `(() => {
    const problems = [];
    const visible = (el) => {
      const s = getComputedStyle(el);
      return s.display !== 'none' && s.visibility !== 'hidden' && el.getClientRects().length > 0;
    };
    const h1s = [...document.querySelectorAll('h1')].filter((h) => h.closest('[hidden]') === null);
    if (h1s.length !== 1) problems.push(\`\${h1s.length} h1 elements\`);

    /** Text a screen reader would use as the name: aria-label, labelledby, or non-hidden text. */
    const nameOf = (el) => {
      const label = el.getAttribute('aria-label');
      if (label?.trim()) return label.trim();
      const by = el.getAttribute('aria-labelledby');
      if (by) return by.split(/\\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
      const text = (node) => {
        if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
        if (!(node instanceof Element) || node.getAttribute('aria-hidden') === 'true') return '';
        if (node.getAttribute('role') === 'img' && node.getAttribute('aria-label')) return node.getAttribute('aria-label');
        return [...node.childNodes].map(text).join('');
      };
      return text(el).trim() || (el.getAttribute('title') ?? '').trim();
    };
    for (const el of document.querySelectorAll('button, a[href], [role="button"], [role="link"], input:not([type="hidden"]), select, textarea')) {
      if (!visible(el) || el.closest('[aria-hidden="true"]')) continue;
      const isField = el.matches('input, select, textarea');
      const name = isField
        ? (el.getAttribute('aria-label') ?? (el.id && document.querySelector(\`label[for="\${el.id}"]\`)?.textContent) ?? el.closest('label')?.textContent ?? '').trim()
        : nameOf(el);
      if (!name) problems.push(\`no accessible name: \${el.outerHTML.slice(0, 140)}\`);
    }
    for (const el of document.querySelectorAll('[role="img"]')) {
      if (visible(el) && !nameOf(el)) problems.push(\`image without a name: \${el.outerHTML.slice(0, 140)}\`);
    }
    // Chinese characters must be inside lang="zh…" so they are read with a Chinese voice.
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const parent = n.parentElement;
      if (!parent || !/\\p{Script=Han}/u.test(n.textContent ?? '') || parent.closest('[aria-hidden="true"]')) continue;
      const lang = parent.closest('[lang]')?.getAttribute('lang') ?? '';
      if (!lang.startsWith('zh') && visible(parent)) problems.push(\`Chinese outside a zh lang: “\${n.textContent.trim().slice(0, 30)}” (lang=\${lang})\`);
    }
    if (document.documentElement.scrollWidth > window.innerWidth + 1) problems.push(\`scrolls sideways: \${document.documentElement.scrollWidth}px wide\`);
    return problems;
  })()`;

async function screenProblems(page: Page): Promise<string[]> {
  return page.evaluate(SCREEN_PROBLEMS);
}

async function openRoute(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('h1').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
}

/** Description of the focused element, for readable failures. */
async function focused(page: Page): Promise<string> {
  return page.evaluate(`(() => {
    const a = document.activeElement;
    if (!a || a === document.body) return 'body';
    return a.tagName.toLowerCase() + ' ' + (a.getAttribute('aria-label') ?? a.textContent ?? '').trim().slice(0, 60);
  })()`);
}

async function expectVisibleFocusRing(page: Page) {
  const ring: { style: string; width: number } | null = await page.evaluate(`(() => {
    const a = document.activeElement;
    if (!a || a === document.body) return null;
    const s = getComputedStyle(a);
    return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
  })()`);
  expect(ring, 'something is focused').not.toBeNull();
  expect(ring!.style).not.toBe('none');
  expect(ring!.width).toBeGreaterThanOrEqual(2);
}

/** Tab until `predicate` holds for the focused element (at most `max` presses). */
async function tabTo(page: Page, matches: (desc: string) => boolean, max = 25): Promise<void> {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    if (matches(await focused(page))) return;
  }
  throw new Error(`Tab never reached the control; last focus: ${await focused(page)}`);
}

/** The word a lesson quiz question asks about (see us1-daily-loop.spec.ts). */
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

/** Lesson 1 from intro to summary by mouse, every question answered right. */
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
    // Under reduced motion a correct answer waits for Continue.
    const cont = page.getByTestId('quiz-feedback').getByRole('button', { name: /Continue/ });
    if (await cont.isVisible()) await cont.click();
    await expect(page.locator(`[data-testid="quiz-question"][data-question-id="${id}"]`)).toHaveCount(0);
  }
  await expect(summary).toBeVisible();
}

// ── Every screen ────────────────────────────────────────────────────────────────────────────

test('every route: one h1, every control named, Chinese tagged, no sideways scrolling', async ({ page }) => {
  test.slow();
  for (const path of ROUTES) {
    await openRoute(page, path);
    expect(await screenProblems(page), path).toEqual([]);
  }
});

test('at 360 px with text at 200 %, no screen scrolls sideways or loses its controls', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ROUTES) {
    await openRoute(page, path);
    await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    // Every control still has room: none is squeezed to nothing or pushed off the side.
    const overflow: { wide: number; lost: number } = await page.evaluate(`(() => {
      const wide = document.documentElement.scrollWidth - window.innerWidth;
      const lost = [...document.querySelectorAll('button, a[href], input')]
        .filter((el) => getComputedStyle(el).visibility !== 'hidden' && el.getClientRects().length > 0)
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width < 1 || r.right > window.innerWidth + 1 || r.left < -1).length;
      return { wide, lost };
    })()`);
    expect(overflow, path).toEqual({ wide: expect.any(Number), lost: 0 });
    expect(overflow.wide, `${path} scrolls sideways`).toBeLessThanOrEqual(1);
  }
});

test('in Vietnamese, the main screens show no English interface text', async ({ page }) => {
  test.slow();
  // Every English catalogue string that differs from its Vietnamese counterpart.
  const flatten = (o: unknown, p = ''): [string, string][] =>
    typeof o === 'string' ? [[p, o]] : Object.entries(o as object).flatMap(([k, v]) => flatten(v, p ? `${p}.${k}` : k));
  const dir = new URL('../../src/i18n/locales/', import.meta.url);
  const english = new Set<string>();
  for (const file of readdirSync(new URL('en/', dir))) {
    const vi = new Map(flatten(JSON.parse(readFileSync(new URL(`vi/${file}`, dir), 'utf8'))));
    for (const [key, value] of flatten(JSON.parse(readFileSync(new URL(`en/${file}`, dir), 'utf8')))) {
      const fixed = value.replace(/\{\{[^}]+\}\}|<\/?\d+>/g, '').trim();
      // Only strings with words in them, and not the same in both languages (OK, HSK 1, Enter…).
      if (fixed.length >= 4 && /[a-z]{3}/.test(fixed) && vi.get(key.replace(/_(one|zero)$/, '_other')) !== value && !/^\{\{/.test(value)) english.add(value);
    }
  }
  await page.goto('/');
  await setSettings(page, { uiLanguage: 'vi', glossLanguages: ['vi'] });
  for (const path of ROUTES) {
    await openRoute(page, path);
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
    const shown: string[] = await page.evaluate(`(() => {
      const out = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const lang = n.parentElement?.closest('[lang]')?.getAttribute('lang') ?? '';
        if (lang === 'vi' || lang === document.documentElement.lang) out.push((n.textContent ?? '').trim());
      }
      for (const el of document.querySelectorAll('[aria-label], [title], [placeholder]')) {
        for (const a of ['aria-label', 'title', 'placeholder']) {
          const v = el.getAttribute(a);
          if (v) out.push(v.trim());
        }
      }
      return out.filter((s) => s !== '');
    })()`);
    const leaks = shown.filter((s) => english.has(s));
    expect(leaks, `${path} shows English interface text`).toEqual([]);
  }
});

// ── Keyboard only ───────────────────────────────────────────────────────────────────────────

test.describe('keyboard only', () => {
  // Reduced motion: correct answers wait for Continue instead of moving on after 900 ms, so
  // both kinds of feedback can be checked; the motion setting itself is honoured.
  test.use({ reducedMotion: 'reduce' });

  test('a lesson question: start, word card, quiz, feedback, next question — focus always sensible', async ({ page }) => {
    const pool = lessonWords(LESSON_1);
    await page.goto('/');
    // From Today to the lesson, by keyboard; the lesson's heading then has focus.
    await tabTo(page, (d) => d.includes('Or go straight to Lesson 1'));
    await expectVisibleFocusRing(page);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(`/learn/lesson/${LESSON_1}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();

    await tabTo(page, (d) => d.startsWith('button Start lesson'));
    await page.keyboard.press('Enter');
    // The intro's button is gone: focus goes to the word step's heading, not back to the page.
    await expect(page.getByText(`Word 1 of ${pool.length}`)).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    // Everything on the card is reachable, in reading order, then Next.
    const order: string[] = [];
    for (let i = 0; i < 12 && !(await focused(page)).startsWith('button Next word'); i++) {
      await page.keyboard.press('Tab');
      order.push(await focused(page));
    }
    expect(order[0]).toBe(`button Play ${pool[0]!.hanzi}`);
    expect(order.some((d) => d.includes('Watch and write'))).toBe(true);
    expect(order.at(-1)).toBe('button Next word');
    for (let i = 1; i < pool.length; i++) {
      await page.keyboard.press('Enter');
      await expect(page.getByText(`Word ${i + 1} of ${pool.length}`)).toBeVisible();
      await expect(page.getByTestId('lesson-next')).toBeFocused(); // stays on Next
    }
    await page.keyboard.press('Enter');

    // Quiz: the question heading has focus; options are next in Tab order and pick by Enter.
    const question = page.getByTestId('quiz-question');
    await expect(question).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    const type = (await question.getAttribute('data-question-type'))!;
    const target = type === 'listening' ? null : await questionTarget(page, type, pool);
    // Tab goes from the heading through the prompt's own controls (play button, ≈ marker) to
    // the first option.
    const firstOption = page.getByTestId('quiz-option').first();
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      if (await firstOption.evaluate((el) => el === el.ownerDocument.activeElement)) break;
      expect(await page.getByTestId('quiz-prompt').evaluate((el) => el.contains(el.ownerDocument.activeElement)), await focused(page)).toBe(true);
    }
    await expect(firstOption).toBeFocused();
    await expectVisibleFocusRing(page);
    // Answer wrong on purpose (when the target is known) with the arrow-free Tab + Enter path.
    const right = target ? await correctIndex(page, type, target) : -1;
    const pick = right === 0 ? 1 : 0;
    for (let i = 0; i < pick; i++) await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');

    // Feedback is announced (permanent status region) and its Continue button takes focus.
    const feedback = page.getByTestId('quiz-feedback');
    await expect(feedback).toBeVisible();
    await expect(page.getByTestId('session-feedback')).toHaveAttribute('role', 'status');
    const cont = feedback.getByRole('button', { name: /Continue/ });
    await expect(cont).toBeFocused();
    await expectVisibleFocusRing(page);
    if (target) {
      await expect(feedback).toContainText('Not quite');
      await expect(cont).toHaveAccessibleDescription(/Not quite/);
    }
    const id = await question.getAttribute('data-question-id');
    await page.keyboard.press('Enter');
    await expect(page.locator(`[data-testid="quiz-question"][data-question-id="${id}"]`)).toHaveCount(0);
    // Next question: focus on its heading again.
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();

    // Esc leaves the lesson; Today's heading has focus.
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  });

  test('a review card: reveal with Space, grade with a number key, results announced', async ({ page }) => {
    test.slow();
    await page.clock.install({ time: new Date('2026-12-22T09:00:00+07:00') });
    await completeLesson(page, LESSON_1);
    await page.clock.fastForward('24:00:00');
    await page.goto('/');
    await tabTo(page, (d) => d.includes('Start review') || d.includes('Review '));
    await expect(page.getByTestId('today-primary-action')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/review');
    await expect(page.getByRole('heading', { level: 1, name: 'Review' })).toBeFocused();

    const card = page.getByTestId('review-card');
    await expect(card).toBeVisible();
    // The reveal zone is a polite live region, so the answer is read out when it appears.
    await expect(card.locator('[aria-live="polite"]')).toHaveCount(1);
    await expect(page.getByTestId('review-reveal')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(page.getByTestId('review-grade-3')).toBeVisible();
    // Grades are reachable by Tab too, each named with its interval.
    await tabTo(page, (d) => d.startsWith('button Good'));
    await expectVisibleFocusRing(page);
    await expect(page.getByTestId('review-grade-3')).toHaveAccessibleName(/^Good, /);
    const before = await page.getByTestId('review-card').getAttribute('data-direction');
    await page.keyboard.press('3');
    // The grade buttons gave way to the next card's reveal: focus back on the heading.
    await expect(page.getByTestId('review-reveal')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    expect(before).toBeTruthy();

    // Esc ends the session; grades so far are kept; Today's heading has focus.
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  });

  test('Back to Today with nothing focused: Today’s heading takes focus, as on every route', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: /Words$/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Words' })).toBeVisible();
    await page.evaluate('document.activeElement && document.activeElement.blur()');
    await page.goBack();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  });

  test('primary navigation and the words search by keyboard; focus follows to each screen', async ({ page }) => {
    await page.goto('/');
    await tabTo(page, (d) => /^a \S?Words$/.test(d));
    await expectVisibleFocusRing(page);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/words');
    await expect(page.getByRole('heading', { level: 1, name: 'Words' })).toBeFocused();
    // Search: typing updates the list and its count (a polite live region) without moving focus.
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('words-search')).toBeFocused();
    await page.keyboard.type('xuexi');
    await expect(page.getByText(/^\d+ words? match(es)? “xuexi”$/)).toBeVisible();
    await expect(page.getByText(/^\d+ words? match(es)? “xuexi”$/)).toHaveAttribute('aria-live', 'polite');
    await expect(page.getByTestId('words-search')).toBeFocused();
    await expect(page).toHaveURL(/q=xuexi/);
    // Esc in a dialog-free tab screen does nothing harmful.
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/words/);
  });
});
