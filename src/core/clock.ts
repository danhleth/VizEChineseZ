// The only source of "now" for the learning core. Production code uses `systemClock`; tests
// and end-to-end runs inject a fixed or manual clock so scheduling and streaks are
// deterministic. Nothing in src/core calls Date.now() directly.

export interface Clock {
  /** Current instant, epoch milliseconds. */
  now(): number;
  /**
   * The learner's IANA time zone (e.g. `Asia/Ho_Chi_Minh`). Read on every call so a device
   * time-zone change is picked up without a reload.
   */
  timeZone(): string;
}

function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export const systemClock: Clock = {
  now: () => Date.now(),
  timeZone: deviceTimeZone,
};

/** A clock frozen at one instant. */
export function fixedClock(at: number | string | Date, timeZone = 'UTC'): Clock {
  const ms = toMs(at);
  return { now: () => ms, timeZone: () => timeZone };
}

export interface ManualClock extends Clock {
  set(at: number | string | Date): void;
  advance(ms: number): void;
  setTimeZone(timeZone: string): void;
}

/** A clock tests move by hand — forwards, backwards, or across time zones. */
export function manualClock(start: number | string | Date, timeZone = 'UTC'): ManualClock {
  let current = toMs(start);
  let zone = timeZone;
  return {
    now: () => current,
    timeZone: () => zone,
    set: (at) => {
      current = toMs(at);
    },
    advance: (ms) => {
      current += ms;
    },
    setTimeZone: (tz) => {
      zone = tz;
    },
  };
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

function toMs(at: number | string | Date): number {
  const ms = typeof at === 'number' ? at : new Date(at).getTime();
  if (!Number.isFinite(ms)) throw new RangeError(`Invalid clock time: ${String(at)}`);
  return ms;
}
