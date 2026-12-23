// US3 — character stroke order and writing practice (quickstart.md "US3 — Characters", T043).
//
// Strokes are drawn with scripted input, derived from the character's own stroke data: each
// stroke's median (public/hanzi/<char>.json, Make Me a Hanzi coordinates: 1024 units, y axis
// pointing UP, baseline at y = -124) is mapped onto the screen with the transform Hanzi Writer
// itself applied to the character group (`translate(x, y) scale(s, -s)` on the writer's <g>), so
// the test follows whatever size and padding the screen ends up with. Points are interpolated
// every few pixels so the path looks like a real finger or mouse.
//
// Phone project: real touch input through the browser's input pipeline (CDP touch events), so
// `touch-action` and pointer handling are exercised as on a phone. Desktop project: the mouse.

import { readFileSync } from 'node:fs';
import { expect, test, type CDPSession, type Page, type TestInfo } from '@playwright/test';

type Point = readonly [number, number];
interface StrokeFile {
  strokes: string[];
  medians: Point[][];
}
interface ContentCharacter {
  char: string;
  words: string[];
}
interface ContentWord {
  id: string;
  hanzi: string;
}

const strokeFile = (char: string): StrokeFile =>
  JSON.parse(readFileSync(new URL(`../../public/hanzi/${char}.json`, import.meta.url), 'utf8')) as StrokeFile;
const characters: ContentCharacter[] = JSON.parse(readFileSync(new URL('../../src/content/characters.json', import.meta.url), 'utf8')).characters;
const words: ContentWord[] = JSON.parse(readFileSync(new URL('../../src/content/words.json', import.meta.url), 'utf8')).words;
const wordById = new Map(words.map((w) => [w.id, w]));

// ── Drawing helpers ─────────────────────────────────────────────────────────────────────────

interface Geometry {
  left: number;
  top: number;
  tx: number;
  ty: number;
  scale: number;
}

/** Where the writer draws the character: its <g transform="translate(x, y) scale(s, -s)">. */
async function writerGeometry(page: Page): Promise<Geometry> {
  const target = page.getByTestId('writer-target');
  await expect(target.locator('svg g[transform]').first()).toBeAttached();
  return target.evaluate((el) => {
    const svg = el.querySelector('svg')!;
    const g = svg.querySelector('g[transform]')!;
    const m = /translate\(\s*([-\d.e]+)[ ,]+([-\d.e]+)\s*\)\s*scale\(\s*([-\d.e]+)/.exec(g.getAttribute('transform') ?? '');
    if (!m) throw new Error(`unexpected writer transform: ${g.getAttribute('transform')}`);
    const box = svg.getBoundingClientRect();
    return { left: box.left, top: box.top, tx: Number(m[1]), ty: Number(m[2]), scale: Number(m[3]) };
  });
}

const toScreen = (g: Geometry, [x, y]: Point): Point => [g.left + g.tx + x * g.scale, g.top + g.ty - y * g.scale];

/** The polyline through `points`, resampled every ~`step` px. */
function densify(points: readonly Point[], step = 5): Point[] {
  const out: Point[] = [points[0]!];
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]!;
    const [bx, by] = points[i]!;
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  return out;
}

class Pen {
  private cdp: CDPSession | null = null;
  constructor(
    private readonly page: Page,
    private readonly touch: boolean,
  ) {}

  static for(page: Page, testInfo: TestInfo): Pen {
    return new Pen(page, testInfo.project.name === 'phone');
  }

  /** Draw one stroke given in character-data coordinates. */
  async stroke(dataPoints: readonly Point[]): Promise<void> {
    const g = await writerGeometry(this.page);
    const path = densify(dataPoints.map((p) => toScreen(g, p)));
    if (this.touch) {
      this.cdp ??= await this.page.context().newCDPSession(this.page);
      const at = ([x, y]: Point) => [{ x, y, radiusX: 4, radiusY: 4, force: 1, id: 1 }];
      await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(path[0]!) });
      for (const p of path.slice(1)) await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(p) });
      await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      const mouse = this.page.mouse;
      await mouse.move(path[0]![0], path[0]![1]);
      await mouse.down();
      for (const [x, y] of path.slice(1)) await mouse.move(x, y);
      await mouse.up();
    }
  }
}

/** The writing status line (the screen's one polite live paragraph, under the writing area). */
const status = (page: Page) => page.locator('main p[aria-live="polite"]');

/** Log every text the status line shows (installed before the app loads). */
const STATUS_LOG = `
  window.__status = [];
  new MutationObserver(() => {
    const p = document.querySelector('main p[aria-live="polite"]');
    const text = p ? p.textContent : null;
    if (text && window.__status[window.__status.length - 1] !== text) window.__status.push(text);
  }).observe(document, { subtree: true, childList: true, characterData: true });
`;

/** The "Stroke n of N" numbers the status line went through during an animation, in order. */
async function strokeSequence(page: Page): Promise<number[]> {
  const log = await page.evaluate<string[]>('window.__status.slice()');
  return log.map((s) => /^Stroke (\d+) of \d+$/.exec(s)?.[1]).filter((n): n is string => n !== undefined).map(Number);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(STATUS_LOG);
});

async function openCharacter(page: Page, char: string) {
  await page.goto(`/character/${encodeURIComponent(char)}`);
  await expect(page.getByRole('heading', { level: 1, name: `Character ${char}` })).toBeVisible();
}

async function readPractice(page: Page, char: string): Promise<{ timesPractised: number; bestMistakes: number } | null> {
  return page.evaluate(`new Promise((resolve, reject) => {
    const open = indexedDB.open('echinesez');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const get = db.transaction('characterPractice').objectStore('characterPractice').get(${JSON.stringify(char)});
      get.onsuccess = () => { db.close(); resolve(get.result ?? null); };
      get.onerror = () => reject(get.error);
    };
  })`);
}

/** Change a setting straight in the app's IndexedDB record (Settings is another story's screen). */
async function setSetting(page: Page, patch: Record<string, unknown>) {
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

// ── 1. Animation: from a learned word, plays stroke by stroke and replays ───────────────────

test('opens a character from a lesson word; the animation draws stroke by stroke and replays', async ({ page }) => {
  await page.goto('/learn/lesson/l-01');
  await page.getByRole('button', { name: 'Start lesson' }).click();
  await page.getByRole('link', { name: /Watch and write 你/ }).click();
  await expect(page).toHaveURL(`/character/${encodeURIComponent('你')}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Character 你' })).toBeVisible();
  await expect(page.getByText('7 strokes')).toBeVisible();

  // First visit: the animation runs once by itself, one stroke at a time, in order (every
  // status the screen shows is logged, so short-lived ones are not missed).
  const line = status(page);
  await expect(line).toContainText('Now press Write', { timeout: 20_000 });
  expect(await strokeSequence(page)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  // Every stroke is drawn in the writer (one path per stroke, plus outline and highlight layers).
  expect(await page.getByTestId('writer-target').locator('svg path').count()).toBeGreaterThanOrEqual(7);

  // Replay.
  await page.evaluate('window.__status.length = 0');
  await page.getByRole('button', { name: 'Watch' }).click();
  await expect(line).toContainText('Now press Write', { timeout: 20_000 });
  expect(await strokeSequence(page)).toEqual([1, 2, 3, 4, 5, 6, 7]);

  // Back returns to where the learner came from.
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL('/learn/lesson/l-01');
});

// ── 2. Writing quiz: wrong strokes rejected and counted, hint, completion, practice recorded ──

test('writing quiz: wrong strokes are rejected and counted, a hint follows, completion records practice', async ({ page }, testInfo) => {
  const char = '大';
  const { medians } = strokeFile(char);
  const pen = Pen.for(page, testInfo);
  await openCharacter(page, char);
  const line = status(page);

  await page.getByRole('button', { name: 'Write' }).click();
  await expect(page.getByRole('button', { name: 'Write' })).toHaveAttribute('aria-pressed', 'true');
  await expect(line).toContainText('Stroke 1 of 3');
  const scrollBefore = await page.evaluate<number>('window.scrollY');

  // Mistake 1: the first stroke drawn backwards.
  await pen.stroke([...medians[0]!].reverse());
  await expect(line).toContainText('wrong direction');
  await expect(line).toContainText('1 mistake so far');
  // Mistakes 2 and 3: the last stroke instead of the first. After the third, a hint.
  await pen.stroke(medians[2]!);
  await expect(line).toContainText('2 mistakes so far');
  await pen.stroke(medians[2]!);
  await expect(line).toContainText('Stroke 1 of 3: follow the highlighted stroke');
  await expect(line).toContainText('3 mistakes so far');

  // Correct strokes snap into place, one by one.
  await pen.stroke(medians[0]!);
  await expect(line).toContainText('Stroke 2 of 3');
  await pen.stroke(medians[1]!);
  await expect(line).toContainText('Stroke 3 of 3');
  await pen.stroke(medians[2]!);
  await expect(line).toContainText('Done! 3 mistakes.');

  // Drawing never scrolled the page.
  expect(await page.evaluate<number>('window.scrollY')).toBe(scrollBefore);

  // Recorded as practised, shown on the screen, and still there after a reload.
  await expect(page.getByText('Practised once, best: 3 mistakes')).toBeVisible();
  expect(await readPractice(page, char)).toMatchObject({ timesPractised: 1, bestMistakes: 3 });
  await page.reload();
  await expect(page.getByText('Practised once, best: 3 mistakes')).toBeVisible();

  // Try again, cleanly this time.
  await page.getByRole('button', { name: 'Write' }).click();
  await expect(line).toContainText('Stroke 1 of 3');
  for (const median of medians) await pen.stroke(median);
  await expect(line).toContainText('Done! No mistakes.');
  await expect(page.getByText('Practised 2 times, best: no mistakes')).toBeVisible();
  expect(await readPractice(page, char)).toMatchObject({ timesPractised: 2, bestMistakes: 0 });
});

test('quiz progress survives a resize and a switch to dark mode', async ({ page }, testInfo) => {
  const char = '二';
  const { medians } = strokeFile(char);
  const pen = Pen.for(page, testInfo);
  await openCharacter(page, char);
  const line = status(page);
  await page.getByRole('button', { name: 'Write' }).click();
  await pen.stroke(medians[0]!);
  await expect(line).toContainText('Stroke 2 of 2');

  const before = await writerGeometry(page);
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: viewport.height });
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(async () => (await writerGeometry(page)).scale).toBeLessThan(before.scale);
  // The ink follows the theme (dark-mode ink is #E6EAF0).
  await expect
    .poll(() => page.getByTestId('writer-target').evaluate((el) => [...el.querySelectorAll('path')].some((p) => /230,\s*234,\s*240/.test(p.getAttribute('style') ?? '') || /230,\s*234,\s*240/.test(p.getAttribute('fill') ?? '') || /230,\s*234,\s*240/.test(p.getAttribute('stroke') ?? ''))))
    .toBe(true);

  await expect(line).toContainText('Stroke 2 of 2');
  await pen.stroke(medians[1]!);
  await expect(line).toContainText('Done! No mistakes.');
});

// ── 3. What the character is built from ─────────────────────────────────────────────────────

test('components, radical and hint are shown when the data has them, and absent when not', async ({ page }) => {
  await openCharacter(page, '好');
  const built = page.getByRole('region', { name: 'Built from' });
  await expect(built).toBeVisible();
  // Each component twice: its chip, and inside the hint (tagged as Chinese there).
  for (const part of ['女', '子']) {
    await expect(built.getByText(part, { exact: true })).toHaveCount(2);
    for (const el of await built.getByText(part, { exact: true }).all()) await expect(el).toBeVisible();
  }
  await expect(built.locator('[lang="en"] [lang="zh-Hans"]').filter({ hasText: '女' })).toHaveCount(1);
  await expect(built.getByText('radical')).toBeVisible();
  await expect(built.getByText('A woman 女 with a son 子')).toBeVisible();
  // Components that are course characters link to their own page.
  await built.getByRole('link', { name: /女/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Character 女' })).toBeVisible();

  // 一 has no components and is its own radical: no "Built from" section at all.
  await openCharacter(page, '一');
  await expect(page.getByRole('region', { name: 'Built from' })).toHaveCount(0);
  await expect(page.getByText('一 is a radical itself')).toBeVisible();
});

test('words that use the character link to their word page', async ({ page }) => {
  const char = characters.find((c) => c.words.length >= 3)!;
  await openCharacter(page, char.char);
  const list = page.getByRole('region', { name: `Words with ${char.char}` });
  await expect(list.getByRole('link')).toHaveCount(char.words.length);
  const first = wordById.get(char.words[0]!)!;
  await list.getByRole('link', { name: new RegExp(first.hanzi) }).first().click();
  await expect(page).toHaveURL(`/words/${encodeURIComponent(first.id)}`);
});

// ── 4. Honest states ────────────────────────────────────────────────────────────────────────

test('a character without stroke data still shows the character and says so', async ({ page }) => {
  await page.route('**/hanzi/*.json', (route) =>
    decodeURIComponent(route.request().url()).endsWith('/hanzi/人.json') ? route.fulfill({ status: 404, body: '' }) : route.continue(),
  );
  await openCharacter(page, '人');
  await expect(page.getByText('Stroke order not available for this character yet.')).toBeVisible();
  await expect(page.getByTestId('writer-target').getByText('人')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Write' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Watch' })).toHaveCount(0);
  // The rest of the page is intact.
  await expect(page.getByRole('region', { name: 'Words with 人' })).toBeVisible();
});

test('a character that is not in the course shows not-found', async ({ page }) => {
  await page.goto(`/character/${encodeURIComponent('龍')}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  await page.goto(`/character/${encodeURIComponent('你好')}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
});

// ── 5. Layout, keyboard, language ───────────────────────────────────────────────────────────

test('at 360×640 the writing area is large and fully visible without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openCharacter(page, '谢');
  const frame = page.getByTestId('writer-target');
  await expect(frame.locator('svg')).toBeVisible();
  const box = (await frame.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(280);
  expect(box.y).toBeGreaterThanOrEqual(0);
  const nav = await page.getByRole('navigation', { name: 'Primary' }).boundingBox();
  const bottomLimit = nav && nav.y > 0 ? nav.y : 640;
  expect(box.y + box.height).toBeLessThanOrEqual(bottomLimit);
  // Nothing sticks out sideways.
  expect(await page.evaluate<number>('document.documentElement.scrollWidth')).toBeLessThanOrEqual(360);
});

test('keyboard users get named controls, a text alternative and no focus trap', async ({ page }) => {
  await openCharacter(page, '好');
  await expect(page.getByRole('group', { name: 'Writing area for 好' })).toBeVisible();
  const watch = page.getByRole('button', { name: 'Watch' });
  await expect(watch).toBeEnabled(); // disabled until the writer is ready
  await watch.focus();
  await page.keyboard.press('Enter');
  await expect(status(page)).toContainText('Stroke 1 of 6');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Write' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Write' })).toHaveAccessibleDescription(/touch screen, a pen or a mouse/);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Restart' })).toBeFocused();
  await page.keyboard.press('Tab');
  // Focus moves on past the tools (no trap).
  expect(await page.evaluate<string>("document.activeElement?.textContent ?? ''")).not.toMatch(/^(Watch|Write|Restart)$/);
});

test('Vietnamese interface', async ({ page }) => {
  await page.goto('/');
  await setSetting(page, { uiLanguage: 'vi' });
  await page.goto(`/character/${encodeURIComponent('谢')}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Chữ Hán 谢' })).toBeVisible();
  await expect(page.getByText('12 nét')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xem' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Viết' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Làm lại' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Cấu tạo' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Từ có chữ 谢' })).toBeVisible();
  expect(await page.evaluate<number>('document.documentElement.scrollWidth')).toBeLessThanOrEqual(page.viewportSize()!.width);
});
