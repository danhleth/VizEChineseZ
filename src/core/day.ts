// Learner-local calendar days. A day is identified by its `YYYY-MM-DD` key in the learner's
// time zone at the moment of the event; differences between days are computed on the
// calendar (not by dividing milliseconds), so DST transitions and time-zone changes never
// produce half days or negative gaps.

import type { DayKey } from './types';

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatterCache.get(timeZone);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        calendar: 'gregory',
        numberingSystem: 'latn',
      });
    } catch {
      // Unknown zone string: fall back to UTC rather than crash the app.
      f = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'UTC',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
    }
    formatterCache.set(timeZone, f);
  }
  return f;
}

/** The learner-local day key (`YYYY-MM-DD`) of an instant. */
export function toDayKey(ms: number, timeZone: string): DayKey {
  let year = '';
  let month = '';
  let day = '';
  for (const part of formatter(timeZone).formatToParts(ms)) {
    if (part.type === 'year') year = part.value;
    else if (part.type === 'month') month = part.value;
    else if (part.type === 'day') day = part.value;
  }
  return `${year.padStart(4, '0')}-${month}-${day}`;
}

const dayKeyPattern = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isDayKey(value: unknown): value is DayKey {
  if (typeof value !== 'string') return false;
  const m = dayKeyPattern.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

function dayNumber(day: DayKey): number {
  const m = dayKeyPattern.exec(day);
  if (!m) throw new RangeError(`Not a day key: ${day}`);
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000);
}

/** Whole calendar days from `from` to `to` (positive when `to` is later). */
export function dayDiff(from: DayKey, to: DayKey): number {
  return dayNumber(to) - dayNumber(from);
}

/** The day `n` calendar days after `day` (n may be negative). */
export function addDays(day: DayKey, n: number): DayKey {
  const date = new Date((dayNumber(day) + n) * 86_400_000);
  const y = String(date.getUTCFullYear()).padStart(4, '0');
  const mo = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${mo}-${d}`;
}

/** The first instant (epoch ms) of the local day containing `ms`. Exact across DST jumps. */
export function startOfDay(ms: number, timeZone: string): number {
  const today = toDayKey(ms, timeZone);
  let lo = ms - 30 * 3_600_000; // safely in an earlier day
  while (toDayKey(lo, timeZone) >= today) lo -= 6 * 3_600_000;
  let hi = ms; // belongs to today
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (toDayKey(mid, timeZone) >= today) hi = mid;
    else lo = mid;
  }
  return hi;
}

/**
 * The first instant (epoch ms) that belongs to a later local day than `ms` does — i.e. the
 * next local midnight, or the first instant after it when a DST jump skips midnight.
 * Found by bisection on `toDayKey`, so it is exact for every zone and transition.
 */
export function startOfNextDay(ms: number, timeZone: string): number {
  const today = toDayKey(ms, timeZone);
  let lo = ms; // belongs to today (or earlier)
  let hi = ms + 30 * 3_600_000; // local days are at most 25 h; 30 h is safely later
  while (toDayKey(hi, timeZone) <= today) hi += 6 * 3_600_000;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (toDayKey(mid, timeZone) > today) hi = mid;
    else lo = mid;
  }
  return hi;
}
