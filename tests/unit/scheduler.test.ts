import { beforeAll, describe, expect, it } from 'vitest';
import { DAY, HOUR, MINUTE } from '@/core/clock';
import { createRng, randomInt } from '@/core/random';
import { MAXIMUM_INTERVAL_DAYS, createScheduler, describeInterval, effectiveReviewTime, fromMemory, toMemory, type Scheduler } from '@/core/scheduler';
import { CardState, type FsrsMemory, type Grade } from '@/core/types';

const T0 = Date.parse('2026-01-01T09:00:00Z');
const TZ = 'UTC';
let s: Scheduler;

beforeAll(async () => {
  s = await createScheduler();
});

describe('new cards', () => {
  it('creates a New card with the given id and due time, never reviewed', () => {
    const due = T0 + DAY;
    const m = s.newCard('w-爱:recognition', T0, due);
    expect(m.cardId).toBe('w-爱:recognition');
    expect(m.state).toBe(CardState.New);
    expect(m.dueAt).toBe(due);
    expect(m.lastReviewAt).toBeNull();
    expect(m.reps).toBe(0);
    expect(m.lapses).toBe(0);
  });

  it('stores the library card losslessly (Date ↔ epoch ms) and keeps unknown fields', () => {
    const m = s.newCard('c', T0);
    const reviewed = s.review(m, 3, T0).memory;
    expect(toMemory(fromMemory(reviewed))).toEqual(reviewed);
    const withExtra = { ...reviewed, futureField: 42 } as FsrsMemory;
    expect((toMemory(fromMemory(withExtra)) as unknown as Record<string, unknown>).futureField).toBe(42);
    expect(fromMemory(reviewed).dueAt).toBeInstanceOf(Date);
  });
});

describe('determinism', () => {
  it('same card, grade and time give identical results — across scheduler instances', async () => {
    const other = await createScheduler();
    const m = s.newCard('c', T0);
    const a = s.review(m, 3, T0 + HOUR);
    const b = s.review(m, 3, T0 + HOUR);
    const c = other.review(m, 3, T0 + HOUR);
    expect(a).toEqual(b);
    expect(a).toEqual(c);
    expect(s.preview(m, T0, TZ)).toEqual(other.preview(m, T0, TZ));
  });

  it('never mutates its input', () => {
    const m = s.newCard('c', T0);
    const snapshot = structuredClone(m);
    s.review(m, 1, T0);
    s.preview(m, T0, TZ);
    expect(m).toEqual(snapshot);
  });
});

describe('preview', () => {
  it('returns again, hard, good, easy in order, matching what review() would do', () => {
    let m = s.newCard('c', T0);
    m = s.review(m, 3, T0).memory;
    const at = m.dueAt;
    const outcomes = s.preview(m, at, TZ);
    expect(outcomes.map((o) => o.grade)).toEqual([1, 2, 3, 4]);
    for (const o of outcomes) {
      const r = s.review(m, o.grade, at);
      expect(o.due).toBe(r.dueAfter);
      expect(o.state).toBe(r.stateAfter);
    }
    const dues = outcomes.map((o) => o.due);
    expect([...dues].sort((a, b) => a - b)).toEqual(dues); // again ≤ hard ≤ good ≤ easy
  });

  it('no outcome is ever scheduled more than 365 days out, even for "easy" on a mature card', () => {
    let m = s.newCard('c', T0);
    let now = T0;
    for (let i = 0; i < 10; i++) {
      const r = s.review(m, 4, now);
      m = r.memory;
      now = r.dueAfter;
    }
    for (const o of s.preview(m, now, TZ)) {
      expect(o.due - now).toBeLessThanOrEqual(MAXIMUM_INTERVAL_DAYS * DAY);
      if (o.grade >= 3) expect(o.interval).toEqual({ value: 1, unit: 'year' });
    }
  });

  it('labels a new card: again in minutes, good/easy in days', () => {
    const [again, hard, good, easy] = s.preview(s.newCard('c', T0), T0, TZ);
    expect(again?.interval).toEqual({ value: 1, unit: 'minute' });
    expect(hard?.interval.unit).toMatch(/minute|hour/);
    expect(good?.interval.unit).toBe('day');
    expect(easy?.interval.unit).toMatch(/day|month/);
    expect(good?.state).toBe(CardState.Review);
  });
});

describe('describeInterval', () => {
  it('learning outcomes are minute/hour based', () => {
    expect(describeInterval(T0, T0 + 20_000, TZ, CardState.Learning)).toEqual({ value: 1, unit: 'minute' });
    expect(describeInterval(T0, T0 + 10 * MINUTE, TZ, CardState.Learning)).toEqual({ value: 10, unit: 'minute' });
    expect(describeInterval(T0, T0 + 14 * HOUR, TZ, CardState.Learning)).toEqual({ value: 14, unit: 'hour' });
    expect(describeInterval(T0, T0 + 3 * DAY, TZ, CardState.Relearning)).toEqual({ value: 3, unit: 'day' });
    expect(describeInterval(T0, T0 - MINUTE, TZ, CardState.Learning)).toEqual({ value: 1, unit: 'minute' }); // never negative
  });

  it('review outcomes count local calendar days, minimum 1', () => {
    // 23:00 local → 01:00 next local day is "1 day", not "2 hours".
    const late = Date.parse('2026-01-01T16:00:00Z'); // 23:00 in UTC+7
    expect(describeInterval(late, late + 2 * HOUR, 'Asia/Ho_Chi_Minh', CardState.Review)).toEqual({ value: 1, unit: 'day' });
    expect(describeInterval(T0, T0 + 4.7 * DAY, TZ, CardState.Review)).toEqual({ value: 5, unit: 'day' });
    expect(describeInterval(T0, T0 + 45 * DAY, TZ, CardState.Review)).toEqual({ value: 1.5, unit: 'month' });
    expect(describeInterval(T0, T0 + 400 * DAY, TZ, CardState.Review)).toEqual({ value: 1.1, unit: 'year' });
  });
});

describe('interval growth', () => {
  it('grows on repeated success up to the 365-day cap, and shrinks after "again"', () => {
    let m = s.newCard('c', T0);
    let now = T0;
    const intervals: number[] = [];
    for (let i = 0; i < 12; i++) {
      const r = s.review(m, 3, now);
      m = r.memory;
      intervals.push(r.dueAfter - r.reviewedAt);
      now = r.dueAfter;
    }
    const cap = MAXIMUM_INTERVAL_DAYS * DAY;
    for (let i = 1; i < intervals.length; i++) {
      const prev = intervals[i - 1] ?? 0;
      const cur = intervals[i] ?? 0;
      if (prev < cap) expect(cur).toBeGreaterThan(prev); // strictly growing until the cap
      else expect(cur).toBe(cap);
    }
    expect(Math.max(...intervals)).toBe(cap); // the cap is reached and never exceeded
    expect(m.scheduledDays).toBe(MAXIMUM_INTERVAL_DAYS);
    const before = m.scheduledDays;
    const lapse = s.review(m, 1, now);
    expect(lapse.stateAfter).toBe(CardState.Relearning);
    expect(lapse.memory.lapses).toBe(1);
    expect(lapse.memory.stability).toBeLessThan(m.stability);
    // FSRS-7 default (allowModelOverride): a lapse on a mature card is relearned the next day
    // rather than after the 10-minute relearning step; the session still re-asks it.
    expect(lapse.dueAfter - lapse.reviewedAt).toBeLessThanOrEqual(DAY);
    const relearned = s.review(lapse.memory, 3, lapse.dueAfter);
    expect(relearned.memory.scheduledDays).toBeLessThan(before);
  });

  it('a year of simulated reviews never schedules into the past or shrinks on success', () => {
    const rng = createRng(20261222);
    const cards: FsrsMemory[] = Array.from({ length: 20 }, (_, i) => s.newCard(`c${i}`, T0, T0));
    const end = T0 + 365 * DAY;
    let reviews = 0;
    let capped = 0;
    for (let idx = 0; idx < cards.length; idx++) {
      let m = cards[idx] as FsrsMemory;
      let now = T0 + randomInt(rng, 12) * HOUR;
      while (now < end) {
        const roll = rng();
        const grade: Grade = roll < 0.1 ? 1 : roll < 0.2 ? 2 : roll < 0.9 ? 3 : 4;
        const r = s.review(m, grade, now);
        reviews++;
        expect(r.reviewedAt).toBeGreaterThanOrEqual(now);
        expect(r.dueAfter).toBeGreaterThanOrEqual(r.reviewedAt); // never past-dated
        expect(Number.isFinite(r.memory.stability)).toBe(true);
        expect(r.memory.scheduledDays).toBeGreaterThanOrEqual(0);
        expect(r.memory.scheduledDays).toBeLessThanOrEqual(MAXIMUM_INTERVAL_DAYS);
        expect(r.dueAfter - r.reviewedAt).toBeLessThanOrEqual(MAXIMUM_INTERVAL_DAYS * DAY);
        if (m.state === CardState.Review && grade >= 3 && now >= m.dueAt && m.scheduledDays < MAXIMUM_INTERVAL_DAYS) {
          // On-time success from Review: memory gets stronger and the schedule moves forward.
          // (FSRS-7 does not promise interval ≥ previous interval: after an "easy" whose
          // interval was pushed up by the monotonic-interval rule, the next "good" may be a
          // little shorter — but always later than the old due date.)
          expect(r.memory.stability).toBeGreaterThanOrEqual(m.stability);
          expect(r.dueAfter).toBeGreaterThan(m.dueAt);
          expect(r.memory.state).toBe(CardState.Review);
        }
        if (r.memory.scheduledDays >= MAXIMUM_INTERVAL_DAYS) capped++;
        m = r.memory;
        // The learner comes back at the due time, or up to 3 days late.
        now = Math.max(m.dueAt, now) + randomInt(rng, 4) * DAY + randomInt(rng, 60) * MINUTE;
      }
    }
    expect(reviews).toBeGreaterThan(100);
    expect(capped).toBeGreaterThan(0); // the simulation does reach the cap
  });
});

describe('device clock moving backwards', () => {
  it('applies the grade at the last review instant instead of throwing', () => {
    let m = s.newCard('c', T0);
    m = s.review(m, 3, T0 + DAY).memory;
    const lastReview = m.lastReviewAt as number;
    const earlier = lastReview - 2 * DAY;
    expect(effectiveReviewTime(m, earlier)).toBe(lastReview);
    const r = s.review(m, 3, earlier);
    expect(r.reviewedAt).toBe(lastReview);
    expect(r.dueAfter).toBeGreaterThanOrEqual(lastReview);
    for (const o of s.preview(m, earlier, TZ)) {
      expect(o.due).toBeGreaterThanOrEqual(lastReview);
      expect(o.interval.value).toBeGreaterThan(0);
    }
  });
});
