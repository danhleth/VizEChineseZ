// React hooks for screens. Every hook re-renders when the data it reads changes (Dexie live
// queries); hooks whose answer depends on the time of day (due counts, today, streak) also
// re-evaluate every 30 s and when the app returns to the foreground, so a card that becomes
// due — or a new day starting — shows up without a reload.
//
// While storage is unavailable (see useStorageStatus) the hooks return their empty values.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { WordStatus, WordStatusFilter } from '@/core/cards';
import { toDayKey } from '@/core/day';
import { newWordLimit, type NewWordLimit, type ProgressStats } from '@/core/progress';
import type { GradeOutcome } from '@/core/scheduler';
import { searchWords } from '@/core/search';
import {
  applyGrade,
  isFinished,
  sessionProgress,
  skipCurrent,
  type SessionProgress,
  type SessionState,
} from '@/core/session';
import type { CharacterPractice, Grade, LessonProgress, ReviewCard, Settings, WordLike } from '@/core/types';
import { getServiceContext, type ServiceContext } from './context';
import {
  queryAllCharacterPractice,
  queryCharacterPractice,
  queryDueCount,
  queryHasLearnerState,
  queryLessonProgress,
  queryLessonStatuses,
  queryNewWordLimit,
  queryProgressStats,
  queryTodaySummary,
  queryWordStatus,
  queryWordStatuses,
  type LessonStatus,
  type TodaySummary,
  type WordStatusDetail,
} from './queries';
import { readSettings } from './repos/settings';
import { finishReviewSession, gradeCardIfUnchanged, previewGrades, startReviewSession } from './services';
import { getCachedSettings, getStorageStatus, reportStorageFailure, subscribeStorageStatus, type StorageStatus } from './storage';

// ── Plumbing ────────────────────────────────────────────────────────────────────────────────

/** Errors meaning "the database itself is unusable", as opposed to a bug in a query. */
const storageErrorNames = new Set([
  'MissingAPIError',
  'OpenFailedError',
  'DatabaseClosedError',
  'InvalidStateError',
  'UnknownError',
  'VersionError',
]);

export function useStorageStatus(): StorageStatus {
  return useSyncExternalStore(subscribeStorageStatus, getStorageStatus, getStorageStatus);
}

/** A counter that changes every `intervalMs` and when the page becomes visible again. */
function useTimeTick(intervalMs = 30_000): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    const timer = setInterval(bump, intervalMs);
    const onVisible = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') bump();
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
    if (typeof window !== 'undefined') window.addEventListener('focus', onVisible);
    return () => {
      clearInterval(timer);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
      if (typeof window !== 'undefined') window.removeEventListener('focus', onVisible);
    };
  }, [intervalMs]);
  return tick;
}

function useLive<T>(query: (ctx: ServiceContext) => Promise<T>, deps: unknown[], fallback: T): T {
  const storage = useStorageStatus();
  const usable = storage.state !== 'unavailable';
  const result = useLiveQuery(
    async () => {
      if (!usable) return fallback;
      try {
        return await query(getServiceContext());
      } catch (error) {
        if (error instanceof Error && storageErrorNames.has(error.name)) {
          reportStorageFailure(error);
          return fallback;
        }
        throw error;
      }
    },
    [usable, ...deps],
    fallback,
  );
  return result;
}

// ── Settings ────────────────────────────────────────────────────────────────────────────────

/** Current settings; never undefined (preloaded before the first render, defaults otherwise). */
export function useSettings(): Settings {
  return useLive((ctx) => readSettings(ctx.db), [], getCachedSettings());
}

// ── Today ───────────────────────────────────────────────────────────────────────────────────

/** Everything the Today screen needs; undefined while loading. */
export function useTodaySummary(): TodaySummary | undefined {
  const tick = useTimeTick();
  return useLive<TodaySummary | undefined>((ctx) => queryTodaySummary(ctx), [tick], undefined);
}

/** Number of cards due now (the whole backlog); undefined while loading. */
export function useDueCount(): number | undefined {
  const tick = useTimeTick();
  return useLive<number | undefined>((ctx) => queryDueCount(ctx), [tick], undefined);
}

/**
 * Daily new-word limit state for starting `lessonId` (or in general). Show the limit notice
 * when `reached` is true; the learner may continue anyway.
 */
export function useNewWordLimit(lessonId?: string): NewWordLimit {
  const tick = useTimeTick();
  const settings = useSettings();
  return useLive((ctx) => queryNewWordLimit(ctx, lessonId), [tick, lessonId], newWordLimit(0, settings.dailyNewWords));
}

// ── Lessons ─────────────────────────────────────────────────────────────────────────────────

const emptyStatuses: ReadonlyMap<string, LessonStatus> = new Map();

/** Status of every lesson (foundation and HSK 1) for the path overview. */
export function useLessonStatuses(): ReadonlyMap<string, LessonStatus> {
  return useLive((ctx) => queryLessonStatuses(ctx), [], emptyStatuses);
}

/** One lesson's stored progress (null = never opened); undefined while loading. */
export function useLessonProgress(lessonId: string): LessonProgress | null | undefined {
  return useLive<LessonProgress | null | undefined>((ctx) => queryLessonProgress(ctx, lessonId), [lessonId], undefined);
}

// ── Words ───────────────────────────────────────────────────────────────────────────────────

/** Status and per-direction review state of one word; undefined while loading. */
export function useWordStatus(wordId: string): WordStatusDetail | undefined {
  const tick = useTimeTick();
  return useLive<WordStatusDetail | undefined>((ctx) => queryWordStatus(ctx, wordId), [wordId, tick], undefined);
}

const emptyWordStatuses: ReadonlyMap<string, WordStatus> = new Map();

/** Status of every course word (for list rows and filters). */
export function useWordStatuses(): ReadonlyMap<string, WordStatus> {
  return useLive((ctx) => queryWordStatuses(ctx), [], emptyWordStatuses);
}

/** Search-as-you-type over the course with a status filter (FR-021). */
export function useWordSearch(query: string, filter: WordStatusFilter = 'all'): readonly WordLike[] {
  const statuses = useWordStatuses();
  const words = getServiceContext().content.words;
  return useMemo(
    () => searchWords(words, query, { filter, statusOf: (id) => statuses.get(id) ?? 'not-started' }),
    [words, query, filter, statuses],
  );
}

// ── Progress and characters ─────────────────────────────────────────────────────────────────

/** Progress screen figures; undefined while loading. */
export function useProgressStats(): ProgressStats | undefined {
  const tick = useTimeTick();
  return useLive<ProgressStats | undefined>((ctx) => queryProgressStats(ctx), [tick], undefined);
}

/** One character's practice record (null = never practised); undefined while loading. */
export function useCharacterPractice(char: string): CharacterPractice | null | undefined {
  return useLive<CharacterPractice | null | undefined>((ctx) => queryCharacterPractice(ctx, char), [char], undefined);
}

const emptyPractice: ReadonlyMap<string, CharacterPractice> = new Map();

export function useAllCharacterPractice(): ReadonlyMap<string, CharacterPractice> {
  return useLive((ctx) => queryAllCharacterPractice(ctx), [], emptyPractice);
}

/** Whether any learner state exists (Settings › Import must confirm replacing it). */
export function useHasLearnerState(): boolean | undefined {
  return useLive<boolean | undefined>((ctx) => queryHasLearnerState(ctx), [], undefined);
}

// ── Review session ──────────────────────────────────────────────────────────────────────────

export interface ReviewSessionView {
  /** loading → active → finished; `empty` when nothing was due at the start. */
  readonly phase: 'loading' | 'active' | 'finished' | 'empty' | 'error';
  readonly card: ReviewCard | null;
  readonly word: WordLike | null;
  /** The four grade outcomes for the current card (again, hard, good, easy). */
  readonly previews: readonly GradeOutcome[] | null;
  readonly progress: SessionProgress;
  /** Grades given in this session, including repeats of "again" cards. */
  readonly gradesGiven: number;
  /** Cards skipped because they were graded elsewhere (another tab) after this session loaded them. */
  readonly gradedElsewhere: readonly string[];
  readonly againCount: number;
  /** True while a grade is being written; grade() calls are ignored meanwhile. */
  readonly busy: boolean;
  readonly error: unknown;
  /**
   * Persist a grade for the current card, then advance. Resolves after the write.
   * `elapsedMs` (answer time) defaults to the time since the card was shown.
   */
  grade(grade: Grade, elapsedMs?: number): Promise<void>;
  /** Drop the current card from this session without grading (e.g. audio unavailable). */
  skip(): void;
}

const noProgress: SessionProgress = { total: 0, done: 0, remaining: 0 };
/** Answer times above this (learner walked away) are recorded as this. */
const MAX_ANSWER_MS = 10 * 60_000;

/**
 * Drives one review session: builds it from the cards due on mount, loads the current card
 * with its grade previews and persists each grade before advancing (the first grade of the
 * day already counts it for the streak). Leaving the screen at any point keeps every grade
 * given.
 */
export function useReviewSession(): ReviewSessionView {
  const [session, setSession] = useState<SessionState | null>(null);
  const [card, setCard] = useState<ReviewCard | null>(null);
  const [previews, setPreviews] = useState<readonly GradeOutcome[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const busyRef = useRef(false);
  const finishedRef = useRef(false);
  /** When the current card appeared, for the review log's answer time. */
  const shownAtRef = useRef<number | null>(null);
  /** The current card's lastReviewAt when it was loaded (double-grade guard, see gradeCardIfUnchanged). */
  const seenRef = useRef<number | null>(null);
  /** Cards this session found already graded elsewhere (not counted as reviewed here). */
  const alreadyRef = useRef<readonly string[]>([]);

  useEffect(() => {
    let cancelled = false;
    startReviewSession().then(
      (s) => {
        if (!cancelled) setSession(s);
      },
      (e: unknown) => {
        if (!cancelled) setError(e);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const currentId = session?.current ?? null;
  useEffect(() => {
    let cancelled = false;
    if (currentId === null) {
      setCard(null);
      setPreviews(null);
      return;
    }
    setPreviews(null);
    const { db } = getServiceContext();
    Promise.all([db.cards.get(currentId), previewGrades(currentId)]).then(
      ([c, p]) => {
        if (cancelled) return;
        setCard(c ?? null);
        setPreviews(p);
        seenRef.current = c?.fsrs.lastReviewAt ?? null;
        shownAtRef.current = getServiceContext().clock.now();
      },
      (e: unknown) => {
        if (!cancelled) setError(e);
      },
    );
    return () => {
      cancelled = true;
    };
    // gradesGiven changes when the same card comes back ("again"), so previews are refreshed.
  }, [currentId, session?.gradesGiven]);

  const grade = useCallback(
    async (g: Grade, elapsedMs?: number) => {
      if (!session || session.current === null || busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      try {
        const id = session.current;
        const shownAt = shownAtRef.current;
        const measured = shownAt === null ? 0 : Math.min(MAX_ANSWER_MS, Math.max(0, getServiceContext().clock.now() - shownAt));
        const result = await gradeCardIfUnchanged(id, g, { elapsedMs: elapsedMs ?? measured, seenLastReviewAt: seenRef.current });
        // Already graded elsewhere since this session loaded it (another tab): move on without
        // writing a second grade.
        const next = result.alreadyReviewed
          ? skipCurrent(session, getServiceContext().clock.now())
          : applyGrade(session, id, g, result.card.due, getServiceContext().clock.now());
        if (result.alreadyReviewed) alreadyRef.current = [...alreadyRef.current, id];
        if (isFinished(next) && !finishedRef.current) {
          finishedRef.current = true;
          await finishReviewSession();
        }
        setSession(next);
      } catch (e) {
        setError(e);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [session],
  );

  const skip = useCallback(() => {
    if (!session || busyRef.current) return;
    setSession(skipCurrent(session, getServiceContext().clock.now()));
  }, [session]);

  const word = card ? (getServiceContext().content.word(card.wordId) ?? null) : null;
  const phase: ReviewSessionView['phase'] = error
    ? 'error'
    : !session
      ? 'loading'
      : session.cardIds.length === 0
        ? 'empty'
        : isFinished(session)
          ? 'finished'
          : 'active';
  const ready = card !== null && card.id === currentId;
  return {
    phase,
    card: ready ? card : null,
    word: ready ? word : null,
    previews: ready ? previews : null,
    progress: session ? sessionProgress(session) : noProgress,
    gradesGiven: session?.gradesGiven ?? 0,
    gradedElsewhere: alreadyRef.current,
    againCount: session?.againCount ?? 0,
    busy,
    error,
    grade,
    skip,
  };
}

/** Today's local day key, re-evaluated as time passes. */
export function useToday(): string {
  const tick = useTimeTick();
  return useMemo(() => {
    void tick;
    const { clock } = getServiceContext();
    return toDayKey(clock.now(), clock.timeZone());
  }, [tick]);
}
