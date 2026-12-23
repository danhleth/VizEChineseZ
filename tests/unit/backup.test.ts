import { afterEach, describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  backupFileName,
  decodeBackup,
  encodeBackup,
  serializeBackup,
  type BackupFile,
} from '@/core/backup';
import { DAY, HOUR } from '@/core/clock';
import { applyGrade, isFinished } from '@/core/session';
import type { KnownContentIds, LearnerSnapshot } from '@/core/types';
import {
  completeLesson,
  exportBackup,
  finishReviewSession,
  gradeCard,
  importBackup,
  initStorage,
  knownContentIds,
  queryHasLearnerState,
  readSnapshot,
  recordCharacterPractice,
  recordDrill,
  startLesson,
  startReviewSession,
  updateSettings,
} from '@/db';
import { queryProgressStats, queryTodaySummary } from '@/db/queries';
import { getUiLanguage, setUiLanguage } from '@/i18n';
import { content, setupEnv, type TestEnv } from './fixtures';

const START = '2026-12-22T09:00:00.000Z';
const known: KnownContentIds = knownContentIds(content);

afterEach(async () => {
  await setUiLanguage('en');
});

/** A learner with a bit of everything: settings, lessons, reviews (incl. lapses), drills, characters, days. */
async function buildHistory(env: TestEnv): Promise<void> {
  await initStorage();
  await updateSettings({ glossLanguages: ['vi'], uiLanguage: 'vi', dailyNewWords: 20, showPinyin: false, audioRate: 0.75, sessionSize: 15, dailyStudyMinutes: 30 });
  await recordDrill('u-tones', 'tone-drill', { correct: 7, total: 10 });
  await startLesson('l1');
  await completeLesson('l1', { correct: 9, total: 10 });
  await startLesson('l2');
  await completeLesson('l2', { correct: 10, total: 10 });
  await startLesson('l3'); // started, not completed
  await recordCharacterPractice('你', 3);
  await recordCharacterPractice('你', 1);
  for (let d = 1; d <= 6; d++) {
    env.clock.advance(DAY);
    let st = await startReviewSession();
    let i = 0;
    while (!isFinished(st)) {
      const id = st.current as string;
      const g = (i++ % 5 === 0 ? 1 : 3) as 1 | 3;
      const r = await gradeCard(id, g, { elapsedMs: 1000 + i });
      st = applyGrade(st, id, g, r.card.due, env.clock.now());
      env.clock.advance(70_000);
    }
    await finishReviewSession();
  }
}

function snapshotFile(snapshot: LearnerSnapshot): BackupFile {
  return encodeBackup(snapshot, { exportedAt: Date.parse(START), appVersion: '1.0.0', contentVersion: '2026.12.22-1' });
}

describe('codec', () => {
  it('file name', () => {
    expect(backupFileName('2026-12-22')).toBe('echinesez-backup-2026-12-22.json');
  });

  it('encode → JSON → decode is exact', async () => {
    const env = setupEnv(START);
    await buildHistory(env);
    const snapshot = await readSnapshot(env.db);
    expect(snapshot.cards.length).toBeGreaterThan(10);
    expect(snapshot.reviewLogs.length).toBeGreaterThan(20);
    const text = serializeBackup(snapshotFile(snapshot));
    const decoded = decodeBackup(text, known);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.snapshot).toEqual(snapshot);
    expect(decoded.dropped.total).toBe(0);
  });

  it('the file has the contract shape with ISO timestamps and nothing else', async () => {
    const env = setupEnv(START);
    await buildHistory(env);
    const file = JSON.parse((await exportBackup()).text) as Record<string, unknown>;
    expect(Object.keys(file).sort()).toEqual(['appVersion', 'contentVersion', 'data', 'exportedAt', 'format', 'formatVersion']);
    expect(file.format).toBe(BACKUP_FORMAT);
    expect(file.formatVersion).toBe(BACKUP_FORMAT_VERSION);
    const data = file.data as Record<string, unknown>;
    expect(Object.keys(data).sort()).toEqual(
      ['cards', 'characterPractice', 'dayActivity', 'drillResults', 'lessonProgress', 'meta', 'reviewLogs', 'settings'].sort(),
    );
    const card = (data.cards as Record<string, unknown>[])[0] as Record<string, unknown>;
    expect(card.due).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect((card.fsrs as Record<string, unknown>).dueAt).toBe(card.due);
  });
});

describe('daily study time (added after format version 1)', () => {
  it('is exported with the other settings and restored', async () => {
    const env = setupEnv(START);
    await buildHistory(env);
    const file = JSON.parse((await exportBackup()).text) as { formatVersion: number; data: { settings: Record<string, unknown> } };
    expect(file.data.settings.dailyStudyMinutes).toBe(30);
    expect(file.formatVersion).toBe(1); // an optional field with a default needs no new version
    const decoded = decodeBackup(JSON.stringify(file), known);
    expect(decoded.ok && decoded.snapshot.settings?.dailyStudyMinutes).toBe(30);
  });

  it('a backup made before the setting existed imports as 15 minutes', async () => {
    const env = setupEnv(START);
    await buildHistory(env);
    const file = JSON.parse((await exportBackup()).text) as { data: { settings: Record<string, unknown> } };
    delete file.data.settings.dailyStudyMinutes;
    const decoded = decodeBackup(JSON.stringify(file), known);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.snapshot.settings).toMatchObject({ dailyStudyMinutes: 15, sessionSize: 15, uiLanguage: 'vi' });
  });

  it('only 15, 20 or 30 is accepted', async () => {
    const env = setupEnv(START);
    await buildHistory(env);
    const file = JSON.parse((await exportBackup()).text) as { data: { settings: Record<string, unknown> } };
    file.data.settings.dailyStudyMinutes = 25;
    const decoded = decodeBackup(JSON.stringify(file), known);
    expect(decoded.ok).toBe(false);
  });
});

describe('export → clear → import round trip (SC-008)', () => {
  it('restores settings, lessons, every schedule, history, streak and statistics exactly', async () => {
    const env = setupEnv(START);
    await buildHistory(env);
    const exported = await exportBackup();
    const before = await readSnapshot(env.db);
    expect(before.meta?.lastExportAt).toBe(exported.exportedAt);
    const todayBefore = await queryTodaySummary(env.ctx);
    const statsBefore = await queryProgressStats(env.ctx);

    // "Clear all site data": a brand-new database, a fresh start-up.
    await env.db.delete();
    const fresh = setupEnv(START);
    fresh.clock.set(env.clock.now());
    await initStorage();
    await setUiLanguage('en');
    expect(await queryHasLearnerState(fresh.ctx)).toBe(false);

    const result = await importBackup(exported.text);
    expect(result).toMatchObject({ ok: true, dropped: { total: 0 } });
    expect(await readSnapshot(fresh.db)).toEqual(before);
    expect(await queryTodaySummary(fresh.ctx)).toEqual(todayBefore);
    expect(await queryProgressStats(fresh.ctx)).toEqual(statsBefore);
    expect(getUiLanguage()).toBe('vi'); // imported interface language applied
  });

  it('exporting changes nothing but meta.lastExportAt', async () => {
    const env = setupEnv(START);
    await buildHistory(env);
    const before = await readSnapshot(env.db);
    env.clock.advance(HOUR);
    await exportBackup();
    const after = await readSnapshot(env.db);
    expect({ ...after, meta: null }).toEqual({ ...before, meta: null });
    expect(after.meta).toEqual({ ...before.meta, lastExportAt: env.clock.now() });
  });

  it('import replaces existing progress entirely (no merge)', async () => {
    const env = setupEnv(START);
    await initStorage();
    await completeLesson('l1', null);
    const small = (await exportBackup()).text;
    await completeLesson('l2', null);
    await recordCharacterPractice('爱', 0);
    expect(await queryHasLearnerState(env.ctx)).toBe(true);
    const r = await importBackup(small);
    expect(r.ok).toBe(true);
    expect(await env.db.cards.count()).toBe(5);
    expect(await env.db.characterPractice.count()).toBe(0);
    expect((await env.db.lessonProgress.toArray()).map((p) => p.lessonId)).toEqual(['l1']);
  });
});

describe('rejections leave state untouched (FR-026)', () => {
  async function withState(): Promise<{ env: TestEnv; good: BackupFile; before: LearnerSnapshot }> {
    const env = setupEnv(START);
    await buildHistory(env);
    const good = JSON.parse((await exportBackup()).text) as BackupFile;
    // Make current state differ from the file so an accidental import would show.
    await completeLesson('l3', null);
    return { env, good, before: await readSnapshot(env.db) };
  }

  const mutate = (file: BackupFile, fn: (f: Record<string, any>) => void): string => {
    const copy = structuredClone(file) as Record<string, any>;
    fn(copy);
    return JSON.stringify(copy);
  };

  it.each<[string, (good: BackupFile) => string, string]>([
    ['not JSON', () => '{"format": "echinesez-backup", ', 'not-json'],
    ['empty file', () => '', 'not-json'],
    ['a JSON array', () => '[]', 'wrong-format'],
    ['wrong format tag', (g) => mutate(g, (f) => (f.format = 'anki-deck')), 'wrong-format'],
    ['future version', (g) => mutate(g, (f) => (f.formatVersion = BACKUP_FORMAT_VERSION + 1)), 'future-version'],
    ['version 0', (g) => mutate(g, (f) => (f.formatVersion = 0)), 'invalid-record'],
    ['one review log with grade 5', (g) => mutate(g, (f) => (f.data.reviewLogs[3].grade = 5)), 'invalid-record'],
    ['one card with a non-ISO due date', (g) => mutate(g, (f) => (f.data.cards[0].due = 'tomorrow')), 'invalid-record'],
    ['card id not matching word and direction', (g) => mutate(g, (f) => (f.data.cards[0].id = 'w-爱:recognition')), 'invalid-record'],
    ['duplicate card', (g) => mutate(g, (f) => f.data.cards.push(f.data.cards[0])), 'invalid-record'],
    ['settings out of range', (g) => mutate(g, (f) => (f.data.settings.sessionSize = 500)), 'invalid-record'],
    ['bad day key', (g) => mutate(g, (f) => (f.data.dayActivity[0].day = '2026-02-30')), 'invalid-record'],
    ['missing table', (g) => mutate(g, (f) => delete f.data.drillResults), 'invalid-record'],
    ['negative stability', (g) => mutate(g, (f) => (f.data.cards[1].fsrs.stability = -1)), 'invalid-record'],
  ])('rejects %s', async (_label, make, kind) => {
    const { env, good, before } = await withState();
    const result = await importBackup(make(good));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe(kind);
    expect(await readSnapshot(env.db)).toEqual(before);
  });

  it('reports where an invalid record is', () => {
    const d = decodeBackup(
      JSON.stringify({ format: BACKUP_FORMAT, formatVersion: 1, exportedAt: START, appVersion: '1', contentVersion: null, data: { settings: null, meta: null, cards: [], reviewLogs: [{ id: 1 }], lessonProgress: [], characterPractice: [], drillResults: [], dayActivity: [] } }),
      known,
    );
    expect(d.ok).toBe(false);
    if (!d.ok && d.error.kind === 'invalid-record') expect(d.error.path).toMatch(/^data\.reviewLogs\.0\./);
  });

  it('an import interrupted mid-write rolls back completely', async () => {
    const { env, good, before } = await withState();
    const failing = () => {
      throw new Error('quota exceeded');
    };
    env.db.dayActivity.hook('creating', failing); // last table written: everything before it is undone
    const result = await importBackup(JSON.stringify(good));
    env.db.dayActivity.hook('creating').unsubscribe(failing);
    expect(result).toMatchObject({ ok: false, error: { kind: 'write-failed' } });
    expect(await readSnapshot(env.db)).toEqual(before);
  });
});

describe('content that no longer exists', () => {
  it('records for removed words, lessons, characters and units are dropped and counted, not fatal', async () => {
    const env = setupEnv(START);
    await buildHistory(env);
    const file = JSON.parse((await exportBackup()).text) as BackupFile;
    const cardsOf你好 = file.data.cards.filter((c) => c.wordId === 'w-你好').length;
    const logsOf你好 = file.data.reviewLogs.filter((l) => l.wordId === 'w-你好').length;
    const reduced: KnownContentIds = {
      wordIds: new Set([...known.wordIds].filter((w) => w !== 'w-你好')),
      lessonIds: new Set([...known.lessonIds].filter((l) => l !== 'l2')),
      chars: new Set([...known.chars].filter((c) => c !== '你')),
      unitIds: new Set(),
    };
    const d = decodeBackup(JSON.stringify(file), { ...reduced, unitIds: new Set(['u-other']) });
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    expect(d.dropped).toEqual({
      cards: cardsOf你好,
      reviewLogs: logsOf你好,
      lessonProgress: 1,
      characterPractice: 1,
      drillResults: 1,
      total: cardsOf你好 + logsOf你好 + 3,
    });
    expect(d.snapshot.cards.some((c) => c.wordId === 'w-你好')).toBe(false);
    expect(d.snapshot.dayActivity).toEqual(file.data.dayActivity);
  });

  it('an empty id set means "content unknown" and drops nothing', async () => {
    const env = setupEnv(START);
    await buildHistory(env);
    const text = (await exportBackup()).text;
    const empty: KnownContentIds = { wordIds: new Set(), lessonIds: new Set(), chars: new Set(), unitIds: new Set() };
    const d = decodeBackup(text, empty);
    expect(d.ok && d.dropped.total).toBe(0);
  });
});
