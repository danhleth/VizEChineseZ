import { beforeAll, describe, expect, it } from 'vitest';
import { createCard } from '@/core/cards';
import { DAY, HOUR, MINUTE } from '@/core/clock';
import type { Scheduler } from '@/core/scheduler';
import {
  applyGrade,
  isFinished,
  orderDueCards,
  selectSessionCards,
  MIN_SIBLING_GAP,
  SESSION_RETURN_WINDOW,
  sessionProgress,
  skipCurrent,
  startSession,
  type SessionState,
} from '@/core/session';
import { CardState, type Direction, type Grade, type ReviewCard } from '@/core/types';
import { sharedScheduler } from './fixtures';

const TZ = 'UTC';
const NOW = Date.parse('2026-12-22T09:00:00Z');
let s: Scheduler;

beforeAll(async () => {
  s = await sharedScheduler();
});

function card(wordId: string, due: number, direction: Direction = 'recognition'): ReviewCard {
  return createCard(s, wordId, direction, due - DAY, due);
}

function learningCard(wordId: string, due: number): ReviewCard {
  const c = createCard(s, wordId, 'recognition', due - HOUR, due - HOUR);
  const r = s.review(c.fsrs, 1, due - MINUTE); // again → learning, due 1 min later
  const fsrs = { ...r.memory, dueAt: due };
  return { ...c, fsrs, due };
}

/** Grade the current card; the new due time follows the scheduler's real rules. */
function gradeCurrent(state: SessionState, cards: Map<string, ReviewCard>, grade: Grade, now: number): SessionState {
  const id = state.current as string;
  const c = cards.get(id) as ReviewCard;
  const r = s.review(c.fsrs, grade, now);
  cards.set(id, { ...c, fsrs: r.memory, due: r.memory.dueAt });
  return applyGrade(state, id, grade, r.memory.dueAt, now);
}

describe('selection', () => {
  it('takes only due cards, learning first, then most overdue first', () => {
    const cards = [
      card('w-a', NOW - DAY),
      card('w-b', NOW - 3 * DAY),
      card('w-c', NOW + 2 * DAY), // not due
      learningCard('w-d', NOW - MINUTE),
    ];
    expect(orderDueCards(cards, NOW, TZ).map((c) => c.wordId)).toEqual(['w-d', 'w-b', 'w-a']);
  });

  it('a short session cannot separate two directions of a word: they go as far apart as it allows, in one session', () => {
    const cards = [
      card('w-爱', NOW - 3 * DAY, 'recognition'),
      card('w-爱', NOW - 2 * DAY, 'listening'),
      card('w-爱', NOW - DAY, 'production'),
      card('w-茶', NOW - DAY),
    ];
    const chosen = selectSessionCards(cards, { now: NOW, timeZone: TZ, size: 30 });
    expect(chosen.map((c) => c.id)).toEqual(['w-爱:recognition', 'w-茶:recognition', 'w-爱:listening', 'w-爱:production']);
  });

  it('a sibling is left for later only when the session would otherwise be that word alone', () => {
    const cards = [card('w-爱', NOW - 2 * DAY, 'recognition'), card('w-爱', NOW - DAY, 'listening')];
    expect(selectSessionCards(cards, { now: NOW, timeZone: TZ, size: 30 }).map((c) => c.id)).toEqual(['w-爱:recognition']);
  });

  it(`two directions of a word share a session only with ≥ ${MIN_SIBLING_GAP} other cards between them`, () => {
    // 19 due (QA day 4): 12 words, 7 of them with a second direction due; session size 30.
    const cards: ReviewCard[] = [];
    for (let w = 0; w < 12; w++) cards.push(card(`w-${w}`, NOW - (w + 10) * HOUR, 'recognition'));
    for (let w = 0; w < 7; w++) cards.push(card(`w-${w}`, NOW - (w + 1) * MINUTE, 'listening'));
    const chosen = selectSessionCards(cards, { now: NOW, timeZone: TZ, size: 30 });
    expect(chosen).toHaveLength(19); // the whole day in one session
    const ids = chosen.map((c) => c.wordId);
    ids.forEach((w, i) => {
      const previous = ids.slice(0, i).lastIndexOf(w);
      if (previous >= 0) expect(i - previous - 1).toBeGreaterThanOrEqual(MIN_SIBLING_GAP);
    });
    // Serving order otherwise kept: the first card is still the most overdue one.
    expect(chosen[0]?.id).toBe('w-11:recognition');
  });

  it('a sibling that cannot be spaced 5 apart goes last rather than waiting: one session clears the day', () => {
    const cards = [card('w-a', NOW - 2 * DAY, 'recognition'), card('w-a', NOW - DAY, 'listening')];
    for (let w = 0; w < 4; w++) cards.push(card(`w-${w}`, NOW - HOUR));
    // 6 due, room for all, but only 4 others to put between the two w-a cards (gap 5).
    const chosen = selectSessionCards(cards, { now: NOW, timeZone: TZ, size: 30 });
    expect(chosen).toHaveLength(6);
    expect(chosen[0]?.id).toBe('w-a:recognition');
    expect(chosen.at(-1)?.id).toBe('w-a:listening');
  });

  it('every due count within the session size is cleared by one session (no trailing mini-session)', () => {
    // Random mixes of words with one to three directions due, 1–30 cards.
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let run = 0; run < 300; run++) {
      const cards: ReviewCard[] = [];
      for (let w = 0; cards.length < 30; w++) {
        const n = 1 + Math.floor(rnd() * 3);
        const dirs: Direction[] = (['recognition', 'listening', 'production'] as const).slice(0, n);
        for (const d of dirs) cards.push(card(`w-${w}`, NOW - Math.floor(rnd() * 5 * DAY) - MINUTE, d));
      }
      const due = cards.slice(0, 1 + Math.floor(rnd() * 30));
      const chosen = selectSessionCards(due, { now: NOW, timeZone: TZ, size: 30 });
      const words = new Set(due.map((c) => c.wordId));
      if (words.size > 1) expect(chosen).toHaveLength(due.length);
      else expect(chosen).toHaveLength(1); // one word only: its other directions wait
      // A sibling closer than the gap only sits in the closing run of siblings.
      const ids = chosen.map((c) => c.wordId);
      ids.forEach((w, i) => {
        const previous = ids.slice(0, i).lastIndexOf(w);
        if (previous >= 0 && i - previous - 1 < MIN_SIBLING_GAP) {
          for (let k = i; k < ids.length; k++) expect(ids.slice(0, k)).toContain(ids[k]);
        }
      });
    }
  });

  it('respects the session size', () => {
    const cards = Array.from({ length: 50 }, (_, i) => card(`w-${i}`, NOW - i * MINUTE));
    expect(selectSessionCards(cards, { now: NOW, timeZone: TZ, size: 10 })).toHaveLength(10);
  });

  it('an empty session is finished at once', () => {
    const st = startSession([], { now: NOW, timeZone: TZ, size: 30 });
    expect(isFinished(st)).toBe(true);
    expect(sessionProgress(st)).toEqual({ total: 0, done: 0, remaining: 0 });
  });
});

describe('"again" requeue', () => {
  it('a failed card returns after the remaining fresh cards when its step has not elapsed', () => {
    const cards = new Map(['w-a', 'w-b', 'w-c'].map((w, i) => [`${w}:recognition`, card(w, NOW - (3 - i) * HOUR)]));
    let st = startSession([...cards.values()], { now: NOW, timeZone: TZ, size: 30 });
    expect(st.current).toBe('w-a:recognition');
    st = gradeCurrent(st, cards, 1, NOW); // again
    expect(st.current).toBe('w-b:recognition');
    st = gradeCurrent(st, cards, 3, NOW + 10_000);
    expect(st.current).toBe('w-c:recognition');
    st = gradeCurrent(st, cards, 3, NOW + 20_000);
    expect(st.current).toBe('w-a:recognition'); // back, before its 1-minute step elapsed
    st = gradeCurrent(st, cards, 3, NOW + 30_000); // good → a half-hour learning step: once more
    expect(st.current).toBe('w-a:recognition');
    st = gradeCurrent(st, cards, 3, NOW + 40_000); // good → days away: done
    expect(isFinished(st)).toBe(true);
    expect(st.done).toEqual(['w-b:recognition', 'w-c:recognition', 'w-a:recognition']);
    expect(st.againCount).toBe(1);
    expect(st.gradesGiven).toBe(5);
  });

  it('a failed card jumps ahead of fresh cards once its step has elapsed', () => {
    const cards = new Map(
      Array.from({ length: 6 }, (_, i) => [`w-${i}:recognition`, card(`w-${i}`, NOW - (10 - i) * HOUR)] as const),
    );
    let st = startSession([...cards.values()], { now: NOW, timeZone: TZ, size: 30 });
    st = gradeCurrent(st, cards, 1, NOW); // w-0 again, due NOW + 1 min
    st = gradeCurrent(st, cards, 3, NOW + 20_000); // w-1
    st = gradeCurrent(st, cards, 3, NOW + 2 * MINUTE); // w-2 graded after the step elapsed
    expect(st.current).toBe('w-0:recognition');
  });

  it('keeps returning until its next review is an hour or more away, and several failed cards come back earliest-step first', () => {
    const cards = new Map(['w-a', 'w-b'].map((w, i) => [`${w}:recognition`, card(w, NOW - (2 - i) * HOUR)]));
    let st = startSession([...cards.values()], { now: NOW, timeZone: TZ, size: 30 });
    st = gradeCurrent(st, cards, 1, NOW); // a: due +1m
    st = gradeCurrent(st, cards, 1, NOW + 5_000); // b: due +1m+5s
    expect(st.current).toBe('w-a:recognition');
    st = gradeCurrent(st, cards, 1, NOW + 10_000); // a again: due later than b now
    expect(st.current).toBe('w-b:recognition');
    st = gradeCurrent(st, cards, 2, NOW + 15_000); // b hard: a short step, so b returns too
    expect(st.current).toBe('w-a:recognition');
    st = gradeCurrent(st, cards, 1, NOW + 20_000);
    expect(st.againCount).toBe(4);
    // Grade good until the session ends: each card leaves only once it is due an hour or more later.
    let now = NOW + 25_000;
    for (let n = 0; n < 20 && !isFinished(st); n++, now += 5_000) st = gradeCurrent(st, cards, 3, now);
    expect(isFinished(st)).toBe(true);
    for (const c of cards.values()) expect(c.due - now).toBeGreaterThanOrEqual(SESSION_RETURN_WINDOW - 20 * 5_000);
    expect(sessionProgress(st)).toEqual({ total: 2, done: 2, remaining: 0 });
  });

  it('a card graded good straight away is done (its next review is days away)', () => {
    const cards = new Map([['w-a:recognition', card('w-a', NOW - HOUR)]]);
    let st = startSession([...cards.values()], { now: NOW, timeZone: TZ, size: 30 });
    st = gradeCurrent(st, cards, 3, NOW);
    expect(isFinished(st)).toBe(true);
    expect(st.gradesGiven).toBe(1);
  });

  it('refuses a grade for a card that is not on screen', () => {
    const st = startSession([card('w-a', NOW - HOUR), card('w-b', NOW - HOUR)], { now: NOW, timeZone: TZ, size: 30 });
    expect(() => applyGrade(st, 'w-b:recognition', 3, NOW + DAY, NOW)).toThrow();
  });

  it('skip drops the current card without grading it', () => {
    let st = startSession([card('w-a', NOW - HOUR), card('w-b', NOW - HOUR)], { now: NOW, timeZone: TZ, size: 30 });
    st = skipCurrent(st, NOW);
    expect(st.current).toBe('w-b:recognition');
    expect(st.gradesGiven).toBe(0);
    expect(sessionProgress(st)).toEqual({ total: 2, done: 1, remaining: 1 });
  });

  it('session state is plain data (survives JSON, so a screen can stash and resume it)', () => {
    const cards = new Map(['w-a', 'w-b'].map((w) => [`${w}:recognition`, card(w, NOW - HOUR)]));
    let st = startSession([...cards.values()], { now: NOW, timeZone: TZ, size: 30 });
    st = gradeCurrent(st, cards, 1, NOW);
    const revived = JSON.parse(JSON.stringify(st)) as SessionState;
    expect(revived).toEqual(st);
    expect(gradeCurrent(revived, new Map(cards), 3, NOW + 1000)).toEqual(gradeCurrent(st, new Map(cards), 3, NOW + 1000));
  });
});

describe('large backlog', () => {
  it('500 overdue cards are served in session-sized chunks, most overdue first, each card once', () => {
    // 300 words: 100 with all three directions due, 200 with recognition only → 500 cards.
    const cards = new Map<string, ReviewCard>();
    for (let w = 0; w < 300; w++) {
      const dirs: Direction[] = w < 100 ? ['recognition', 'listening', 'production'] : ['recognition'];
      for (const d of dirs) {
        const c = card(`w-${w}`, NOW - (w + 1) * HOUR - dirs.indexOf(d) * MINUTE, d);
        cards.set(c.id, c);
      }
    }
    expect(cards.size).toBe(500);

    let now = NOW;
    const served: string[] = [];
    let sessions = 0;
    for (;;) {
      const due = [...cards.values()].filter((c) => orderDueCards([c], now, TZ).length === 1);
      if (due.length === 0) break;
      let st = startSession(due, { now, timeZone: TZ, size: 30 });
      sessions++;
      expect(st.cardIds.length).toBeLessThanOrEqual(30);
      const words = st.cardIds.map((id) => st.wordOf[id] as string);
      // Two directions of one word with at least MIN_SIBLING_GAP other cards between them,
      // except in a closing run of siblings that could not be spaced.
      words.forEach((w, i) => {
        const previous = words.slice(0, i).lastIndexOf(w);
        if (previous >= 0 && i - previous - 1 < MIN_SIBLING_GAP) {
          for (let k = i; k < words.length; k++) expect(words.slice(0, k)).toContain(words[k]);
        }
      });
      if (sessions === 1) {
        // The first chunk starts with the most overdue card and is full.
        expect(st.cardIds[0]).toBe(orderDueCards(due, now, TZ)[0]?.id);
        expect(st.cardIds).toHaveLength(30);
      }
      while (!isFinished(st)) {
        served.push(st.current as string);
        st = gradeCurrent(st, cards, 3, now);
        now += 5_000;
      }
      expect(sessions).toBeLessThan(100); // terminates
    }
    expect(served).toHaveLength(500);
    expect(new Set(served).size).toBe(500);
    expect(sessions).toBeGreaterThanOrEqual(Math.ceil(500 / 30));
    for (const c of cards.values()) expect(c.fsrs.state).toBe(CardState.Review);
  });
});
