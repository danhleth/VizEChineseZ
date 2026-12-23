// Which state Today is in (contracts/ui-routes.md › Today). Every state has exactly one primary
// action, or is an explicit "done" state with none:
//
//   first-run   → primary: start with the sounds (or the first lesson)
//   review      → primary: start review ("Review 30 now" for a backlog); the next lesson is
//                 secondary — optional on a busy day, "learn anyway" when the daily limit is reached
//   all-done    → every lesson complete (reviews continue); no primary
//   done-limit  → daily new-word limit reached; secondary "learn anyway"
//   done-busy   → reviews cleared on a busy day: the day was full; secondary "learn it anyway"
//   lesson      → primary: start the next lesson

export type TodayState = 'first-run' | 'review' | 'all-done' | 'done-limit' | 'done-busy' | 'lesson';

export interface TodayStateInput {
  readonly firstRun: boolean;
  /** A vocabulary lesson is left to learn. */
  readonly hasNextLesson: boolean;
  readonly dueCount: number;
  readonly allLessonsComplete: boolean;
  /** The daily new-word limit is reached. */
  readonly limitReached: boolean;
  /** The day's review workload (graded + still due) leaves no room for a lesson. */
  readonly busyDay: boolean;
}

export function todayState(i: TodayStateInput): TodayState {
  if (i.firstRun && i.hasNextLesson) return 'first-run';
  if (i.dueCount > 0) return 'review';
  if (i.allLessonsComplete || !i.hasNextLesson) return 'all-done';
  if (i.limitReached) return 'done-limit';
  if (i.busyDay) return 'done-busy';
  return 'lesson';
}

/** The primary action a state offers ('none' for the done states). */
export function primaryActionOf(state: TodayState): 'review' | 'learn' | 'none' {
  if (state === 'review') return 'review';
  if (state === 'lesson' || state === 'first-run') return 'learn';
  return 'none';
}
