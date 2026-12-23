// US2 — pinyin and tones foundation (quickstart.md "US2 — Pinyin and tones", T039).
//
//   1. Open the initials unit; activate a sound; expect audio playback to start.
//   2. Open the tones unit; expect four tones plus neutral, each with mark and pitch shape.
//   3. Run the tone drill to the end; expect feedback per answer and a final score that is stored.
//   4. Run the syllable drill likewise.
// plus the five acceptance scenarios of spec.md User Story 2 (hints in the selected languages,
// same-syllable tones, replay and end score, look-alike spellings with the correct answer shown,
// foundation recommended on Today without locking vocabulary).
//
// Audio: headless browsers make no sound, so — as in us1-daily-loop.spec.ts — the tests wrap
// HTMLMediaElement.play to record which recording the app asked for. The drill helpers use
// that record to know which syllable was played, so they can answer right or wrong on purpose.

import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';

interface Sound {
  id: string;
  kind: string;
  label: string;
  pinyin: string;
  audio: string;
  hint?: { en: string; vi: string };
}
interface DrillItem {
  id: string;
  target: string;
  distractors: string[];
}
interface Unit {
  id: string;
  kind: string;
  title: { en: string; vi: string };
  body: { en: string; vi: string };
  soundIds: string[];
  drillPool?: DrillItem[];
}
interface Lesson {
  id: string;
  stage: string;
  order: number;
  title: { en: string; vi: string };
  unitId?: string;
}

const foundation: { units: Unit[]; sounds: Sound[] } = JSON.parse(
  readFileSync(new URL('../../src/content/foundation.json', import.meta.url), 'utf8'),
);
const lessons: Lesson[] = JSON.parse(readFileSync(new URL('../../src/content/lessons.json', import.meta.url), 'utf8')).lessons;
const soundById = new Map(foundation.sounds.map((s) => [s.id, s]));
const unitById = new Map(foundation.units.map((u) => [u.id, u]));
const unit = (id: string) => unitById.get(id)!;
const soundsOf = (id: string) => unit(id).soundIds.map((s) => soundById.get(s)!);

/** Every sound a drill unit can play or offer. */
function drillSounds(unitId: string): Sound[] {
  const ids = new Set(unit(unitId).drillPool!.flatMap((i) => [i.target, ...i.distractors]));
  return [...ids].map((id) => soundById.get(id)!);
}

const DRILL_LENGTH = 10;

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
});

// ── Helpers ─────────────────────────────────────────────────────────────────────────────────

async function plays(page: Page): Promise<string[]> {
  const raw: string[] = await page.evaluate('window.__plays.slice()');
  return raw.map((src) => decodeURIComponent(new URL(src, 'http://x').pathname));
}

/** Click `control` and return the recording it asked the browser to play. */
async function playedBy(page: Page, control: Locator): Promise<string> {
  const before = (await plays(page)).length;
  await control.click();
  await expect.poll(async () => (await plays(page)).length).toBeGreaterThan(before);
  return (await plays(page)).at(-1)!;
}

/** Set the stored interface language (the page must already have opened the app once). */
async function setUiLanguage(page: Page, uiLanguage: 'en' | 'vi') {
  await page.evaluate(`new Promise((resolve, reject) => {
    const open = indexedDB.open('echinesez');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('settings', 'readwrite');
      const store = tx.objectStore('settings');
      const get = store.get('settings');
      get.onsuccess = () => store.put({ ...get.result, uiLanguage: ${JSON.stringify(uiLanguage)} }, 'settings');
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  })`);
}

async function optionTexts(page: Page): Promise<string[]> {
  return page
    .getByTestId('drill-option')
    .evaluateAll((els) => els.map((el) => el.querySelector('[lang="zh-Latn-pinyin"]')?.textContent?.trim() ?? ''));
}

interface DrillPlan {
  /** Question indexes (0-based) to answer wrong on purpose. */
  wrong?: readonly number[];
  /** Question indexes to skip ("Can't listen now"). */
  skip?: readonly number[];
  /** Answer with number keys instead of taps. */
  keys?: boolean;
}

/**
 * Run a drill that is on screen from its first question to the result. Each question: replay the
 * prompt, read which recording was asked for, and pick the matching (or a different) option.
 * Returns how many were answered right and how many were answered at all.
 */
async function runDrill(page: Page, unitId: string, plan: DrillPlan = {}) {
  const pool = drillSounds(unitId);
  const isTone = unit(unitId).kind === 'tone-drill';
  let correct = 0;
  let answered = 0;
  for (let q = 0; q < DRILL_LENGTH; q++) {
    await expect(page.getByText(`${q + 1} of ${DRILL_LENGTH}`, { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(isTone ? 'Which tone did you hear?' : 'Which syllable did you hear?');

    if (plan.skip?.includes(q)) {
      await page.getByRole('button', { name: 'Can’t listen now — skip' }).click();
      continue;
    }

    // Replay is always available; it plays the same recording again.
    const replay = page.getByTestId('drill-prompt').getByRole('button', { name: 'Play again' });
    const heard = await playedBy(page, replay);
    const target = pool.find((s) => s.audio === heard);
    expect(target, `played ${heard} is a sound of ${unitId}`).toBeTruthy();

    const texts = await optionTexts(page);
    // Tone drill: always the four tones. Syllable drill: the target and two or three look-alikes.
    if (isTone) expect(texts).toHaveLength(4);
    else expect([3, 4]).toContain(texts.length);
    const right = texts.indexOf(target!.pinyin.normalize('NFC'));
    expect(right, `options ${texts.join(' ')} include ${target!.pinyin}`).toBeGreaterThanOrEqual(0);
    const wrong = plan.wrong?.includes(q) ?? false;
    const choice = wrong ? (right + 1) % texts.length : right;

    if (plan.keys) await page.keyboard.press(String(choice + 1));
    else await page.getByTestId('drill-option').nth(choice).click();

    const feedback = page.getByTestId('quiz-feedback');
    answered++;
    if (wrong) {
      await expect(feedback).toContainText('Not quite');
      // The correct answer is restated, and both it and the learner's choice can be heard.
      await expect(feedback).toContainText(`You heard ${target!.pinyin}`);
      await expect(feedback).toContainText(`you picked ${texts[choice]}`);
      const pickedSound = pool.find((s) => s.pinyin === texts[choice])!;
      expect(await playedBy(page, feedback.getByRole('button', { name: `Play ${target!.pinyin}`, exact: true }))).toBe(target!.audio);
      expect(await playedBy(page, feedback.getByRole('button', { name: `Play ${pickedSound.pinyin}`, exact: true }))).toBe(pickedSound.audio);
      await expect(page.getByTestId('drill-option').nth(right)).toHaveAttribute('data-state', 'correct');
      await expect(page.getByTestId('drill-option').nth(choice)).toHaveAttribute('data-state', 'wrong');
      await feedback.getByRole('button', { name: /Continue/ }).click();
    } else {
      correct++;
      await expect(feedback).toContainText('Correct');
      await expect(page.getByTestId('drill-option').nth(right)).toHaveAttribute('data-state', 'correct');
    }
  }
  return { correct, answered };
}

// ── 1. Initials and finals (acceptance scenario 1) ─────────────────────────────────────────────

test('initials: every sound plays its recording and shows its hint in both languages', async ({ page }) => {
  const id = 'u-initials-1';
  await page.goto(`/learn/foundation/${id}`);
  await expect(page.getByRole('heading', { level: 1, name: unit(id).title.en })).toBeVisible();
  // Browsing, not a session: the primary navigation stays, and there is a way back to Learn.
  await expect(page.getByRole('navigation', { name: 'Primary' })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Learn', exact: true }).first()).toBeVisible();

  const tiles = page.getByTestId('audio-play');
  await expect(tiles).toHaveCount(soundsOf(id).length);
  const hint = page.getByTestId('sound-hint');
  for (const sound of soundsOf(id)) {
    const tile = page.getByRole('button', { name: `Play ${sound.label}, as in ${sound.pinyin}`, exact: true });
    await expect(tile).toBeVisible();
    expect(await playedBy(page, tile)).toBe(sound.audio);
    // Default settings show meanings in both languages, so the hint shows in both.
    await expect(hint.locator('[lang="en"]')).toHaveText(sound.hint!.en);
    await expect(hint.locator('[lang="vi"]')).toHaveText(sound.hint!.vi);
    await expect(tile).toHaveAccessibleDescription('Heard');
  }
});

test('finals: every tile plays and shows its own tip in both languages, never the fallback line', async ({ page }) => {
  for (const id of ['u-finals-1', 'u-finals-2', 'u-finals-3']) {
    await page.goto(`/learn/foundation/${id}`);
    await expect(page.getByRole('heading', { level: 1, name: unit(id).title.en })).toBeVisible();
    // Every sound of the unit has a tile, including sounds added to the content later.
    await expect(page.getByTestId('audio-play')).toHaveCount(soundsOf(id).length);
    const hint = page.getByTestId('sound-hint');
    for (const sound of soundsOf(id)) {
      expect(sound.hint, `${sound.id} has a written tip`).toBeTruthy();
      const tile = page.getByRole('button', { name: `Play ${sound.label}, as in ${sound.pinyin}`, exact: true });
      expect(await playedBy(page, tile)).toBe(sound.audio);
      await expect(hint).toContainText(sound.label);
      await expect(hint.locator('[lang="en"]')).toHaveText(sound.hint!.en);
      await expect(hint.locator('[lang="vi"]')).toHaveText(sound.hint!.vi);
      // "Listen, then say it out loud." is only for a sound without a tip.
      await expect(hint).not.toContainText('Listen, then say it out loud.');
    }
  }
  // The buzzing -i of zi / zhi sits with the single vowels, right after i.
  await page.goto('/learn/foundation/u-finals-1');
  const vowels = page.locator('section').filter({ has: page.getByRole('heading', { level: 3, name: 'Single vowels', exact: true }) });
  const apical = soundById.get('f-apical-i')!;
  await expect(vowels.getByRole('button', { name: `Play ${apical.label}, as in ${apical.pinyin}`, exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'More sounds' })).toHaveCount(0);
});

test('a long tip stays readable on a phone and leaves the grid usable', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/learn/foundation/u-finals-1');
  const longest = soundsOf('u-finals-1').reduce((a, b) => (b.hint!.en.length + b.hint!.vi.length > a.hint!.en.length + a.hint!.vi.length ? b : a));
  await page.getByRole('button', { name: `Play ${longest.label}, as in ${longest.pinyin}`, exact: true }).click();
  const hint = page.getByTestId('sound-hint');
  await expect(hint.locator('[lang="vi"]')).toHaveText(longest.hint!.vi);
  // The sticky tip panel never covers more than half the screen, and every tile can still be reached.
  const box = (await hint.boundingBox())!;
  expect(box.height).toBeLessThanOrEqual(740 / 2);
  const last = page.getByTestId('audio-play').last();
  await last.scrollIntoViewIfNeeded();
  await last.click();
  await expect(last).toHaveAccessibleDescription('Heard');
});

test('unit explanations keep their paragraphs', async ({ page }) => {
  for (const id of ['u-initials-1', 'u-finals-3', 'u-syllable-drill']) {
    const paragraphs = unit(id).body.en.split(/\n\s*\n/).map((p) => p.trim());
    expect(paragraphs.length, `${id} has several paragraphs`).toBeGreaterThan(1);
    await page.goto(`/learn/foundation/${id}`);
    const header = page.locator('header').filter({ has: page.getByRole('heading', { level: 1 }) });
    await expect(header.locator('p')).toHaveText(paragraphs);
  }
  // Tones: the short lead under the title, then the explanation under "How the tones work".
  await page.goto('/learn/foundation/u-tones');
  const about = page.getByRole('region', { name: 'How the tones work' });
  await expect(about.locator('p')).toHaveText(unit('u-tones').body.en.split(/\n\s*\n/).map((p) => p.trim()));
  // In Vietnamese, the Vietnamese text, paragraph for paragraph.
  await setUiLanguage(page, 'vi');
  await page.goto('/learn/foundation/u-initials-3');
  const header = page.locator('header').filter({ has: page.getByRole('heading', { level: 1 }) });
  await expect(header.locator('p')).toHaveText(unit('u-initials-3').body.vi.split(/\n\s*\n/).map((p) => p.trim()));
});

test('finishing a unit marks it complete and moves on; going back does not', async ({ page }) => {
  await page.goto('/learn/foundation/u-initials-1');
  // Opening a unit is not finishing it.
  await page.getByRole('link', { name: 'Learn', exact: true }).first().click();
  await expect(page).toHaveURL('/learn');
  const row = page.getByRole('link', { name: new RegExp(unit('u-initials-1').title.en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) });
  await expect(row).not.toContainText('Completed');

  await row.click();
  await page.getByRole('button', { name: `Done — next: ${unit('u-initials-2').title.en}` }).click();
  await expect(page).toHaveURL('/learn/foundation/u-initials-2');
  await expect(page.getByRole('heading', { level: 1, name: unit('u-initials-2').title.en })).toBeVisible();

  await page.goto('/learn/foundation/u-initials-1');
  await expect(page.getByText('You’ve completed this unit.')).toBeVisible();
  await page.goto('/learn');
  await expect(page.getByRole('link', { name: new RegExp(unit('u-initials-1').title.en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) })).toContainText('Completed');
});

// ── 2. Tones (acceptance scenario 2) ────────────────────────────────────────────────────────

test('tones: four tones plus neutral, each with mark and pitch shape, all on the same syllable', async ({ page }) => {
  await page.goto('/learn/foundation/u-tones');
  await expect(page.getByRole('heading', { level: 1, name: unit('u-tones').title.en })).toBeVisible();

  const rows = page.getByTestId('audio-play');
  await expect(rows).toHaveCount(5);
  const expected = [
    { name: 'Tone 1', mark: 'mā', audio: '/audio/syllables/ma1.mp3', shape: 'M12 10H48' },
    { name: 'Tone 2', mark: 'má', audio: '/audio/syllables/ma2.mp3', shape: 'M12 30L48 10' },
    { name: 'Tone 3', mark: 'mǎ', audio: '/audio/syllables/ma3.mp3', shape: 'M12 40Q22 52 30 50T48 20' },
    { name: 'Tone 4', mark: 'mà', audio: '/audio/syllables/ma4.mp3', shape: 'M12 10L48 50' },
  ];
  for (const [i, tone] of expected.entries()) {
    const row = rows.nth(i);
    await expect(row).toHaveAccessibleName(new RegExp(`^${tone.name}, ${tone.mark}: `));
    await expect(row).toContainText(tone.name);
    await expect(row.locator('[lang="zh-Latn-pinyin"]')).toHaveText(tone.mark);
    await expect(row.locator('svg path').nth(1)).toHaveAttribute('d', tone.shape);
    expect(await playedBy(page, row)).toBe(tone.audio);
  }
  const neutral = rows.nth(4);
  await expect(neutral).toHaveAccessibleName(/^Neutral tone, ma: /);
  await expect(neutral.locator('svg circle')).toHaveCount(1);
  expect(await playedBy(page, neutral)).toBe(soundById.get('t-5')!.audio);

  // Back to back: tone 1 then tone 3 again, each its own recording.
  expect(await playedBy(page, rows.nth(0))).toBe('/audio/syllables/ma1.mp3');
  expect(await playedBy(page, rows.nth(2))).toBe('/audio/syllables/ma3.mp3');
});

// ── 3. Tone drill (acceptance scenario 3) ─────────────────────────────────────────────────────

test('tone drill: plays, replays, gives feedback, ends with a score that is stored', async ({ page }) => {
  await page.goto('/learn/foundation/u-tones');
  await page.getByRole('link', { name: 'Practise: hear and pick the tone' }).click();
  await expect(page).toHaveURL('/learn/foundation/u-tone-drill/drill');
  // A full-screen flow, and the syllable plays by itself after the learner's tap.
  await expect(page.getByRole('navigation', { name: 'Primary' })).toHaveCount(0);
  await expect.poll(async () => (await plays(page)).length).toBeGreaterThan(0);
  const autoplayed = (await plays(page)).at(-1)!;
  expect(drillSounds('u-tone-drill').some((s) => s.audio === autoplayed)).toBe(true);

  // Options: the four tones in order, each with its mark and shape — and no tone colour.
  const options = page.getByTestId('drill-option');
  await expect(options).toHaveCount(4);
  for (let i = 0; i < 4; i++) {
    await expect(options.nth(i)).toContainText(`Tone ${i + 1}`);
    await expect(options.nth(i).locator('svg')).toHaveCount(1);
  }
  const strokeColours = await options.evaluateAll((els) =>
    els.map((el) => {
      const style = (e: typeof el) => el.ownerDocument.defaultView!.getComputedStyle(e).color;
      return `${style(el.querySelector('svg')!)}|${style(el.querySelector('[lang="zh-Latn-pinyin"]')!)}`;
    }),
  );
  expect(new Set(strokeColours).size).toBe(1);

  const { correct, answered } = await runDrill(page, 'u-tone-drill', { wrong: [0], skip: [1], keys: true });
  expect(answered).toBe(DRILL_LENGTH - 1);

  await expect(page.getByRole('heading', { level: 1, name: 'Drill complete' })).toBeVisible();
  await expect(page.getByTestId('drill-score')).toHaveText(`${correct} of ${answered}`);
  await expect(page.getByText('Your score is saved and this unit is marked complete.')).toBeVisible();
  // The miss can be listened to again.
  await expect(page.getByTestId('drill-miss')).toHaveCount(1);

  // Stored: the unit shows the result after a reload, and the path shows it complete.
  await page.goto('/learn/foundation/u-tone-drill');
  await expect(page.getByText(`Last result: ${correct} of ${answered}`)).toBeVisible();
  await page.reload();
  await expect(page.getByText(`Last result: ${correct} of ${answered}`)).toBeVisible();
  await page.goto('/learn');
  await expect(page.getByRole('link', { name: /Tone drill/ })).toContainText('Completed');
});

test('tone drill: another round starts fresh, and the way out goes back to the unit', async ({ page }) => {
  await page.goto('/learn/foundation/u-tone-drill');
  await page.getByRole('link', { name: 'Start the drill' }).click();
  const first = await runDrill(page, 'u-tone-drill');
  expect(first.correct).toBe(DRILL_LENGTH);
  await expect(page.getByTestId('drill-score')).toHaveText(`${DRILL_LENGTH} of ${DRILL_LENGTH}`);

  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText(`1 of ${DRILL_LENGTH}`, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Leave the drill' }).click();
  await expect(page).toHaveURL('/learn/foundation/u-tone-drill');
  await expect(page.getByText(`Last result: ${DRILL_LENGTH} of ${DRILL_LENGTH}`)).toBeVisible();
});

// ── 4. Syllable drill (acceptance scenario 4) ─────────────────────────────────────────────────

test('syllable drill: look-alike spellings, the correct answer on a miss, a stored score', async ({ page }) => {
  await page.goto('/learn/foundation/u-syllable-drill');
  await expect(page.getByRole('heading', { level: 1, name: unit('u-syllable-drill').title.en })).toBeVisible();
  await expect(page.getByText(`${DRILL_LENGTH} questions, picked at random from ${unit('u-syllable-drill').drillPool!.length} each time.`)).toBeVisible();
  await page.getByRole('link', { name: 'Start the drill' }).click();
  await expect(page).toHaveURL('/learn/foundation/u-syllable-drill/drill');

  // Options are the target and its confusable spellings from the drill pool.
  const heard = await playedBy(page, page.getByTestId('drill-prompt').getByRole('button', { name: 'Play again' }));
  const target = drillSounds('u-syllable-drill').find((s) => s.audio === heard)!;
  const texts = await optionTexts(page);
  const items = unit('u-syllable-drill').drillPool!.filter((i) => i.target === target.id);
  const offered = items.map((i) => [i.target, ...i.distractors].map((s) => soundById.get(s)!.pinyin).sort().join(' '));
  expect(offered).toContain([...texts].sort().join(' '));

  const { correct, answered } = await runDrill(page, 'u-syllable-drill', { wrong: [0, 3] });
  expect(answered).toBe(DRILL_LENGTH);
  await expect(page.getByTestId('drill-score')).toHaveText(`${correct} of ${answered}`);
  await expect(page.getByTestId('drill-miss')).toHaveCount(2);

  await page.goto('/learn/foundation/u-syllable-drill');
  await expect(page.getByText(`Last result: ${correct} of ${answered}`)).toBeVisible();
});

test('syllable drill: three or four options lay out cleanly, and number keys pick each one', async ({ page }) => {
  const seen = new Set<number>();
  for (let round = 0; round < 6 && seen.size < 2; round++) {
    await page.goto('/learn/foundation/u-syllable-drill/drill');
    for (let q = 0; q < DRILL_LENGTH && seen.size < 2; q++) {
      await expect(page.getByText(`${q + 1} of ${DRILL_LENGTH}`, { exact: true })).toBeVisible();
      const options = page.getByTestId('drill-option');
      const n = await options.count();
      expect([3, 4]).toContain(n);
      if (seen.has(n)) {
        await page.getByRole('button', { name: 'Can’t listen now — skip' }).click();
        continue;
      }
      seen.add(n);
      // Every option fully on screen, none overlapping, all the same height, and no row holding
      // a lone half-width option.
      const boxes: { left: number; right: number; top: number; bottom: number; width: number; height: number }[] = await options.evaluateAll(
        (els) => els.map((el) => el.getBoundingClientRect().toJSON()),
      );
      const width = page.viewportSize()!.width;
      for (const b of boxes) {
        expect(b.left).toBeGreaterThanOrEqual(0);
        expect(b.right).toBeLessThanOrEqual(width);
        expect(Math.round(b.height)).toBe(Math.round(boxes[0]!.height));
      }
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i]!;
          const c = boxes[j]!;
          expect(a.right <= c.left + 0.5 || c.right <= a.left + 0.5 || a.bottom <= c.top + 0.5 || c.bottom <= a.top + 0.5).toBe(true);
        }
      }
      const rows = new Map<number, number>();
      for (const b of boxes) rows.set(Math.round(b.top), (rows.get(Math.round(b.top)) ?? 0) + b.width);
      const fullRow = Math.max(...rows.values());
      for (const rowWidth of rows.values()) expect(rowWidth).toBeGreaterThan(fullRow * 0.9);
      // The last number key picks the last option.
      await page.keyboard.press(String(n));
      await expect(options.nth(n - 1)).toHaveAttribute('data-state', /^(correct|wrong)$/);
      const feedback = page.getByTestId('quiz-feedback');
      await expect(feedback).toBeVisible();
      if ((await options.nth(n - 1).getAttribute('data-state')) === 'wrong') await feedback.getByRole('button', { name: /Continue/ }).click();
    }
  }
  expect([...seen].sort()).toEqual([3, 4]);
});

test('a drill round varies between sessions', async ({ page }) => {
  const firstSounds = async () => {
    await page.goto('/learn/foundation/u-syllable-drill');
    await page.getByRole('link', { name: 'Start the drill' }).click();
    const seen: string[] = [];
    for (let q = 0; q < 3; q++) {
      seen.push((await optionTexts(page)).sort().join('/'));
      await page.getByRole('button', { name: 'Can’t listen now — skip' }).click();
    }
    return seen.join(' ');
  };
  const rounds = new Set<string>();
  for (let i = 0; i < 4; i++) rounds.add(await firstSounds());
  expect(rounds.size).toBeGreaterThan(1);
});

// ── Audio unavailable (spec edge case) ──────────────────────────────────────────────────────

test('when audio cannot play, questions can be skipped without penalty and nothing is scored', async ({ page }) => {
  await page.addInitScript(`
    HTMLMediaElement.prototype.play = function play() {
      window.__plays.push(this.currentSrc || this.src);
      return Promise.reject(new DOMException('No audio output', 'NotSupportedError'));
    };
  `);
  await page.goto('/learn/foundation/u-tone-drill');
  await page.getByRole('link', { name: 'Start the drill' }).click();
  const prompt = page.getByTestId('drill-prompt').getByTestId('audio-play');
  await expect(prompt).toHaveAttribute('data-status', 'unavailable');
  await expect(page.getByText('No audio on this device')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Skip this drill' })).toBeVisible();

  for (let q = 0; q < DRILL_LENGTH; q++) {
    await expect(page.getByText(`${q + 1} of ${DRILL_LENGTH}`, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Can’t listen now — skip' }).click();
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Drill complete' })).toBeVisible();
  await expect(page.getByText('You skipped every question, so there is no score this time.')).toBeVisible();
  await page.goto('/learn');
  await expect(page.getByRole('link', { name: /Tone drill/ })).not.toContainText('Completed');
});

// ── 5. Today and the path (acceptance scenario 5), links and not-found ────────────────────────

test('Today recommends the foundation first, and vocabulary is never locked', async ({ page }) => {
  await page.goto('/');
  const primary = page.getByTestId('today-primary-action');
  await expect(primary).toHaveAttribute('href', '/learn/foundation/u-tones');
  // Vocabulary is open from the start.
  await page.getByRole('link', { name: /Lesson 1/ }).first().click();
  await expect(page).toHaveURL('/learn/lesson/l-01');
  await expect(page.getByRole('button', { name: 'Start lesson' })).toBeEnabled();

  await page.goto('/');
  await page.getByTestId('today-primary-action').click();
  await expect(page).toHaveURL('/learn/foundation/u-tones');
  await expect(page.getByRole('heading', { level: 1, name: unit('u-tones').title.en })).toBeVisible();
  await page.getByRole('button', { name: `Done — next: ${unit('u-initials-1').title.en}` }).click();
  await expect(page).toHaveURL('/learn/foundation/u-initials-1');

  // Still recommended — now the next unit — and lessons stay open.
  await page.goto('/');
  await expect(page.locator(`a[href="/learn/foundation/u-initials-1"]`).first()).toBeVisible();
  await expect(page.locator('a[href^="/learn/lesson/"]').first()).toBeVisible();
});

test('every foundation link on the path lands on its unit; unknown ids show not-found', async ({ page }) => {
  await page.goto('/learn');
  const foundationLessons = lessons.filter((l) => l.stage === 'foundation').sort((a, b) => a.order - b.order);
  expect(foundationLessons).toHaveLength(9);
  for (const lesson of foundationLessons) {
    const href = `/learn/foundation/${lesson.unitId}`;
    await expect(page.locator(`a[href="${href}"]`)).toHaveCount(1);
    await page.locator(`a[href="${href}"]`).click();
    await expect(page).toHaveURL(href);
    await expect(page.getByRole('heading', { level: 1, name: unit(lesson.unitId!).title.en })).toBeVisible();
    await page.goBack();
  }
  // The old foundation lesson URLs forward to the unit.
  await page.goto('/learn/lesson/f-tones');
  await expect(page).toHaveURL('/learn/foundation/u-tones');

  for (const path of ['/learn/foundation/no-such-unit', '/learn/foundation/no-such-unit/drill', '/learn/foundation/u-initials-1/drill']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  }
  // The tones unit's practice is the tone drill.
  await page.goto('/learn/foundation/u-tones/drill');
  await expect(page).toHaveURL('/learn/foundation/u-tone-drill/drill');
});
