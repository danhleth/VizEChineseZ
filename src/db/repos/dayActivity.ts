// Day activity: one row per learner-local day with any activity.

import type { DayActivity, DayKey } from '@/core/types';
import type { EChineseDB } from '../schema';

export function emptyDay(day: DayKey): DayActivity {
  return { day, newWords: 0, reviews: 0, lessonsCompleted: 0, active: false };
}

export function getDay(db: EChineseDB, day: DayKey): Promise<DayActivity | undefined> {
  return db.dayActivity.get(day);
}

export function getAllDays(db: EChineseDB): Promise<DayActivity[]> {
  return db.dayActivity.toArray();
}

export interface DayDelta {
  readonly newWords?: number;
  readonly reviews?: number;
  readonly lessonsCompleted?: number;
  /** Set the day active (never un-sets it). */
  readonly active?: boolean;
}

/** Add to a day's counters (creating the row). Call inside the caller's transaction. */
export async function bumpDay(db: EChineseDB, day: DayKey, delta: DayDelta): Promise<DayActivity> {
  const current = (await db.dayActivity.get(day)) ?? emptyDay(day);
  const next: DayActivity = {
    day,
    newWords: current.newWords + (delta.newWords ?? 0),
    reviews: current.reviews + (delta.reviews ?? 0),
    lessonsCompleted: current.lessonsCompleted + (delta.lessonsCompleted ?? 0),
    active: current.active || delta.active === true,
  };
  await db.dayActivity.put(next);
  return next;
}
