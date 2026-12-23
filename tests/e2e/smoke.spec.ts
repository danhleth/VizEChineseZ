// Setup smoke test (T006): the production build loads, primary navigation reaches each
// destination, every route in contracts/ui-routes.md renders a screen, unknown URLs show
// not-found. Selects by role and accessible name only, so it survives the real screens as long
// as each primary screen keeps an h1 matching its navigation label.

import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const primary = [
  // Today's h1 is the design's date line, "Today, Tuesday 22 December".
  { link: 'Today', path: '/', heading: /^Today, / },
  { link: 'Learn', path: '/learn', heading: 'Learn' },
  { link: 'Words', path: '/words', heading: 'Words' },
  { link: 'Progress', path: '/progress', heading: 'Progress' },
  { link: 'Settings', path: '/settings', heading: 'Settings' },
] as const;

test('app loads on Today', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: /^Today, / })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('each primary navigation item reaches its screen', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Primary' });
  // Visit in reverse so the first click is not on the current page.
  for (const item of [...primary].reverse()) {
    await nav.getByRole('link', { name: item.link, exact: true }).click();
    await expect(page).toHaveURL(item.path);
    await expect(page.getByRole('heading', { level: 1, name: item.heading })).toBeVisible();
  }
});

// Deep links (also proves the preview server falls back to index.html for client routes):
// one real id per route from src/content, with that screen's h1.
const deepLinks = [
  { path: '/learn/lesson/l-01', heading: 'Lesson 1: Hello!', nav: false },
  { path: '/review', heading: 'Nothing to review right now', nav: false },
  { path: '/learn/foundation/u-initials-1', heading: 'Initials: b p m f d t n l', nav: true },
  { path: '/learn/foundation/u-tone-drill/drill', heading: 'Which tone did you hear?', nav: false },
  { path: '/character/%E4%BD%A0', heading: 'Character 你', nav: true },
  { path: '/words/w-%E4%BD%A0', heading: '你', nav: true },
  { path: '/credits', heading: 'Credits and licences', nav: true },
] as const;

for (const { path, heading, nav } of deepLinks) {
  test(`deep link ${decodeURIComponent(path)} renders ${heading}${nav ? '' : ' full-screen'}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible();
    // Session flows (lesson, review, drill) are full-screen: no primary navigation.
    await expect(page.getByRole('navigation', { name: 'Primary' })).toHaveCount(nav ? 1 : 0);
  });
}

test('unknown URL shows not-found with a way back to Today', async ({ page }) => {
  await page.goto('/no/such/page');
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to Today' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { level: 1, name: /^Today, / })).toBeVisible();
});

test('dev gallery is not shipped in the production build', async ({ page }) => {
  await page.goto('/dev/gallery');
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
});

// Authored notes separate paragraphs with a blank line; the lesson intro and the credits page
// (which quotes the Lesson 1 note as its example) show them as separate paragraphs.
test('the Lesson 1 note keeps its paragraphs on the lesson intro and on Credits', async ({ page }) => {
  const lessons: { id: string; note?: { en: string } }[] = JSON.parse(
    readFileSync(new URL('../../src/content/lessons.json', import.meta.url), 'utf8'),
  ).lessons;
  const note = lessons.find((l) => l.id === 'l-01')!.note!.en;
  const paragraphs = note.split(/\n\s*\n/).map((p) => p.trim());
  expect(paragraphs.length).toBeGreaterThan(1);
  await page.goto('/learn/lesson/l-01');
  const first = page.getByText(paragraphs[0]!, { exact: true });
  await expect(first).toBeVisible();
  const block = first.locator('xpath=..');
  await expect(block.locator('p')).toHaveText(paragraphs);
  await page.goto('/credits');
  const quoted = page.getByText(paragraphs[0]!, { exact: true }).locator('xpath=..');
  await expect(quoted.locator('p')).toHaveText(paragraphs);
});
