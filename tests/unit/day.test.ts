import { describe, expect, it } from 'vitest';
import { DAY, HOUR, fixedClock, manualClock } from '@/core/clock';
import { addDays, dayDiff, isDayKey, startOfDay, startOfNextDay, toDayKey } from '@/core/day';

const ms = (iso: string) => Date.parse(iso);

describe('clock', () => {
  it('fixed clock returns one instant and its zone', () => {
    const c = fixedClock('2026-12-22T09:00:00Z', 'Asia/Ho_Chi_Minh');
    expect(c.now()).toBe(ms('2026-12-22T09:00:00Z'));
    expect(c.now()).toBe(c.now());
    expect(c.timeZone()).toBe('Asia/Ho_Chi_Minh');
  });

  it('manual clock moves forwards, backwards and across zones', () => {
    const c = manualClock('2026-12-22T00:00:00Z');
    c.advance(DAY);
    expect(c.now()).toBe(ms('2026-12-23T00:00:00Z'));
    c.advance(-2 * DAY);
    expect(c.now()).toBe(ms('2026-12-21T00:00:00Z'));
    c.setTimeZone('America/Los_Angeles');
    expect(c.timeZone()).toBe('America/Los_Angeles');
  });

  it('rejects an invalid start time', () => {
    expect(() => fixedClock('not a date')).toThrow(RangeError);
  });
});

describe('toDayKey', () => {
  it('splits days at local midnight (UTC)', () => {
    expect(toDayKey(ms('2026-12-21T23:59:59.999Z'), 'UTC')).toBe('2026-12-21');
    expect(toDayKey(ms('2026-12-22T00:00:00.000Z'), 'UTC')).toBe('2026-12-22');
  });

  it('uses the learner zone, not UTC (UTC+7)', () => {
    expect(toDayKey(ms('2026-12-21T16:59:59.999Z'), 'Asia/Ho_Chi_Minh')).toBe('2026-12-21');
    expect(toDayKey(ms('2026-12-21T17:00:00.000Z'), 'Asia/Ho_Chi_Minh')).toBe('2026-12-22');
  });

  it('the same instant is a different day after a time-zone change', () => {
    const instant = ms('2026-12-22T02:00:00Z');
    expect(toDayKey(instant, 'Asia/Tokyo')).toBe('2026-12-22');
    expect(toDayKey(instant, 'America/Los_Angeles')).toBe('2026-12-21');
  });

  it('handles half-hour and 45-minute offsets', () => {
    expect(toDayKey(ms('2026-12-21T18:14:59Z'), 'Asia/Kathmandu')).toBe('2026-12-21'); // +5:45
    expect(toDayKey(ms('2026-12-21T18:15:00Z'), 'Asia/Kathmandu')).toBe('2026-12-22');
    expect(toDayKey(ms('2026-12-21T18:29:59Z'), 'Asia/Kolkata')).toBe('2026-12-21'); // +5:30
    expect(toDayKey(ms('2026-12-21T18:30:00Z'), 'Asia/Kolkata')).toBe('2026-12-22');
  });

  it('falls back to UTC for an unknown zone instead of throwing', () => {
    expect(toDayKey(ms('2026-12-22T00:00:00Z'), 'Not/AZone')).toBe('2026-12-22');
  });
});

describe('calendar arithmetic', () => {
  it('dayDiff counts calendar days, including across DST and year ends', () => {
    expect(dayDiff('2026-03-07', '2026-03-09')).toBe(2); // US spring-forward in between
    expect(dayDiff('2026-10-31', '2026-11-02')).toBe(2); // US fall-back in between
    expect(dayDiff('2026-12-31', '2027-01-01')).toBe(1);
    expect(dayDiff('2028-02-28', '2028-03-01')).toBe(2); // leap year
    expect(dayDiff('2026-12-22', '2026-12-20')).toBe(-2);
    expect(dayDiff('2026-12-22', '2026-12-22')).toBe(0);
  });

  it('addDays is the inverse of dayDiff', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    for (let n = -400; n <= 400; n += 37) expect(dayDiff('2026-06-15', addDays('2026-06-15', n))).toBe(n);
  });

  it('isDayKey accepts only real YYYY-MM-DD dates', () => {
    expect(isDayKey('2026-12-22')).toBe(true);
    expect(isDayKey('2028-02-29')).toBe(true);
    expect(isDayKey('2026-02-29')).toBe(false);
    expect(isDayKey('2026-02-30')).toBe(false);
    expect(isDayKey('2026-1-1')).toBe(false);
    expect(isDayKey(20261222)).toBe(false);
  });
});

describe('day boundaries across DST', () => {
  const ny = 'America/New_York';

  it('spring-forward day is 23 hours long', () => {
    const noon = ms('2026-03-08T16:00:00Z'); // 12:00 EDT
    expect(startOfDay(noon, ny)).toBe(ms('2026-03-08T05:00:00Z')); // 00:00 EST
    expect(startOfNextDay(noon, ny)).toBe(ms('2026-03-09T04:00:00Z')); // 00:00 EDT
    expect(startOfNextDay(noon, ny) - startOfDay(noon, ny)).toBe(23 * HOUR);
  });

  it('fall-back day is 25 hours long', () => {
    const noon = ms('2026-11-01T17:00:00Z'); // 12:00 EST
    expect(startOfDay(noon, ny)).toBe(ms('2026-11-01T04:00:00Z'));
    expect(startOfNextDay(noon, ny)).toBe(ms('2026-11-02T05:00:00Z'));
    expect(startOfNextDay(noon, ny) - startOfDay(noon, ny)).toBe(25 * HOUR);
  });

  it('the repeated 01:00–02:00 hour on fall-back stays on the same day', () => {
    expect(toDayKey(ms('2026-11-01T05:30:00Z'), ny)).toBe('2026-11-01'); // 01:30 EDT
    expect(toDayKey(ms('2026-11-01T06:30:00Z'), ny)).toBe('2026-11-01'); // 01:30 EST
  });

  it.each(['UTC', 'America/New_York', 'America/Santiago', 'Asia/Ho_Chi_Minh', 'Asia/Kathmandu', 'Australia/Lord_Howe', 'Europe/London'])(
    'every day of 2026 has exact boundaries in %s',
    (tz) => {
      let t = ms('2026-01-01T12:00:00Z');
      for (let i = 0; i < 366; i++) {
        const day = toDayKey(t, tz);
        const start = startOfDay(t, tz);
        const next = startOfNextDay(t, tz);
        expect(toDayKey(start, tz)).toBe(day);
        expect(toDayKey(start - 1, tz)).toBe(addDays(day, -1));
        expect(toDayKey(next, tz)).toBe(addDays(day, 1));
        expect(toDayKey(next - 1, tz)).toBe(day);
        const length = next - start;
        expect(length).toBeGreaterThanOrEqual(23 * HOUR);
        expect(length).toBeLessThanOrEqual(25 * HOUR);
        t = next + 12 * HOUR;
      }
    },
  );
});
