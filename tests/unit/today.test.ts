import { describe, expect, it } from 'vitest';
import { primaryActionOf, todayState, type TodayStateInput } from '@/core/today';

const base: TodayStateInput = {
  firstRun: false,
  hasNextLesson: true,
  dueCount: 0,
  allLessonsComplete: false,
  limitReached: false,
  busyDay: false,
};

describe('Today state (contracts/ui-routes.md › Today)', () => {
  it('reviews come first while anything is due, busy or not, limit or not', () => {
    for (const busyDay of [false, true]) {
      for (const limitReached of [false, true]) {
        expect(todayState({ ...base, dueCount: 40, busyDay, limitReached })).toBe('review');
      }
    }
  });

  it('a busy day with its reviews cleared is done: no primary action (M-8)', () => {
    const s = todayState({ ...base, busyDay: true });
    expect(s).toBe('done-busy');
    expect(primaryActionOf(s)).toBe('none');
  });

  it('the daily limit outranks a busy day once reviews are cleared; a normal day offers the lesson', () => {
    expect(todayState({ ...base, busyDay: true, limitReached: true })).toBe('done-limit');
    expect(todayState(base)).toBe('lesson');
    expect(primaryActionOf('lesson')).toBe('learn');
  });

  it('first run and all-lessons-complete', () => {
    expect(todayState({ ...base, firstRun: true })).toBe('first-run');
    expect(todayState({ ...base, allLessonsComplete: true, hasNextLesson: false })).toBe('all-done');
    expect(todayState({ ...base, allLessonsComplete: true, hasNextLesson: false, dueCount: 3 })).toBe('review');
  });

  it('every combination of due count, busy day, daily limit and course state: one primary action or an explicit done state', () => {
    const done = new Set(['all-done', 'done-limit', 'done-busy']);
    for (const dueCount of [0, 1, 20, 31, 40, 120]) {
      for (const busyDay of [false, true]) {
        for (const limitReached of [false, true]) {
          for (const [hasNextLesson, allLessonsComplete] of [[true, false], [false, true]] as const) {
            for (const firstRun of [false, true]) {
              const s = todayState({ firstRun, hasNextLesson, dueCount, allLessonsComplete, limitReached, busyDay });
              const primary = primaryActionOf(s);
              expect(primary === 'none').toBe(done.has(s));
              if (dueCount > 0 && !(firstRun && hasNextLesson)) expect(primary).toBe('review');
            }
          }
        }
      }
    }
  });
});
