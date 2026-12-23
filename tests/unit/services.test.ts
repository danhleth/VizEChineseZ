import { afterEach, describe, expect, it, vi } from 'vitest';
import { DAY, HOUR, MINUTE } from '@/core/clock';
import { toDayKey } from '@/core/day';
import { applyGrade, isFinished, type SessionState } from '@/core/session';
import { CardState, type Grade, type Settings } from '@/core/types';
import {
  completeFoundationUnit,
  completeLesson,
  EChineseDB,
  finishReviewSession,
  getStorageStatus,
  getTodaySummary,
  gradeCard,
  gradeCardIfUnchanged,
  initStorage,
  InvalidSettingsError,
  previewGrades,
  queryNewWordLimit,
  recordCharacterPractice,
  recordDrill,
  startLesson,
  startReviewSession,
  StorageUnavailableError,
  UnknownContentError,
  updateSettings,
} from '@/db';
import { queryLessonStatuses, queryProgressStats, queryWordStatus, queryWordStatuses } from '@/db/queries';
import { SETTINGS_KEY } from '@/db/schema';
import { getUiLanguage, setUiLanguage } from '@/i18n';
import { setupEnv, type TestEnv } from './fixtures';

// 09:00 UTC = 16:00 in Ho Chi Minh City (UTC+7); next local midnight is 17:00 UTC.
const START = '2026-12-22T09:00:00.000Z';
const NEXT_MIDNIGHT = Date.parse('2026-12-22T17:00:00Z');

afterEach(async () => {
  vi.unstubAllGlobals();
  await setUiLanguage('en');
});

async function freshEnv(): Promise<TestEnv> {
  const env = setupEnv(START);
  const status = await initStorage();
  expect(status.state).toBe('ready');
  return env;
}

/** Run a whole review session, grading each card with `pick(cardId)`; returns grades given. */
async function runSession(env: TestEnv, pick: (cardId: string, seen: number) => Grade): Promise<{ state: SessionState; graded: string[] }> {
  let st = await startReviewSession();
  const graded: string[] = [];
  const seen = new Map<string, number>();
  while (!isFinished(st)) {
    const id = st.current as string;
    const count = (seen.get(id) ?? 0) + 1;
    seen.set(id, count);
    const g = pick(id, count);
    const r = await gradeCard(id, g);
    graded.push(id);
    st = applyGrade(st, id, g, r.card.due, env.clock.now());
    env.clock.advance(5_000);
  }
  await finishReviewSession();
  return { state: st, graded };
}

describe('start-up', () => {
  it('first run creates settings and meta, and reports ready', async () => {
    const { db } = await freshEnv();
    expect(await db.settings.get(SETTINGS_KEY)).toMatchObject({ uiLanguage: 'en', dailyNewWords: 10 });
    expect(await db.meta.get('meta')).toMatchObject({ contentVersion: '2026.12.22-1', lastExportAt: null });
    expect(getStorageStatus()).toEqual({ state: 'ready' });
  });

  it('applies the stored interface language before the app renders', async () => {
    const env = setupEnv(START);
    await env.db.open();
    // A record written by an older build, before dailyStudyMinutes existed.
    await env.db.settings.put({ glossLanguages: ['vi'], uiLanguage: 'vi', dailyNewWords: 10, showPinyin: true, audioRate: 1, sessionSize: 30 } as unknown as Settings, SETTINGS_KEY);
    expect(getUiLanguage()).toBe('en');
    await initStorage();
    expect(getUiLanguage()).toBe('vi');
  });

  it('without IndexedDB the app still starts, with a typed signal, and writes refuse clearly', async () => {
    setupEnv(START);
    vi.stubGlobal('indexedDB', undefined);
    const status = await initStorage();
    expect(status).toMatchObject({ state: 'unavailable', reason: 'unsupported' });
    expect(getUiLanguage()).toBe('en');
    await expect(completeLesson('l1', null)).rejects.toBeInstanceOf(StorageUnavailableError);
    await expect(gradeCard('w-你好:recognition', 3)).rejects.toBeInstanceOf(StorageUnavailableError);
    vi.unstubAllGlobals();
    expect((await initStorage()).state).toBe('ready'); // recovers once storage works
  });

  it('when IndexedDB refuses to open, reports open-failed instead of crashing', async () => {
    const env = setupEnv(START);
    vi.spyOn(env.db, 'open').mockRejectedValueOnce(Object.assign(new Error('denied'), { name: 'OpenFailedError' }));
    const status = await initStorage();
    expect(status).toMatchObject({ state: 'unavailable', reason: 'open-failed' });
    expect((await initStorage()).state).toBe('ready');
  });
});

describe('daily loop (US1)', () => {
  it('first run: nothing due, foundation recommended, first lesson offered, no streak', async () => {
    await freshEnv();
    const t = await getTodaySummary();
    expect(t).toMatchObject({
      dueCount: 0,
      nextDueAt: null,
      isFirstRun: true,
      primaryAction: 'learn',
      allLessonsComplete: false,
      streak: { current: 0, best: 0, activeToday: false },
    });
    expect(t.recommended?.id).toBe('f-tones');
    expect(t.nextLesson?.id).toBe('l1');
  });

  it('completing a lesson schedules its words for the next local day and counts the day', async () => {
    const env = await freshEnv();
    await startLesson('l1');
    const r = await completeLesson('l1', { correct: 9, total: 10 });
    expect(r.newCards).toHaveLength(5);
    expect(r.newCards.every((c) => c.due === NEXT_MIDNIGHT && c.direction === 'recognition')).toBe(true);
    expect(r.day).toMatchObject({ newWords: 5, lessonsCompleted: 1, active: true });
    expect(r.firstCompletion).toBe(true);

    const t = await getTodaySummary();
    expect(t).toMatchObject({ dueCount: 0, nextDueAt: NEXT_MIDNIGHT, isFirstRun: false, primaryAction: 'learn' });
    expect(t.nextLesson?.id).toBe('l2');
    expect(t.streak).toEqual({ current: 1, best: 1, activeToday: true });
    expect((await queryLessonStatuses(env.ctx)).get('l1')).toBe('completed');

    // Re-taking the lesson creates no cards and adds no new words.
    const again = await completeLesson('l1', { correct: 10, total: 10 });
    expect(again.newCards).toHaveLength(0);
    expect(again.day.newWords).toBe(5);
    expect(again.progress.quizScore).toEqual({ correct: 10, total: 10 });
    expect(await env.db.cards.count()).toBe(5);
  });

  it('the next day: words are due, "again" returns in-session, grades persist, siblings wait, streak 2', async () => {
    const env = await freshEnv();
    await completeLesson('l1', null);
    env.clock.set(NEXT_MIDNIGHT + 2 * HOUR); // 02:00 local next day
    const t = await getTodaySummary();
    expect(t).toMatchObject({ dueCount: 5, nextSessionSize: 5, primaryAction: 'review' });

    const previews = await previewGrades('w-你好:recognition');
    expect(previews.map((p) => p.grade)).toEqual([1, 2, 3, 4]);
    expect(previews[0]?.interval).toEqual({ value: 1, unit: 'minute' });

    const { graded } = await runSession(env, (id, seen) => (id === 'w-你好:recognition' && seen === 1 ? 1 : 3));
    // again → good leaves a ~half-hour learning step, so the card comes back once more in the
    // same session (no "1 more" session later that day), then graduates.
    expect(graded).toHaveLength(7);
    expect(graded.filter((id) => id === 'w-你好:recognition')).toHaveLength(3);
    expect(graded.slice(-2)).toEqual(['w-你好:recognition', 'w-你好:recognition']); // came back after the others

    expect(await env.db.reviewLogs.count()).toBe(7);
    const cards = await env.db.cards.toArray();
    const recognition = new Map(cards.filter((c) => c.direction === 'recognition').map((c) => [c.wordId, c.fsrs.state]));
    expect([...recognition.values()].every((st) => st === CardState.Review)).toBe(true);
    // Reaching Review with a first interval under a week does not unlock listening yet.
    expect(cards.filter((c) => c.direction === 'listening')).toEqual([]);

    const after = await getTodaySummary();
    expect(after.dueCount).toBe(0);
    expect(after.reviewsDoneToday).toBe(7);
    expect(after.nextDueAt).not.toBeNull();
    expect(after.nextDueAt as number).toBeGreaterThan(env.clock.now());
    expect(after.streak).toEqual({ current: 2, best: 2, activeToday: true });
  });

  it('a review log records the before/after schedule', async () => {
    const env = await freshEnv();
    await completeLesson('l1', null);
    env.clock.set(NEXT_MIDNIGHT + HOUR);
    const r = await gradeCard('w-谢谢:recognition', 3, { elapsedMs: 4200.4 });
    expect(r.log).toMatchObject({
      cardId: 'w-谢谢:recognition',
      wordId: 'w-谢谢',
      direction: 'recognition',
      grade: 3,
      stateBefore: CardState.New,
      dueBefore: NEXT_MIDNIGHT,
      dueAfter: r.card.due,
      reviewedAt: NEXT_MIDNIGHT + HOUR,
      elapsedMs: 4200,
    });
    expect(r.unlocked).toBeNull(); // first interval < 7 days: listening waits
    expect(await env.db.reviewLogs.get(r.log.id as number)).toEqual(r.log);
  });

  it('listening unlocks once recognition is in Review with an interval of a week or more; production after listening', async () => {
    const env = await freshEnv();
    await completeLesson('l1', null);
    env.clock.set(NEXT_MIDNIGHT + HOUR);
    const first = await gradeCard('w-谢谢:recognition', 3);
    expect(first.card.fsrs.scheduledDays).toBeLessThan(7);
    expect(first.unlocked).toBeNull();
    env.clock.set(first.card.due + HOUR);
    const second = await gradeCard('w-谢谢:recognition', 3);
    expect(second.card.fsrs.scheduledDays).toBeGreaterThanOrEqual(7);
    expect(second.unlocked?.id).toBe('w-谢谢:listening');
    const today = toDayKey(env.clock.now(), 'Asia/Ho_Chi_Minh');
    expect(toDayKey(second.unlocked!.due, 'Asia/Ho_Chi_Minh') > today).toBe(true); // not today
    env.clock.set(second.unlocked!.due + HOUR);
    const l1 = await gradeCard('w-谢谢:listening', 3);
    expect(l1.unlocked).toBeNull();
    env.clock.set(l1.card.due + HOUR);
    const l2 = await gradeCard('w-谢谢:listening', 3);
    expect(l2.unlocked?.id).toBe('w-谢谢:production');
  });

  it('a grade already given in another tab is not written twice', async () => {
    const env = await freshEnv();
    await completeLesson('l1', null);
    env.clock.set(NEXT_MIDNIGHT + HOUR);
    const seen = (await env.db.cards.get('w-谢谢:recognition'))!.fsrs.lastReviewAt;
    // Tab B grades the card first…
    await gradeCard('w-谢谢:recognition', 3);
    env.clock.advance(5_000);
    // …then tab A, which loaded it before, grades the same appearance.
    const late = await gradeCardIfUnchanged('w-谢谢:recognition', 1, { seenLastReviewAt: seen });
    expect(late.alreadyReviewed).toBe(true);
    expect(await env.db.reviewLogs.count()).toBe(1);
    expect((await env.db.cards.get('w-谢谢:recognition'))!.fsrs.state).toBe(CardState.Review);
    // A card nobody else touched is graded normally.
    const ok = await gradeCardIfUnchanged('w-再见:recognition', 3, { seenLastReviewAt: null });
    expect(ok.alreadyReviewed).toBe(false);
    expect(await env.db.reviewLogs.count()).toBe(2);
  });

  it('abandoning a session keeps every grade given; the next session holds only what is still due', async () => {
    const env = await freshEnv();
    await completeLesson('l1', null);
    env.clock.set(NEXT_MIDNIGHT + HOUR);
    let st = await startReviewSession();
    for (let i = 0; i < 2; i++) {
      const id = st.current as string;
      const r = await gradeCard(id, 3);
      st = applyGrade(st, id, 3, r.card.due, env.clock.now());
    }
    // learner closes the app here
    const resumed = await startReviewSession();
    expect(resumed.cardIds).toHaveLength(3);
    expect(await env.db.reviewLogs.count()).toBe(2);
  });

  it('grading a single review counts the day: an abandoned session keeps the streak', async () => {
    const env = await freshEnv();
    await completeLesson('l1', null); // day 1
    env.clock.set(NEXT_MIDNIGHT + HOUR); // day 2
    const st = await startReviewSession();
    const r = await gradeCard(st.current as string, 3);
    // learner leaves without finishing the session; finishReviewSession is never called
    expect(await env.db.dayActivity.get(toDayKey(env.clock.now(), 'Asia/Ho_Chi_Minh'))).toMatchObject({ reviews: 1, active: true });
    expect((await getTodaySummary()).streak).toEqual({ current: 2, best: 2, activeToday: true });
    expect(r.log.grade).toBe(3);
  });

  it('opening a session without grading anything does not count the day', async () => {
    const env = await freshEnv();
    await completeLesson('l1', null);
    env.clock.set(NEXT_MIDNIGHT + HOUR);
    await startReviewSession();
    expect((await getTodaySummary()).streak).toEqual({ current: 1, best: 1, activeToday: false });
  });

  it('two directions of a word are kept well apart; when they cannot be, one session still clears the day', async () => {
    const env = await freshEnv();
    await completeLesson('l1', null);
    env.clock.set(NEXT_MIDNIGHT + HOUR);
    await runSession(env, () => 3); // recognition → Review (interval < a week)
    env.clock.advance(6 * DAY);
    await runSession(env, () => 3); // interval ≥ a week: listening created
    env.clock.advance(60 * DAY); // everything due now: recognition and listening of each word
    const t = await getTodaySummary();
    expect(t.dueCount).toBe(10);
    expect(t.backlog).toBe(false); // 10 due, session size 30
    // Only 5 words: a listening card can't have 5 other cards between it and its recognition
    // card, so the listening cards follow all the recognition cards — still one session.
    const st = await startReviewSession();
    expect(st.cardIds).toHaveLength(10);
    const words = st.cardIds.map((id) => st.wordOf[id]);
    expect(new Set(words.slice(0, 5)).size).toBe(5);
    expect(new Set(words.slice(5)).size).toBe(5);
    expect(t.nextSessionSize).toBe(10);
    await runSession(env, () => 3);
    expect((await getTodaySummary()).dueCount).toBe(0); // no trailing mini-session
  });

  it('busy day (M-8): the day\'s workload is what was graded today plus what is still due, and the choice of study time sets the bar', async () => {
    const env = await freshEnv();
    await completeLesson('l1', null);
    env.clock.set(NEXT_MIDNIGHT + 10 * HOUR);
    // History: 40 grades this morning at 15 s each (a measured pace) — 10 minutes of review.
    const morning = NEXT_MIDNIGHT + 8 * HOUR;
    await env.db.reviewLogs.bulkAdd(
      Array.from({ length: 40 }, (_, i) => ({
        cardId: 'w-你好:recognition',
        wordId: 'w-你好',
        direction: 'recognition' as const,
        reviewedAt: morning + i * 15_000,
        grade: 3 as Grade,
        stateBefore: CardState.Review,
        dueBefore: morning,
        dueAfter: morning + 3 * DAY,
        elapsedMs: 15_000,
      })),
    );
    // l1's cards are due today: clear them.
    await runSession(env, () => 3);
    let t = await getTodaySummary();
    expect(t.dueCount).toBe(0);
    expect(t.gradedToday).toBeGreaterThanOrEqual(45);
    expect(t.dayReviewMinutes).toBeGreaterThan(10);
    expect(t).toMatchObject({ busyReviewDay: true, state: 'done-busy', primaryAction: 'none', dailyStudyMinutes: 15 });
    // 20 minutes a day: 13 minutes of review still leaves room for a lesson.
    await updateSettings({ dailyStudyMinutes: 20 });
    t = await getTodaySummary();
    expect(t).toMatchObject({ busyReviewDay: false, state: 'lesson', primaryAction: 'learn' });
    // The next day starts afresh.
    await updateSettings({ dailyStudyMinutes: 15 });
    env.clock.advance(DAY);
    t = await getTodaySummary();
    expect(t.gradedToday).toBe(0);
    expect(t.busyReviewDay).toBe(false);
  });

  it('a long absence: the backlog is shown in full and served in session-sized chunks', async () => {
    const env = await freshEnv();
    await updateSettings({ sessionSize: 10, dailyNewWords: 50 });
    for (const l of ['l1', 'l2', 'l3']) await completeLesson(l, null);
    env.clock.set(NEXT_MIDNIGHT + HOUR);
    while ((await getTodaySummary()).dueCount > 0) await runSession(env, () => 3); // first reviews
    env.clock.advance(6 * DAY);
    // Clear the day (sessions of 10): intervals reach a week and the listening cards are created.
    while ((await getTodaySummary()).dueCount > 0) await runSession(env, () => 3);
    env.clock.advance(400 * DAY);
    const t = await getTodaySummary();
    expect(t.dueCount).toBe(30); // 15 recognition + 15 listening
    expect(t.nextSessionSize).toBe(10);
    expect(t.backlog).toBe(true);
    let sessions = 0;
    while ((await getTodaySummary()).dueCount > 0) {
      const { graded } = await runSession(env, () => 3);
      expect(new Set(graded).size).toBeLessThanOrEqual(10);
      sessions++;
      expect(sessions).toBeLessThan(10);
    }
    expect(sessions).toBeGreaterThanOrEqual(3);
  });
});

describe('daily new-word limit (FR-003)', () => {
  it('is reached exactly at the limit and the learner may continue', async () => {
    const env = await freshEnv();
    await updateSettings({ dailyNewWords: 5 });
    expect(await queryNewWordLimit(env.ctx, 'l1')).toMatchObject({ reached: false, wouldExceed: false, remaining: 5 });
    await completeLesson('l1', null);
    expect(await queryNewWordLimit(env.ctx, 'l2')).toMatchObject({ newWordsToday: 5, reached: true, wouldExceed: true, remaining: 0 });
    expect((await getTodaySummary()).newWords.reached).toBe(true);
    const over = await completeLesson('l2', null); // continued deliberately
    expect(over.newWords).toMatchObject({ newWordsToday: 10, reached: true });
    env.clock.advance(DAY);
    expect(await queryNewWordLimit(env.ctx, 'l3')).toMatchObject({ newWordsToday: 0, reached: false });
  });
});

describe('atomic, durable writes', () => {
  it('a grade is visible to a separate connection as soon as gradeCard resolves', async () => {
    const env = await freshEnv();
    await completeLesson('l1', null);
    env.clock.set(NEXT_MIDNIGHT + HOUR);
    const r = await gradeCard('w-再见:recognition', 4);
    const other = new EChineseDB(env.db.name);
    await other.open();
    expect(await other.cards.get('w-再见:recognition')).toEqual(r.card);
    expect(await other.reviewLogs.count()).toBe(1);
    other.close();
  });

  it('if any part of grading fails, nothing of it is stored', async () => {
    const env = await freshEnv();
    await completeLesson('l1', null);
    env.clock.set(NEXT_MIDNIGHT + HOUR);
    const before = await env.db.cards.get('w-再见:recognition');
    const dayBefore = await env.db.dayActivity.toArray();
    const failing = () => {
      throw new Error('disk full');
    };
    env.db.reviewLogs.hook('creating', failing);
    await expect(gradeCard('w-再见:recognition', 3)).rejects.toThrow('disk full');
    env.db.reviewLogs.hook('creating').unsubscribe(failing);
    expect(await env.db.cards.get('w-再见:recognition')).toEqual(before);
    expect(await env.db.cards.count()).toBe(5); // no sibling either
    expect(await env.db.dayActivity.toArray()).toEqual(dayBefore);
    expect(await env.db.reviewLogs.count()).toBe(0);
  });

  it('a lesson completion that fails midway leaves no cards behind', async () => {
    const env = await freshEnv();
    const failing = () => {
      throw new Error('boom');
    };
    env.db.dayActivity.hook('creating', failing);
    await expect(completeLesson('l1', null)).rejects.toThrow('boom');
    env.db.dayActivity.hook('creating').unsubscribe(failing);
    expect(await env.db.cards.count()).toBe(0);
    expect(await env.db.lessonProgress.count()).toBe(0);
  });
});

describe('clock and time-zone changes', () => {
  it('a device clock moved backwards never loses a grade or schedules into the past', async () => {
    const env = await freshEnv();
    await completeLesson('l1', null);
    env.clock.set(NEXT_MIDNIGHT + HOUR);
    const first = await gradeCard('w-你好:recognition', 1); // learning
    env.clock.advance(-3 * DAY); // clock jumps back
    const second = await gradeCard('w-你好:recognition', 3);
    expect(second.log.reviewedAt).toBeGreaterThanOrEqual(first.log.reviewedAt);
    expect(second.card.due).toBeGreaterThanOrEqual(second.log.reviewedAt);
    expect(await env.db.reviewLogs.count()).toBe(2);
    for (const p of await previewGrades('w-你好:recognition')) expect(p.interval.value).toBeGreaterThan(0);
    const t = await getTodaySummary();
    // Real activity: lesson on the 22nd, grades on the 23rd. While the clock says the 20th,
    // those days lie in the "future": not part of the current streak (which is just the grade
    // given "today"), but kept in the best streak, and nothing is deleted.
    expect(t.streak).toEqual({ current: 1, best: 2, activeToday: true });
    env.clock.advance(3 * DAY); // clock corrected
    expect((await getTodaySummary()).streak.current).toBe(2);
  });

  it('flying west across the date line does not break due counts or the streak', async () => {
    const env = await freshEnv();
    await completeLesson('l1', null); // 16:00 on the 22nd in Ho Chi Minh City
    env.clock.setTimeZone('America/Los_Angeles'); // now 01:00 on the 22nd there
    const t = await getTodaySummary();
    expect(t.today).toBe('2026-12-22');
    expect(t.streak).toMatchObject({ current: 1, activeToday: true });
    // The cards fall due at 00:00 on the 23rd in HCM = 09:00 on the 22nd in LA, i.e. on the
    // learner's new "today": day-based cards are due for the whole local day they fall on.
    expect(t.dueCount).toBe(5);
    const r = await gradeCard('w-你好:recognition', 3);
    expect(r.card.due).toBeGreaterThan(env.clock.now());
    expect(r.log.reviewedAt).toBe(env.clock.now());
    env.clock.set(NEXT_MIDNIGHT + 30 * MINUTE);
    expect((await getTodaySummary()).dueCount).toBe(4);
  });
});

describe('foundation, characters, settings', () => {
  it('a drill stores its score, completes the foundation unit and counts the day', async () => {
    const env = await freshEnv();
    const r = await recordDrill('u-tones', 'tone-drill', { correct: 8, total: 10 });
    expect(r.progress).toMatchObject({ lessonId: 'f-tones', status: 'completed', quizScore: { correct: 8, total: 10 } });
    expect(await env.db.drillResults.get(r.resultId)).toMatchObject({ unitId: 'u-tones', correct: 8, total: 10 });
    const t = await getTodaySummary();
    expect(t.streak.activeToday).toBe(true);
    expect(t.recommended?.id).toBe('l1');
    expect(t.nextFoundation).toBeNull();
    await expect(recordDrill('u-nope', 'tone-drill', { correct: 1, total: 1 })).rejects.toBeInstanceOf(UnknownContentError);
  });

  it('a non-drill foundation unit can be marked complete', async () => {
    await freshEnv();
    expect(await completeFoundationUnit('u-tones')).toMatchObject({ lessonId: 'f-tones', status: 'completed' });
  });

  it('character practice is recorded and counted in progress', async () => {
    const env = await freshEnv();
    await recordCharacterPractice('爱', 2);
    const r = await recordCharacterPractice('爱', 0);
    expect(r).toMatchObject({ timesPractised: 2, bestMistakes: 0 });
    expect((await queryProgressStats(env.ctx)).charactersPractised).toBe(1);
  });

  it('settings changes take effect at once, including the interface language', async () => {
    await freshEnv();
    const s = await updateSettings({ uiLanguage: 'vi', showPinyin: false });
    expect(s).toMatchObject({ uiLanguage: 'vi', showPinyin: false });
    expect(getUiLanguage()).toBe('vi');
    await expect(updateSettings({ dailyNewWords: 0 })).rejects.toBeInstanceOf(InvalidSettingsError);
  });

  it('unknown ids are rejected', async () => {
    await freshEnv();
    await expect(completeLesson('nope', null)).rejects.toBeInstanceOf(UnknownContentError);
    await expect(startLesson('nope')).rejects.toBeInstanceOf(UnknownContentError);
    await expect(gradeCard('w-nope:recognition', 3)).rejects.toBeInstanceOf(UnknownContentError);
  });
});

describe('word and progress read models', () => {
  it('word status per direction, statuses for the list, and progress figures', async () => {
    const env = await freshEnv();
    expect((await queryWordStatus(env.ctx, 'w-你好')).status).toBe('not-started');
    await completeLesson('l1', null);
    env.clock.set(NEXT_MIDNIGHT + HOUR);
    await gradeCard('w-你好:recognition', 3);
    const detail = await queryWordStatus(env.ctx, 'w-你好');
    expect(detail.status).toBe('learning');
    expect(detail.learned).toBe(true);
    expect(detail.directions.map((d) => d.direction)).toEqual(['recognition', 'listening', 'production']);
    expect(detail.directions[0]?.card?.state).toBe(CardState.Review);
    expect(detail.directions[1]?.card).toBeNull(); // listening waits for a week-long interval
    expect(detail.directions[2]?.card).toBeNull();
    const statuses = await queryWordStatuses(env.ctx);
    expect(statuses.get('w-你好')).toBe('learning');
    expect(statuses.get('w-爱')).toBe('not-started');
    const p = await queryProgressStats(env.ctx);
    expect(p).toMatchObject({ wordsLearned: 5, totalWords: 15, reviewsTotal: 1 });
    expect(p.hskCompletion).toBeCloseTo(5 / 15);
    expect(p.accuracy.ratio).toBeNull(); // the only review was of a New card
  });
});
