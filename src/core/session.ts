// Review session queue (FR-016, FR-017, research.md §4 "Scheduling details").
//
// A session is a session-sized chunk of the cards due now. Two directions of the same word are
// kept well apart: at least MIN_SIBLING_GAP other cards between them where the session allows,
// otherwise as far apart as it allows (see selectSessionCards). A card that will be due again
// within SESSION_RETURN_WINDOW — graded "again", or a learning step after it (Good after Again
// is due in about half an hour) — re-enters the queue when that step has elapsed, or once the
// fresh cards run out, whichever comes first, and keeps returning until its next review is
// further away. So the session finishes what it started: no "1 more" session later that day.
//
// The state is plain, JSON-serialisable data and every function is pure. Grades are persisted
// by the storage service as they are given, so abandoning a session loses nothing: building a
// new session later simply starts from what is still due.

import { isDue } from './cards';
import { HOUR } from './clock';
import { CardState, type Grade, type ReviewCard } from './types';

export interface RetryItem {
  readonly cardId: string;
  /** Epoch ms after which the card may be shown again (its new due time). */
  readonly availableAt: number;
}

export interface SessionState {
  /** Cards in this session, in their original order. */
  readonly cardIds: readonly string[];
  /** wordId of each card in the session, keyed by card id. */
  readonly wordOf: Readonly<Record<string, string>>;
  /** Not yet shown, in order. */
  readonly fresh: readonly string[];
  /** Graded "again", waiting to come back, in the order they were failed. */
  readonly retry: readonly RetryItem[];
  /** Finished for this session (graded hard or better). */
  readonly done: readonly string[];
  /** The card on screen, or null when the session is finished. */
  readonly current: string | null;
  /** Grades given in this session, including repeats. */
  readonly gradesGiven: number;
  readonly againCount: number;
}

export interface SessionOptions {
  readonly now: number;
  readonly timeZone: string;
  /** Maximum distinct cards in the session (settings.sessionSize). */
  readonly size: number;
}

/** Due cards in serving order: learning/relearning first, then by due time, then id. */
export function orderDueCards(cards: readonly ReviewCard[], now: number, timeZone: string): ReviewCard[] {
  const learningFirst = (c: ReviewCard) =>
    c.fsrs.state === CardState.Learning || c.fsrs.state === CardState.Relearning ? 0 : 1;
  return cards
    .filter((c) => isDue(c, now, timeZone))
    .sort((a, b) => learningFirst(a) - learningFirst(b) || a.due - b.due || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** A graded card due again sooner than this comes back in the same session. */
export const SESSION_RETURN_WINDOW = HOUR;

/** Fewest other cards between two directions of the same word in one session. */
export const MIN_SIBLING_GAP = 5;

/**
 * Choose the session's cards, in the order they will be shown: due cards in serving order, up
 * to `size`. A card whose word already appears in the session waits until at least
 * MIN_SIBLING_GAP other cards have been placed since. When only such waiting cards are left,
 * they still join the session, as far from their sibling as it allows (at the end, the card
 * whose sibling came earliest first), so one session clears a day whose due count fits in it —
 * no trailing mini-session. A card is left for a later session only when the session would
 * otherwise hold nothing but that word's cards. Cards not chosen stay due (a long backlog is
 * served in chunks).
 */
export function selectSessionCards(cards: readonly ReviewCard[], options: SessionOptions): ReviewCard[] {
  const size = Math.max(1, Math.floor(options.size));
  const pending = orderDueCards(cards, options.now, options.timeZone);
  const lastAt = new Map<string, number>();
  const chosen: ReviewCard[] = [];
  const place = (i: number) => {
    const [card] = pending.splice(i, 1) as [ReviewCard];
    lastAt.set(card.wordId, chosen.length);
    chosen.push(card);
  };
  while (chosen.length < size && pending.length > 0) {
    const position = chosen.length;
    const spaced = pending.findIndex((c) => {
      const last = lastAt.get(c.wordId);
      return last === undefined || position - last - 1 >= MIN_SIBLING_GAP;
    });
    if (spaced >= 0) {
      place(spaced);
      continue;
    }
    // Only siblings of placed cards remain: the one whose sibling is furthest back goes next.
    let best = -1;
    pending.forEach((c, i) => {
      if (chosen.every((x) => x.wordId === c.wordId)) return; // the session would be this word alone
      const at = lastAt.get(c.wordId) ?? -1;
      if (best < 0 || at < (lastAt.get((pending[best] as ReviewCard).wordId) ?? -1)) best = i;
    });
    if (best < 0) break;
    place(best);
  }
  return chosen;
}

export function startSession(cards: readonly ReviewCard[], options: SessionOptions): SessionState {
  const chosen = selectSessionCards(cards, options);
  const cardIds = chosen.map((c) => c.id);
  const wordOf: Record<string, string> = {};
  for (const c of chosen) wordOf[c.id] = c.wordId;
  const [first, ...rest] = cardIds;
  return {
    cardIds,
    wordOf,
    fresh: rest,
    retry: [],
    done: [],
    current: first ?? null,
    gradesGiven: 0,
    againCount: 0,
  };
}

/** Pick the next card at `now` and remove it from its queue. */
function advance(state: SessionState, now: number): SessionState {
  // 1. An "again" card whose step has elapsed (earliest first; failure order breaks ties).
  let readyIndex = -1;
  state.retry.forEach((item, i) => {
    if (item.availableAt <= now && (readyIndex < 0 || item.availableAt < (state.retry[readyIndex]?.availableAt ?? Infinity))) {
      readyIndex = i;
    }
  });
  if (readyIndex >= 0) {
    const item = state.retry[readyIndex] as RetryItem;
    return { ...state, current: item.cardId, retry: state.retry.filter((_, i) => i !== readyIndex) };
  }
  // 2. The next fresh card.
  const [next, ...rest] = state.fresh;
  if (next !== undefined) return { ...state, current: next, fresh: rest };
  // 3. Fresh cards exhausted: the "again" card that becomes available soonest.
  let soonest = -1;
  state.retry.forEach((item, i) => {
    if (soonest < 0 || item.availableAt < (state.retry[soonest]?.availableAt ?? Infinity)) soonest = i;
  });
  if (soonest >= 0) {
    const item = state.retry[soonest] as RetryItem;
    return { ...state, current: item.cardId, retry: state.retry.filter((_, i) => i !== soonest) };
  }
  return { ...state, current: null };
}

/**
 * Record that the current card was graded (after the grade has been persisted) and move on.
 * `nextDue` is the card's new due time from the scheduler.
 */
export function applyGrade(
  state: SessionState,
  cardId: string,
  grade: Grade,
  nextDue: number,
  now: number,
): SessionState {
  if (state.current !== cardId) {
    throw new Error(`Session: graded ${cardId} but the current card is ${String(state.current)}`);
  }
  const base: SessionState = {
    ...state,
    current: null,
    gradesGiven: state.gradesGiven + 1,
    againCount: state.againCount + (grade === 1 ? 1 : 0),
  };
  const comesBack = grade === 1 || nextDue - now < SESSION_RETURN_WINDOW;
  const updated: SessionState =
    comesBack
      ? { ...base, retry: [...base.retry, { cardId, availableAt: Math.max(nextDue, now) }] }
      : { ...base, done: [...base.done, cardId] };
  return advance(updated, now);
}

/** Drop the current card from the session without grading it (e.g. audio unavailable). */
export function skipCurrent(state: SessionState, now: number): SessionState {
  if (state.current === null) return state;
  return advance({ ...state, current: null, done: [...state.done, state.current] }, now);
}

export function isFinished(state: SessionState): boolean {
  return state.current === null;
}

export interface SessionProgress {
  /** Distinct cards in the session. */
  readonly total: number;
  /** Distinct cards finished. */
  readonly done: number;
  /** Distinct cards still to finish (including the current one and pending "again" cards). */
  readonly remaining: number;
}

export function sessionProgress(state: SessionState): SessionProgress {
  const remaining = state.fresh.length + state.retry.length + (state.current === null ? 0 : 1);
  return { total: state.cardIds.length, done: state.done.length, remaining };
}
