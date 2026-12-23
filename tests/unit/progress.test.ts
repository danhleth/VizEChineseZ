import { beforeAll, describe, expect, it } from 'vitest';
import { createCard } from '@/core/cards';
import { DAY, HOUR } from '@/core/clock';
import { addDays, toDayKey } from '@/core/day';
import { computeStreak, newWordLimit, progressStats, reviewAccuracy } from '@/core/progress';
import type { Scheduler } from '@/core/scheduler';
import { CardState, type DayActivity, type Grade, type ReviewLogEntry } from '@/core/types';
import { sharedScheduler, words } from './fixtures';

let s: Scheduler;
beforeAll(async () => {
  s = await sharedScheduler();
});

const day = (d: string, active = true): DayActivity => ({ day: d, newWords: 0, reviews: 1, lessonsCompleted: 0, active });
const log = (grade: Grade, stateBefore: CardState): ReviewLogEntry => ({
  cardId: 'w-爱:recognition',
  wordId: 'w-爱',
  direction: 'recognition',
  reviewedAt: 0,
  grade,
  stateBefore,
  dueBefore: 0,
  dueAfter: 0,
  elapsedMs: 0,
});

describe('streak', () => {
  it('counts consecutive active days ending today', () => {
    const days = [day('2026-12-20'), day('2026-12-21'), day('2026-12-22')];
    expect(computeStreak(days, '2026-12-22')).toEqual({ current: 3, best: 3, activeToday: true });
  });

  it('still counts when today is not active yet (ends yesterday)', () => {
    const days = [day('2026-12-20'), day('2026-12-21')];
    expect(computeStreak(days, '2026-12-22')).toEqual({ current: 2, best: 2, activeToday: false });
  });

  it('a missed day resets the current streak; best is kept', () => {
    const days = [day('2026-12-15'), day('2026-12-16'), day('2026-12-17'), day('2026-12-19'), day('2026-12-20')];
    expect(computeStreak(days, '2026-12-22')).toEqual({ current: 0, best: 3, activeToday: false });
    expect(computeStreak(days, '2026-12-21')).toEqual({ current: 2, best: 3, activeToday: false });
  });

  it('rows not marked active do not count', () => {
    expect(computeStreak([day('2026-12-21', false), day('2026-12-22')], '2026-12-22').current).toBe(1);
  });

  it('is unaffected by DST: consecutive local days across the US spring-forward night', () => {
    const tz = 'America/New_York';
    // Late-evening study every day; 23:30 EST on the 7th and 23:30 EDT on the 8th are only
    // 23 hours apart (the 8th is a 23-hour day) but are still consecutive local days.
    const sessions = [
      '2026-03-06T23:30:00-05:00',
      '2026-03-07T23:30:00-05:00',
      '2026-03-08T23:30:00-04:00',
      '2026-03-09T00:15:00-04:00',
      '2026-03-10T23:59:00-04:00',
    ];
    const days = sessions.map((iso) => day(toDayKey(Date.parse(iso), tz)));
    expect(days.map((d) => d.day)).toEqual(['2026-03-06', '2026-03-07', '2026-03-08', '2026-03-09', '2026-03-10']);
    expect(computeStreak(days, '2026-03-10').current).toBe(5);
    expect(Date.parse(sessions[2] as string) - Date.parse(sessions[1] as string)).toBe(23 * HOUR);
  });

  it('adding 24 h is not "the next day" — which is why streaks use calendar day keys', () => {
    const tz = 'America/New_York';
    const t = Date.parse('2026-03-07T23:30:00-05:00');
    expect(toDayKey(t + DAY, tz)).toBe('2026-03-09'); // skips the 23-hour 8th
  });

  it('a clock moved backwards (rows dated in the "future") never wipes the streak', () => {
    // Studied 20, 21, 22, then the device clock was set back to the 21st.
    const days = [day('2026-12-20'), day('2026-12-21'), day('2026-12-22')];
    expect(computeStreak(days, '2026-12-21')).toEqual({ current: 2, best: 3, activeToday: true });
    // And once the clock is right again, the full streak is there.
    expect(computeStreak(days, '2026-12-22').current).toBe(3);
  });

  it('a time-zone change that repeats a day key merges, never double-counts', () => {
    const days = [day('2026-12-21'), day('2026-12-22')];
    expect(computeStreak([...days, day('2026-12-22')], '2026-12-22').current).toBe(2);
  });

  it('a long history: best and current from 400 days with gaps', () => {
    const rows: DayActivity[] = [];
    for (let i = 0; i < 400; i++) if (i % 50 !== 49) rows.push(day(addDays('2025-11-01', i)));
    const today = addDays('2025-11-01', 399);
    const st = computeStreak(rows, today);
    expect(st.best).toBe(49);
    // Day 399 is a gap (399 % 50 === 49) but it is still "today": the streak ending yesterday stands.
    expect(st).toMatchObject({ current: 49, activeToday: false });
    // One more day without study and it is gone.
    expect(computeStreak(rows, addDays(today, 1)).current).toBe(0);
  });
});

describe('daily new-word limit', () => {
  it('reached exactly at the limit, not one before', () => {
    expect(newWordLimit(9, 10)).toMatchObject({ reached: false, remaining: 1 });
    expect(newWordLimit(10, 10)).toMatchObject({ reached: true, remaining: 0 });
    expect(newWordLimit(13, 10)).toMatchObject({ reached: true, remaining: 0 }); // continued deliberately
  });

  it('reports when a lesson would go over the limit', () => {
    expect(newWordLimit(5, 10, 5).wouldExceed).toBe(false);
    expect(newWordLimit(5, 10, 6).wouldExceed).toBe(true);
    expect(newWordLimit(0, 5, 5)).toMatchObject({ reached: false, wouldExceed: false });
  });
});

describe('review accuracy', () => {
  it('= reviews graded hard or better / reviews of cards in Review state', () => {
    const logs = [
      log(3, CardState.Review),
      log(2, CardState.Review),
      log(1, CardState.Review),
      log(4, CardState.Review),
      log(1, CardState.New), // learning-phase answers are excluded
      log(1, CardState.Learning),
      log(3, CardState.Relearning),
    ];
    expect(reviewAccuracy(logs)).toEqual({ passed: 3, total: 4, ratio: 0.75 });
  });

  it('is null (not 0 %) before any review-state review', () => {
    expect(reviewAccuracy([log(3, CardState.New)]).ratio).toBeNull();
  });
});

describe('progress statistics', () => {
  it('counts learned, well-known, characters practised and completion', () => {
    const now = Date.parse('2026-12-22T09:00:00Z');
    const created = now - 30 * DAY; // learned a month ago
    const mature = createCard(s, 'w-爱', 'recognition', created, created);
    const matureFsrs = { ...mature.fsrs, state: CardState.Review, scheduledDays: 30 };
    const cards = [
      { ...mature, fsrs: matureFsrs },
      createCard(s, 'w-茶', 'recognition', now, now + HOUR),
      createCard(s, 'w-水', 'listening', now, now + HOUR), // no recognition → not learned
    ];
    const stats = progressStats({
      cards,
      logs: [log(3, CardState.Review)],
      characterPractice: [
        { char: '爱', timesPractised: 2, lastPractisedAt: now, bestMistakes: 0 },
        { char: '茶', timesPractised: 0, lastPractisedAt: now, bestMistakes: 0 },
      ],
      days: [day('2026-12-22')],
      hskWordIds: words.map((w) => w.id),
      today: '2026-12-22',
      now,
    });
    expect(stats.wordsLearned).toBe(2);
    expect(stats.wordsWellKnown).toBe(1);
    expect(stats.totalWords).toBe(words.length);
    expect(stats.hskCompletion).toBeCloseTo(2 / words.length);
    expect(stats.charactersPractised).toBe(1);
    expect(stats.accuracy.ratio).toBe(1);
    expect(stats.streak.current).toBe(1);
    expect(stats.reviewsTotal).toBe(1);
  });

  it('first run: all zero, accuracy null, completion 0', () => {
    const stats = progressStats({ cards: [], logs: [], characterPractice: [], days: [], hskWordIds: [], today: '2026-12-22', now: 0 });
    expect(stats).toMatchObject({ wordsLearned: 0, hskCompletion: 0, charactersPractised: 0, reviewsTotal: 0 });
    expect(stats.accuracy.ratio).toBeNull();
    expect(stats.streak).toEqual({ current: 0, best: 0, activeToday: false });
  });
});
