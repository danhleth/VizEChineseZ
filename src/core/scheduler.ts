// Thin wrapper over ts-fsrs 6 (`DefaultScheduler`, FSRS-7 model, library defaults: desired
// retention 0.9, learning steps 1m/10m, relearning step 10m, no fuzz), with the maximum
// interval capped at 365 days.
//
// The wrapper does three things the library does not:
//  1. converts between the library's card (Date fields) and the stored `FsrsMemory`
//     (epoch-ms fields) without dropping any field;
//  2. never asks the library to review "in the past": if the device clock is earlier than the
//     card's last review (clock moved backwards), the review is applied at the last-review
//     instant instead. ts-fsrs throws on negative elapsed time, and a learner must never lose a
//     grade or see a negative interval because of a wrong clock;
//  3. turns the library's preview of the four outcomes into localisable interval labels.

import { DefaultScheduler, Rating, type DefaultSchedulerCard, type Grade as LibraryGrade } from 'ts-fsrs';
import { DAY, HOUR, MINUTE } from './clock';
import { dayDiff, toDayKey } from './day';
import { CardState, type FsrsMemory, type Grade } from './types';

type LibraryCard = DefaultSchedulerCard;
type LibraryScheduler = DefaultScheduler<'FSRS-7'>;

export type IntervalUnit = 'minute' | 'hour' | 'day' | 'month' | 'year';

/** Structured interval for the UI to localise, e.g. `{ value: 4, unit: 'day' }` → "4 days". */
export interface IntervalLabel {
  readonly value: number;
  readonly unit: IntervalUnit;
}

export interface GradeOutcome {
  readonly grade: Grade;
  /** Epoch ms the card would next be due. */
  readonly due: number;
  readonly state: CardState;
  readonly interval: IntervalLabel;
}

export interface ReviewOutcome {
  readonly memory: FsrsMemory;
  /** The instant the grade was applied (≥ the card's previous review). */
  readonly reviewedAt: number;
  readonly stateBefore: CardState;
  readonly stateAfter: CardState;
  readonly dueBefore: number;
  readonly dueAfter: number;
}

export interface Scheduler {
  /** A fresh card memory, due at `due`. */
  newCard(cardId: string, now: number, due?: number): FsrsMemory;
  /** The four outcomes (again, hard, good, easy — in that order) of grading at `now`. */
  preview(memory: FsrsMemory, now: number, timeZone: string): readonly GradeOutcome[];
  /** Apply a grade at `now`; returns the new memory. Never mutates its input. */
  review(memory: FsrsMemory, grade: Grade, now: number): ReviewOutcome;
}

const ratingOf: Record<Grade, LibraryGrade> = {
  1: Rating.Again,
  2: Rating.Hard,
  3: Rating.Good,
  4: Rating.Easy,
};

export function toMemory(card: LibraryCard): FsrsMemory {
  return {
    ...card,
    cardId: String(card.cardId),
    state: card.state as CardState,
    dueAt: card.dueAt.getTime(),
    lastReviewAt: card.lastReviewAt === null ? null : card.lastReviewAt.getTime(),
  };
}

export function fromMemory(memory: FsrsMemory): LibraryCard {
  return {
    ...memory,
    scheduleStatus: memory.scheduleStatus as LibraryCard['scheduleStatus'],
    dueAt: new Date(memory.dueAt),
    lastReviewAt: memory.lastReviewAt === null ? null : new Date(memory.lastReviewAt),
  };
}

/** The instant a grade is applied: `now`, but never before the card's last review. */
export function effectiveReviewTime(memory: FsrsMemory, now: number): number {
  return memory.lastReviewAt !== null && now < memory.lastReviewAt ? memory.lastReviewAt : now;
}

/**
 * Human-scale interval between `from` and `due`.
 * Review-state outcomes are day-based (a review card is due on a local day, see cards.ts
 * `isDue`), so they are counted in calendar days in the learner's zone, minimum 1.
 * Learning outcomes are minute-based.
 */
export function describeInterval(
  from: number,
  due: number,
  timeZone: string,
  state: CardState,
): IntervalLabel {
  if (state === CardState.Review) {
    const days = Math.max(1, dayDiff(toDayKey(from, timeZone), toDayKey(due, timeZone)));
    return daysLabel(days);
  }
  const ms = Math.max(0, due - from);
  if (ms < HOUR) return { value: Math.max(1, Math.round(ms / MINUTE)), unit: 'minute' };
  if (ms < DAY) return { value: Math.max(1, Math.round(ms / HOUR)), unit: 'hour' };
  return daysLabel(Math.max(1, Math.round(ms / DAY)));
}

function daysLabel(days: number): IntervalLabel {
  if (days < 31) return { value: days, unit: 'day' };
  if (days < 365) return { value: Math.round((days / 30.44) * 10) / 10, unit: 'month' };
  return { value: Math.round((days / 365.25) * 10) / 10, unit: 'year' };
}

export function wrapScheduler(lib: LibraryScheduler): Scheduler {
  return {
    newCard(cardId, now, due = now) {
      const card = lib.newCard({ now: new Date(now), cardId });
      return { ...toMemory(card), dueAt: due };
    },

    preview(memory, now, timeZone) {
      const at = effectiveReviewTime(memory, now);
      const outcomes: GradeOutcome[] = [];
      for (const item of lib.preview({ card: fromMemory(memory), now: new Date(at) })) {
        const grade = item.grade as Grade;
        const due = item.card.dueAt.getTime();
        const state = item.card.state as CardState;
        outcomes.push({ grade, due, state, interval: describeInterval(at, due, timeZone, state) });
      }
      outcomes.sort((a, b) => a.grade - b.grade);
      return outcomes;
    },

    review(memory, grade, now) {
      const at = effectiveReviewTime(memory, now);
      const result = lib.review({ card: fromMemory(memory), grade: ratingOf[grade], now: new Date(at) });
      const next = toMemory(result.card);
      return {
        memory: next,
        reviewedAt: at,
        stateBefore: memory.state,
        stateAfter: next.state,
        dueBefore: memory.dueAt,
        dueAfter: next.dueAt,
      };
    },
  };
}

/**
 * Longest interval, in days. A beginner course resurfaces every word at least yearly; the
 * library default (36 500 days) is meaningless here. (Product-owner decision.)
 */
export const MAXIMUM_INTERVAL_DAYS = 365;

/**
 * Create the scheduler: the library's default model (FSRS-7) and parameters, except the
 * maximum interval. (ts-fsrs 6 builds it async.)
 */
export async function createScheduler(): Promise<Scheduler> {
  return wrapScheduler(await DefaultScheduler({ maximumInterval: MAXIMUM_INTERVAL_DAYS }));
}
