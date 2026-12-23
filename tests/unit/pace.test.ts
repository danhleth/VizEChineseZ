import { describe, expect, it } from 'vitest';
import {
  BUSY_REVIEW_MINUTES,
  busyThresholdMinutes,
  gradedMinutes,
  DEFAULT_AGAIN_RATE,
  DEFAULT_SECONDS_PER_CARD,
  isBusyReviewDay,
  learnerPace,
  MIN_PACE_SAMPLES,
  PACE_WINDOW,
  reviewMinutes,
} from '@/core/pace';
import type { Grade } from '@/core/types';

const log = (elapsedMs: number, grade: Grade = 3, reviewedAt = 0) => ({ elapsedMs, grade, reviewedAt });

describe('learner pace', () => {
  it('uses the default (about 12 s, 12 % again) until there is enough history', () => {
    expect(learnerPace([])).toEqual({ secondsPerCard: DEFAULT_SECONDS_PER_CARD, againRate: DEFAULT_AGAIN_RATE, measured: false });
    const few = Array.from({ length: MIN_PACE_SAMPLES - 1 }, (_, i) => log(30_000, 3, i));
    expect(learnerPace(few).measured).toBe(false);
    expect(DEFAULT_SECONDS_PER_CARD).toBe(12);
  });

  it('is the median answer time of recent reviews (an outlier does not drag it)', () => {
    const logs = Array.from({ length: 21 }, (_, i) => log(i === 20 ? 600_000 : 8_000 + i * 100, 3, i));
    const pace = learnerPace(logs);
    expect(pace.measured).toBe(true);
    expect(pace.secondsPerCard).toBeCloseTo(9, 5); // median of 8.0 … 9.9 s plus one 600 s outlier
  });

  it('ignores unmeasured answers (elapsedMs 0) and counts "again" over the recent window', () => {
    const logs = [
      ...Array.from({ length: 20 }, (_, i) => log(10_000, i < 5 ? 1 : 3, 1_000 + i)),
      ...Array.from({ length: 20 }, (_, i) => log(0, 3, 2_000 + i)),
    ];
    const pace = learnerPace(logs);
    expect(pace.secondsPerCard).toBe(10);
    expect(pace.againRate).toBeCloseTo(5 / 40);
  });

  it(`only the newest ${PACE_WINDOW} reviews count`, () => {
    const old = Array.from({ length: 300 }, (_, i) => log(60_000, 3, i));
    const recent = Array.from({ length: PACE_WINDOW }, (_, i) => log(6_000, 3, 10_000 + i));
    expect(learnerPace([...recent, ...old]).secondsPerCard).toBe(6);
  });
});

describe('estimate and busy day', () => {
  it('covers every card due today, with the extra showings each expected "again" costs', () => {
    expect(reviewMinutes(0, learnerPace([]))).toBe(0);
    // 50 cards × (1 + 1.75 × 12 % again) × 12 s = 12.1 min
    expect(reviewMinutes(50, learnerPace([]))).toBeCloseTo(12.1);
    expect(reviewMinutes(30, { secondsPerCard: 20, againRate: 0, measured: true })).toBe(10);
  });

  it(`a day is busy when its reviews take more than ${BUSY_REVIEW_MINUTES} minutes (15 minus a 7-minute lesson)`, () => {
    expect(BUSY_REVIEW_MINUTES).toBe(8);
    expect(isBusyReviewDay(8)).toBe(false);
    expect(isBusyReviewDay(8.01)).toBe(true);
    expect(isBusyReviewDay(0)).toBe(false);
  });

  it('the busy threshold follows the chosen daily study time: 15 → 8, 20 → 13, 30 → 23 minutes of review', () => {
    expect(busyThresholdMinutes()).toBe(BUSY_REVIEW_MINUTES);
    expect([15, 20, 30].map((m) => busyThresholdMinutes(m))).toEqual([8, 13, 23]);
    expect(isBusyReviewDay(10, 15)).toBe(true);
    expect(isBusyReviewDay(10, 20)).toBe(false);
    expect(isBusyReviewDay(13.5, 20)).toBe(true);
    expect(isBusyReviewDay(20, 30)).toBe(false);
  });

  it('minutes already reviewed today: grades × the learner\'s seconds per card (repeats are grades)', () => {
    expect(gradedMinutes(0, learnerPace([]))).toBe(0);
    expect(gradedMinutes(30, learnerPace([]))).toBe(6);
    expect(gradedMinutes(45, { secondsPerCard: 20, againRate: 0.5, measured: true })).toBe(15);
  });
});
