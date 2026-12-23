// Card lifecycle (data-model.md › ReviewCard, "Rules that span entities").
//
// - Completing a lesson creates the recognition card of each of its words, due at the start
//   of the learner's next local day (the lesson quiz was today's exposure).
// - Directions are staggered so a word's three cards do not pile up in its first week: the
//   listening card is created once the recognition card is in Review with a scheduled interval
//   of at least UNLOCK_INTERVAL_DAYS (7), and the production card once the listening card is.
//   Each new card is due at the start of the next local day.
// - Due-ness: learning/relearning cards are due at their exact instant (minutes-scale steps);
//   new and review cards are due for the whole local day their due instant falls on.

import { startOfNextDay, toDayKey } from './day';
import type { Scheduler } from './scheduler';
import { CardState, type Direction, type ReviewCard } from './types';

export function cardIdOf(wordId: string, direction: Direction): string {
  return `${wordId}:${direction}`;
}

/** Scheduled interval (days) a Review-state card needs before its next direction is created. */
export const UNLOCK_INTERVAL_DAYS = 7;

/** The direction unlocked by a card of `direction` (see UNLOCK_INTERVAL_DAYS), or null. */
export function nextDirection(direction: Direction): Direction | null {
  if (direction === 'recognition') return 'listening';
  if (direction === 'listening') return 'production';
  return null;
}

export function createCard(
  scheduler: Scheduler,
  wordId: string,
  direction: Direction,
  now: number,
  due: number,
): ReviewCard {
  const id = cardIdOf(wordId, direction);
  const fsrs = scheduler.newCard(id, now, due);
  return { id, wordId, direction, due: fsrs.dueAt, fsrs, createdAt: now };
}

/** When a newly created card first becomes due: the start of the next local day. */
export function introductionDue(now: number, timeZone: string): number {
  return startOfNextDay(now, timeZone);
}

/**
 * Recognition cards for a completed lesson's words, skipping words that already have one
 * (re-taking a lesson never resets a schedule).
 */
export function recognitionCardsFor(
  scheduler: Scheduler,
  wordIds: readonly string[],
  existingCardIds: ReadonlySet<string>,
  now: number,
  timeZone: string,
): ReviewCard[] {
  const due = introductionDue(now, timeZone);
  const seen = new Set<string>();
  const cards: ReviewCard[] = [];
  for (const wordId of wordIds) {
    const id = cardIdOf(wordId, 'recognition');
    if (existingCardIds.has(id) || seen.has(id)) continue;
    seen.add(id);
    cards.push(createCard(scheduler, wordId, 'recognition', now, due));
  }
  return cards;
}

/** Is `card` far enough along to unlock its next direction? */
export function unlocksNext(card: ReviewCard): boolean {
  return card.fsrs.state === CardState.Review && card.fsrs.scheduledDays >= UNLOCK_INTERVAL_DAYS;
}

/**
 * The sibling card to create after `updated` was graded, or null.
 * A sibling is created when the card is in Review state with a scheduled interval of at least
 * UNLOCK_INTERVAL_DAYS and its next direction does not exist yet. In normal use that happens
 * once — the first time the card's interval reaches a week — and any later qualifying grade
 * also repairs a missing sibling (e.g. one dropped from an imported backup).
 */
export function siblingToCreate(
  scheduler: Scheduler,
  updated: ReviewCard,
  existingCardIds: ReadonlySet<string>,
  now: number,
  timeZone: string,
): ReviewCard | null {
  if (!unlocksNext(updated)) return null;
  const direction = nextDirection(updated.direction);
  if (!direction) return null;
  if (existingCardIds.has(cardIdOf(updated.wordId, direction))) return null;
  return createCard(scheduler, updated.wordId, direction, now, introductionDue(now, timeZone));
}

/** Is the card due at `now` for a learner in `timeZone`? */
export function isDue(card: ReviewCard, now: number, timeZone: string): boolean {
  const state = card.fsrs.state;
  if (state === CardState.Learning || state === CardState.Relearning) return card.due <= now;
  return card.due <= now || toDayKey(card.due, timeZone) <= toDayKey(now, timeZone);
}

/** Upper bound on `due` for any card that can be due now (for an index range query). */
export function dueQueryBound(now: number): number {
  // A day-based card is due all day; local days are ≤ 25 h and offsets ≤ ±14 h, so 2 days of
  // look-ahead covers every zone. `isDue` then decides exactly.
  return now + 2 * 86_400_000;
}

// ── Word status ─────────────────────────────────────────────────────────────────────────────

export type WordStatus = 'not-started' | 'learning' | 'well-known';

/** Interval (days), and days since the word was first learned, for a word to be well-known. */
export const WELL_KNOWN_DAYS = 21;
const DAY_MS = 86_400_000;

/**
 * Well-known = demonstrated retention: the recognition card is in Review with a scheduled
 * interval of ≥ 21 days AND at least 21 days have passed since that card was created (the
 * lesson was completed). One "Easy" the day after a lesson is not enough on its own.
 */
export function isWellKnown(recognition: ReviewCard, now: number): boolean {
  return (
    recognition.fsrs.state === CardState.Review &&
    recognition.fsrs.scheduledDays >= WELL_KNOWN_DAYS &&
    now - recognition.createdAt >= WELL_KNOWN_DAYS * DAY_MS
  );
}

/**
 * not-started: no recognition card. well-known: see `isWellKnown`. learning: any other word
 * with a recognition card. A word is *learned* when its status is not `not-started`.
 */
export function wordStatus(cardsOfWord: readonly ReviewCard[], now: number): WordStatus {
  const recognition = cardsOfWord.find((c) => c.direction === 'recognition');
  if (!recognition) return 'not-started';
  return isWellKnown(recognition, now) ? 'well-known' : 'learning';
}

export function isLearned(status: WordStatus): boolean {
  return status !== 'not-started';
}

/** Filter values offered by the word list (FR-021). `learned` = learning ∪ well-known. */
export type WordStatusFilter = 'all' | 'not-started' | 'learning' | 'well-known' | 'learned';

export function matchesStatusFilter(status: WordStatus, filter: WordStatusFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'learned') return isLearned(status);
  return status === filter;
}

/** Status of every word that has cards; words absent from the map are not started. */
export function wordStatuses(cards: readonly ReviewCard[], now: number): Map<string, WordStatus> {
  const byWord = new Map<string, ReviewCard[]>();
  for (const card of cards) {
    const list = byWord.get(card.wordId);
    if (list) list.push(card);
    else byWord.set(card.wordId, [card]);
  }
  const out = new Map<string, WordStatus>();
  for (const [wordId, list] of byWord) out.set(wordId, wordStatus(list, now));
  return out;
}
