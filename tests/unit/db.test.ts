import { beforeEach, describe, expect, it } from 'vitest';
import { createCard } from '@/core/cards';
import { DAY, HOUR } from '@/core/clock';
import { browserUiLanguage, defaultSettings, type Settings } from '@/core/types';
import { EChineseDB, SCHEMA_VERSION } from '@/db';
import {
  addCards,
  appendReviewLog,
  bestScore,
  bumpDay,
  ensureMeta,
  ensureSettings,
  getAllDays,
  getCardsOfWord,
  getDueCards,
  getMeta,
  InvalidSettingsError,
  markLessonCompleted,
  markLessonStarted,
  readSettings,
  recordPractice,
  setLastExportAt,
  validateSettings,
  writeSettings,
  addDrillResult,
  getDrillResultsOfUnit,
  getReviewLogsOfCard,
} from '@/db/repos';
import { SETTINGS_KEY } from '@/db/schema';
import { sharedScheduler } from './fixtures';

const NOW = Date.parse('2026-12-22T09:00:00Z');
let db: EChineseDB;
let n = 0;

beforeEach(async () => {
  db = new EChineseDB(`db-test-${++n}`);
  await db.open();
});

describe('schema', () => {
  it('has every learner-state table with the indexes the queries use', () => {
    const tables = Object.fromEntries(db.tables.map((t) => [t.name, t.schema]));
    expect(Object.keys(tables).sort()).toEqual(
      ['cards', 'characterPractice', 'dayActivity', 'drillResults', 'lessonProgress', 'meta', 'reviewLogs', 'settings'].sort(),
    );
    expect(tables.cards?.primKey.keyPath).toBe('id');
    expect(tables.cards?.indexes.map((i) => i.name).sort()).toEqual(['due', 'wordId']);
    expect(tables.reviewLogs?.primKey.auto).toBe(true);
    expect(tables.reviewLogs?.indexes.map((i) => i.name).sort()).toEqual(['cardId', 'reviewedAt', 'wordId']);
    expect(tables.dayActivity?.primKey.keyPath).toBe('day');
    expect(tables.settings?.primKey.keyPath).toBeNull(); // outbound singleton
    expect(db.verno).toBe(SCHEMA_VERSION);
  });
});

describe('settings', () => {
  it('first read creates the defaults record', async () => {
    expect(await db.settings.get(SETTINGS_KEY)).toBeUndefined();
    expect(await readSettings(db)).toEqual(defaultSettings); // read alone does not write
    expect(await db.settings.count()).toBe(0);
    expect(await ensureSettings(db)).toEqual(defaultSettings);
    expect(await db.settings.get(SETTINGS_KEY)).toEqual(defaultSettings);
  });

  it('a fresh install can start from other first-run settings (the browser language)', async () => {
    const first = { ...defaultSettings, uiLanguage: browserUiLanguage('vi-VN') };
    expect(await ensureSettings(db, first)).toMatchObject({ uiLanguage: 'vi' });
    // Once stored, the stored choice wins over any later first-run value.
    expect(await ensureSettings(db, { ...defaultSettings, uiLanguage: 'en' })).toMatchObject({ uiLanguage: 'vi' });
  });

  it('browser language: Vietnamese for vi*, otherwise English', () => {
    expect(browserUiLanguage('vi')).toBe('vi');
    expect(browserUiLanguage('vi-VN')).toBe('vi');
    expect(browserUiLanguage('VI-vn')).toBe('vi');
    expect(browserUiLanguage('en-US')).toBe('en');
    expect(browserUiLanguage('fr')).toBe('en');
    expect(browserUiLanguage(undefined)).toBe('en');
    expect(browserUiLanguage('')).toBe('en');
  });

  it('defaults match the data model', () => {
    expect(defaultSettings).toEqual({
      glossLanguages: ['en', 'vi'],
      uiLanguage: 'en',
      dailyNewWords: 10,
      showPinyin: true,
      audioRate: 1,
      sessionSize: 30,
      dailyStudyMinutes: 15,
    });
  });

  it('writes valid changes and keeps the rest', async () => {
    const next = await writeSettings(db, { uiLanguage: 'vi', glossLanguages: ['vi'], audioRate: 0.75 });
    expect(next).toEqual({ ...defaultSettings, uiLanguage: 'vi', glossLanguages: ['vi'], audioRate: 0.75 });
    expect(await readSettings(db)).toEqual(next);
  });

  it.each<[string, Partial<Settings>]>([
    ['no gloss language', { glossLanguages: [] }],
    ['duplicate gloss language', { glossLanguages: ['en', 'en'] }],
    ['daily words 0', { dailyNewWords: 0 }],
    ['daily words 51', { dailyNewWords: 51 }],
    ['daily words 2.5', { dailyNewWords: 2.5 }],
    ['audio rate 0.4', { audioRate: 0.4 }],
    ['audio rate 1.3', { audioRate: 1.3 }],
    ['session size 9', { sessionSize: 9 }],
    ['session size 101', { sessionSize: 101 }],
    ['unknown ui language', { uiLanguage: 'fr' as never }],
  ])('rejects %s and stores nothing', async (_label, patch) => {
    await ensureSettings(db);
    await expect(writeSettings(db, patch)).rejects.toBeInstanceOf(InvalidSettingsError);
    expect(await readSettings(db)).toEqual(defaultSettings);
  });

  it('accepts the range limits exactly', () => {
    expect(() => validateSettings({ ...defaultSettings, dailyNewWords: 1, audioRate: 0.5, sessionSize: 10 })).not.toThrow();
    expect(() => validateSettings({ ...defaultSettings, dailyNewWords: 50, audioRate: 1.25, sessionSize: 100 })).not.toThrow();
  });

  it('tolerates a stored record from an older build missing a field', async () => {
    const { sessionSize: _omit, ...old } = defaultSettings;
    await db.settings.put(old as Settings, SETTINGS_KEY);
    expect(await readSettings(db)).toEqual(defaultSettings);
  });
});

describe('cards', () => {
  it('due query uses the learner day and the due index', async () => {
    const s = await sharedScheduler();
    const tz = 'Asia/Ho_Chi_Minh';
    await addCards(db, [
      createCard(s, 'w-a', 'recognition', NOW, NOW - HOUR), // due
      createCard(s, 'w-b', 'recognition', NOW, Date.parse('2026-12-22T16:59:00Z')), // later today local → due
      createCard(s, 'w-c', 'recognition', NOW, Date.parse('2026-12-22T17:00:00Z')), // tomorrow local
      createCard(s, 'w-d', 'recognition', NOW, NOW + 30 * DAY),
    ]);
    const due = await getDueCards(db, NOW, tz);
    expect(due.map((c) => c.wordId).sort()).toEqual(['w-a', 'w-b']);
    expect((await getCardsOfWord(db, 'w-c')).map((c) => c.id)).toEqual(['w-c:recognition']);
  });

  it('adding a duplicate card id fails (and the transaction can roll back)', async () => {
    const s = await sharedScheduler();
    const card = createCard(s, 'w-a', 'recognition', NOW, NOW);
    await addCards(db, [card]);
    await expect(addCards(db, [card])).rejects.toThrow();
  });
});

describe('review logs and drills', () => {
  it('appends with increasing ids; per-card history is chronological', async () => {
    const base = { cardId: 'w-a:recognition', wordId: 'w-a', direction: 'recognition' as const, grade: 3 as const, stateBefore: 0 as const, dueBefore: NOW, dueAfter: NOW + DAY, elapsedMs: 0 };
    const id1 = await appendReviewLog(db, { ...base, reviewedAt: NOW + 2 });
    const id2 = await appendReviewLog(db, { ...base, reviewedAt: NOW + 1 });
    expect(id2).toBeGreaterThan(id1);
    expect((await getReviewLogsOfCard(db, 'w-a:recognition')).map((l) => l.id)).toEqual([id2, id1]);
    await addDrillResult(db, { unitId: 'u', kind: 'tone-drill', takenAt: NOW, correct: 8, total: 10 });
    expect(await getDrillResultsOfUnit(db, 'u')).toHaveLength(1);
  });
});

describe('lesson progress', () => {
  it('start never downgrades; completion keeps the first time and the best score', async () => {
    await markLessonStarted(db, 'l1', NOW);
    const first = await markLessonCompleted(db, 'l1', { correct: 7, total: 10 }, NOW + HOUR);
    expect(first.firstCompletion).toBe(true);
    expect(await markLessonStarted(db, 'l1', NOW + 2 * HOUR)).toMatchObject({ status: 'completed' });
    const worse = await markLessonCompleted(db, 'l1', { correct: 3, total: 10 }, NOW + DAY);
    expect(worse.firstCompletion).toBe(false);
    expect(worse.record).toEqual({ lessonId: 'l1', status: 'completed', startedAt: NOW, completedAt: NOW + HOUR, quizScore: { correct: 7, total: 10 } });
    const better = await markLessonCompleted(db, 'l1', { correct: 10, total: 10 }, NOW + 2 * DAY);
    expect(better.record.quizScore).toEqual({ correct: 10, total: 10 });
  });

  it('bestScore compares ratios, then size', () => {
    expect(bestScore(null, { correct: 1, total: 2 })).toEqual({ correct: 1, total: 2 });
    expect(bestScore({ correct: 4, total: 8 }, { correct: 5, total: 10 })).toEqual({ correct: 5, total: 10 });
    expect(bestScore({ correct: 9, total: 10 }, { correct: 5, total: 10 })).toEqual({ correct: 9, total: 10 });
  });
});

describe('day activity, character practice, meta', () => {
  it('bumpDay accumulates and never un-sets active', async () => {
    await bumpDay(db, '2026-12-22', { newWords: 5, lessonsCompleted: 1, active: true });
    await bumpDay(db, '2026-12-22', { reviews: 3 });
    expect(await getAllDays(db)).toEqual([{ day: '2026-12-22', newWords: 5, reviews: 3, lessonsCompleted: 1, active: true }]);
  });

  it('character practice counts times and keeps the fewest mistakes', async () => {
    await recordPractice(db, '爱', 3, NOW);
    await recordPractice(db, '爱', 1, NOW + HOUR);
    const r = await recordPractice(db, '爱', 2, NOW - DAY); // clock moved back: last time never goes back
    expect(r).toEqual({ char: '爱', timesPractised: 3, lastPractisedAt: NOW + HOUR, bestMistakes: 1 });
  });

  it('meta is created once and tracks content version and last export', async () => {
    const m = await ensureMeta(db, '2026.12.22-1', NOW);
    expect(m).toEqual({ schemaVersion: SCHEMA_VERSION, contentVersion: '2026.12.22-1', createdAt: NOW, lastExportAt: null });
    expect(await ensureMeta(db, '2026.12.23-1', NOW + DAY)).toMatchObject({ createdAt: NOW, contentVersion: '2026.12.23-1' });
    await setLastExportAt(db, NOW + 2 * DAY, 'x');
    expect(await getMeta(db)).toMatchObject({ createdAt: NOW, lastExportAt: NOW + 2 * DAY });
  });
});

describe('persistent storage request', () => {
  it('never throws and reports false when the Storage API is absent or fails', async () => {
    const { requestPersistentStorage } = await import('@/db');
    const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    try {
      Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
      await expect(requestPersistentStorage()).resolves.toBe(false);
      Object.defineProperty(globalThis, 'navigator', {
        value: { storage: { persist: () => Promise.reject(new Error('denied')) } },
        configurable: true,
      });
      await expect(requestPersistentStorage()).resolves.toBe(false);
      Object.defineProperty(globalThis, 'navigator', {
        value: { storage: { persisted: () => Promise.resolve(false), persist: () => Promise.resolve(true) } },
        configurable: true,
      });
      await expect(requestPersistentStorage()).resolves.toBe(true);
    } finally {
      if (original) Object.defineProperty(globalThis, 'navigator', original);
    }
  });
});
