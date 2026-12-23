// Backup codec (contracts/backup-format.md). Pure: turns a learner snapshot into the file
// object and back, validates with zod, migrates older format versions, and drops records
// whose content ids no longer exist. Storage side: src/db/backup.ts.

import { z } from 'zod';
import { isDayKey } from './day';
import {
  settingsLimits,
  type CardState,
  type DayActivity,
  type Direction,
  type Grade,
  type KnownContentIds,
  type LearnerSnapshot,
  type ReviewCard,
  type ReviewLogEntry,
} from './types';

export const BACKUP_FORMAT = 'echinesez-backup';
export const BACKUP_FORMAT_VERSION = 1;

export function backupFileName(day: string): string {
  return `echinesez-backup-${day}.json`;
}

// ── Schemas (file representation: ISO-8601 timestamps) ──────────────────────────────────────

const iso = z.iso.datetime({ offset: true });
const count = z.int().min(0);
const direction = z.enum(['recognition', 'listening', 'production']);
const cardState = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);
const grade = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
const finite = z.number().refine(Number.isFinite, 'must be finite');

const fsrsSchema = z.looseObject({
  cardId: z.string().min(1),
  state: cardState,
  scheduleStatus: z.string(),
  stability: finite.min(0),
  stabilityFast: finite.min(0),
  difficulty: finite.min(0),
  reps: count,
  lapses: count,
  scheduledDays: finite.min(0),
  learningStep: count,
  dueAt: iso,
  lastReviewAt: iso.nullable(),
});

const cardSchema = z
  .object({
    id: z.string().min(1),
    wordId: z.string().min(1),
    direction,
    due: iso,
    fsrs: fsrsSchema,
    createdAt: iso,
  })
  .refine((c) => c.id === `${c.wordId}:${c.direction}`, { message: 'id must be wordId:direction', path: ['id'] })
  .refine((c) => c.fsrs.cardId === c.id, { message: 'fsrs.cardId must equal id', path: ['fsrs', 'cardId'] })
  .refine((c) => Date.parse(c.due) === Date.parse(c.fsrs.dueAt), { message: 'due must equal fsrs.dueAt', path: ['due'] });

const reviewLogSchema = z.object({
  id: z.int().min(1),
  cardId: z.string().min(1),
  wordId: z.string().min(1),
  direction,
  reviewedAt: iso,
  grade,
  stateBefore: cardState,
  dueBefore: iso,
  dueAfter: iso,
  elapsedMs: count,
});

const quizScoreSchema = z
  .object({ correct: count, total: count })
  .refine((s) => s.correct <= s.total, { message: 'correct must not exceed total' });

const lessonProgressSchema = z.object({
  lessonId: z.string().min(1),
  status: z.enum(['started', 'completed']),
  startedAt: iso,
  completedAt: iso.nullable(),
  quizScore: quizScoreSchema.nullable(),
});

const characterPracticeSchema = z.object({
  char: z.string().min(1),
  timesPractised: count,
  lastPractisedAt: iso,
  bestMistakes: count,
});

const drillResultSchema = z
  .object({
    id: z.int().min(1),
    unitId: z.string().min(1),
    kind: z.string().min(1),
    takenAt: iso,
    correct: count,
    total: count,
  })
  .refine((d) => d.correct <= d.total, { message: 'correct must not exceed total' });

const dayActivitySchema = z.object({
  day: z.string().refine(isDayKey, 'must be YYYY-MM-DD'),
  newWords: count,
  reviews: count,
  lessonsCompleted: count,
  active: z.boolean(),
});

const glossLanguage = z.enum(['en', 'vi']);
export const settingsSchema = z.object({
  glossLanguages: z
    .array(glossLanguage)
    .min(1)
    .refine((l) => new Set(l).size === l.length, 'languages must be unique'),
  uiLanguage: z.enum(['en', 'vi']),
  dailyNewWords: z.int().min(settingsLimits.dailyNewWords.min).max(settingsLimits.dailyNewWords.max),
  showPinyin: z.boolean(),
  audioRate: finite.min(settingsLimits.audioRate.min).max(settingsLimits.audioRate.max),
  sessionSize: z.int().min(settingsLimits.sessionSize.min).max(settingsLimits.sessionSize.max),
  // Added after format version 1: optional in a file, 15 when absent (contracts/backup-format.md).
  dailyStudyMinutes: z.union([z.literal(15), z.literal(20), z.literal(30)]).default(15),
});

const metaSchema = z.object({
  schemaVersion: z.int().min(1),
  contentVersion: z.string().nullable(),
  createdAt: iso,
  lastExportAt: iso.nullable(),
});

function uniqueBy<T>(key: (item: T) => string | number, label: string) {
  return (items: T[], ctx: z.RefinementCtx) => {
    const seen = new Set<string | number>();
    items.forEach((item, i) => {
      const k = key(item);
      if (seen.has(k)) ctx.addIssue({ code: 'custom', message: `duplicate ${label} ${String(k)}`, path: [i] });
      seen.add(k);
    });
  };
}

const dataSchema = z.object({
  settings: settingsSchema.nullable(),
  meta: metaSchema.nullable(),
  cards: z.array(cardSchema).superRefine(uniqueBy((c) => c.id, 'card id')),
  reviewLogs: z.array(reviewLogSchema).superRefine(uniqueBy((l) => l.id, 'review log id')),
  lessonProgress: z.array(lessonProgressSchema).superRefine(uniqueBy((l) => l.lessonId, 'lesson id')),
  characterPractice: z.array(characterPracticeSchema).superRefine(uniqueBy((c) => c.char, 'character')),
  drillResults: z.array(drillResultSchema).superRefine(uniqueBy((d) => d.id, 'drill result id')),
  dayActivity: z.array(dayActivitySchema).superRefine(uniqueBy((d) => d.day, 'day')),
});

export const backupFileSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  formatVersion: z.int().min(1),
  exportedAt: iso,
  appVersion: z.string(),
  contentVersion: z.string().nullable(),
  data: dataSchema,
});

export type BackupFile = z.infer<typeof backupFileSchema>;

// ── Encode ──────────────────────────────────────────────────────────────────────────────────

const toIso = (ms: number) => new Date(ms).toISOString();
const toIsoOrNull = (ms: number | null) => (ms === null ? null : toIso(ms));
const toMs = (s: string) => Date.parse(s);
const toMsOrNull = (s: string | null) => (s === null ? null : toMs(s));

export interface BackupHeader {
  readonly exportedAt: number;
  readonly appVersion: string;
  readonly contentVersion: string | null;
}

export function encodeBackup(snapshot: LearnerSnapshot, header: BackupHeader): BackupFile {
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: toIso(header.exportedAt),
    appVersion: header.appVersion,
    contentVersion: header.contentVersion,
    data: {
      settings: snapshot.settings ? { ...snapshot.settings, glossLanguages: [...snapshot.settings.glossLanguages] } : null,
      meta: snapshot.meta
        ? {
            schemaVersion: snapshot.meta.schemaVersion,
            contentVersion: snapshot.meta.contentVersion,
            createdAt: toIso(snapshot.meta.createdAt),
            lastExportAt: toIsoOrNull(snapshot.meta.lastExportAt),
          }
        : null,
      cards: snapshot.cards.map((c) => ({
        id: c.id,
        wordId: c.wordId,
        direction: c.direction,
        due: toIso(c.due),
        fsrs: { ...c.fsrs, dueAt: toIso(c.fsrs.dueAt), lastReviewAt: toIsoOrNull(c.fsrs.lastReviewAt) },
        createdAt: toIso(c.createdAt),
      })),
      reviewLogs: snapshot.reviewLogs.map((l) => {
        if (l.id === undefined) throw new Error('encodeBackup: review log without id');
        return {
          id: l.id,
          cardId: l.cardId,
          wordId: l.wordId,
          direction: l.direction,
          reviewedAt: toIso(l.reviewedAt),
          grade: l.grade,
          stateBefore: l.stateBefore,
          dueBefore: toIso(l.dueBefore),
          dueAfter: toIso(l.dueAfter),
          elapsedMs: l.elapsedMs,
        };
      }),
      lessonProgress: snapshot.lessonProgress.map((p) => ({
        lessonId: p.lessonId,
        status: p.status,
        startedAt: toIso(p.startedAt),
        completedAt: toIsoOrNull(p.completedAt),
        quizScore: p.quizScore ? { correct: p.quizScore.correct, total: p.quizScore.total } : null,
      })),
      characterPractice: snapshot.characterPractice.map((c) => ({
        char: c.char,
        timesPractised: c.timesPractised,
        lastPractisedAt: toIso(c.lastPractisedAt),
        bestMistakes: c.bestMistakes,
      })),
      drillResults: snapshot.drillResults.map((d) => {
        if (d.id === undefined) throw new Error('encodeBackup: drill result without id');
        return { id: d.id, unitId: d.unitId, kind: d.kind, takenAt: toIso(d.takenAt), correct: d.correct, total: d.total };
      }),
      dayActivity: snapshot.dayActivity.map((d) => ({ ...d })),
    },
  };
}

export function serializeBackup(file: BackupFile): string {
  return JSON.stringify(file);
}

// ── Decode ──────────────────────────────────────────────────────────────────────────────────

export type BackupError =
  | { readonly kind: 'not-json' }
  | { readonly kind: 'wrong-format' }
  | { readonly kind: 'future-version'; readonly version: number; readonly supported: number }
  | { readonly kind: 'invalid-record'; readonly path: string; readonly message: string };

export interface DroppedCounts {
  readonly cards: number;
  readonly reviewLogs: number;
  readonly lessonProgress: number;
  readonly characterPractice: number;
  readonly drillResults: number;
  readonly total: number;
}

export type DecodeResult =
  | {
      readonly ok: true;
      readonly snapshot: LearnerSnapshot;
      readonly dropped: DroppedCounts;
      readonly exportedAt: number;
      readonly contentVersion: string | null;
    }
  | { readonly ok: false; readonly error: BackupError };

/** Forward migrations: `migrations[v]` turns a version-v file into version v+1. */
const migrations: Record<number, (file: Record<string, unknown>) => Record<string, unknown>> = {};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Parse and validate a backup file's text. Never throws. `known` lists the content ids that
 * exist now; records pointing elsewhere are dropped and counted. An empty id set is treated
 * as "content unknown" and drops nothing (so a missing content bundle can never wipe progress).
 */
export function decodeBackup(text: string, known: KnownContentIds): DecodeResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: { kind: 'not-json' } };
  }
  if (!isRecord(raw) || raw.format !== BACKUP_FORMAT) return { ok: false, error: { kind: 'wrong-format' } };
  const version = raw.formatVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, error: { kind: 'invalid-record', path: 'formatVersion', message: 'must be a positive integer' } };
  }
  if (version > BACKUP_FORMAT_VERSION) {
    return { ok: false, error: { kind: 'future-version', version, supported: BACKUP_FORMAT_VERSION } };
  }
  let migrated: Record<string, unknown> = raw;
  for (let v = version; v < BACKUP_FORMAT_VERSION; v++) {
    const step = migrations[v];
    if (!step) return { ok: false, error: { kind: 'invalid-record', path: 'formatVersion', message: `no migration from ${v}` } };
    migrated = { ...step(migrated), formatVersion: v + 1 };
  }
  const parsed = backupFileSchema.safeParse(migrated);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      error: {
        kind: 'invalid-record',
        path: issue ? issue.path.map(String).join('.') : '',
        message: issue?.message ?? 'invalid',
      },
    };
  }
  const file = parsed.data;
  const { snapshot, dropped } = fromFile(file.data, known);
  return { ok: true, snapshot, dropped, exportedAt: toMs(file.exportedAt), contentVersion: file.contentVersion };
}

function fromFile(data: BackupFile['data'], known: KnownContentIds): { snapshot: LearnerSnapshot; dropped: DroppedCounts } {
  const keep = (set: ReadonlySet<string>, id: string) => set.size === 0 || set.has(id);

  const allCards: ReviewCard[] = data.cards.map((c) => ({
    id: c.id,
    wordId: c.wordId,
    direction: c.direction as Direction,
    due: toMs(c.due),
    fsrs: {
      ...c.fsrs,
      state: c.fsrs.state as CardState,
      dueAt: toMs(c.fsrs.dueAt),
      lastReviewAt: toMsOrNull(c.fsrs.lastReviewAt),
    },
    createdAt: toMs(c.createdAt),
  }));
  const allLogs: ReviewLogEntry[] = data.reviewLogs.map((l) => ({
    id: l.id,
    cardId: l.cardId,
    wordId: l.wordId,
    direction: l.direction as Direction,
    reviewedAt: toMs(l.reviewedAt),
    grade: l.grade as Grade,
    stateBefore: l.stateBefore as CardState,
    dueBefore: toMs(l.dueBefore),
    dueAfter: toMs(l.dueAfter),
    elapsedMs: l.elapsedMs,
  }));
  const allLessons = data.lessonProgress.map((p) => ({
    lessonId: p.lessonId,
    status: p.status,
    startedAt: toMs(p.startedAt),
    completedAt: toMsOrNull(p.completedAt),
    quizScore: p.quizScore ? { correct: p.quizScore.correct, total: p.quizScore.total } : null,
  }));
  const allChars = data.characterPractice.map((c) => ({
    char: c.char,
    timesPractised: c.timesPractised,
    lastPractisedAt: toMs(c.lastPractisedAt),
    bestMistakes: c.bestMistakes,
  }));
  const allDrills = data.drillResults.map((d) => ({
    id: d.id,
    unitId: d.unitId,
    kind: d.kind,
    takenAt: toMs(d.takenAt),
    correct: d.correct,
    total: d.total,
  }));

  const cards = allCards.filter((c) => keep(known.wordIds, c.wordId));
  const reviewLogs = allLogs.filter((l) => keep(known.wordIds, l.wordId));
  const lessonProgress = allLessons.filter((p) => keep(known.lessonIds, p.lessonId));
  const characterPractice = allChars.filter((c) => keep(known.chars, c.char));
  const drillResults = allDrills.filter((d) => keep(known.unitIds, d.unitId));
  const dayActivity: DayActivity[] = data.dayActivity.map((d) => ({ ...d }));

  const dropped = {
    cards: allCards.length - cards.length,
    reviewLogs: allLogs.length - reviewLogs.length,
    lessonProgress: allLessons.length - lessonProgress.length,
    characterPractice: allChars.length - characterPractice.length,
    drillResults: allDrills.length - drillResults.length,
  };
  return {
    snapshot: {
      settings: data.settings ? { ...data.settings } : null,
      meta: data.meta
        ? {
            schemaVersion: data.meta.schemaVersion,
            contentVersion: data.meta.contentVersion,
            createdAt: toMs(data.meta.createdAt),
            lastExportAt: toMsOrNull(data.meta.lastExportAt),
          }
        : null,
      cards,
      reviewLogs,
      lessonProgress,
      characterPractice,
      drillResults,
      dayActivity,
    },
    dropped: {
      ...dropped,
      total: dropped.cards + dropped.reviewLogs + dropped.lessonProgress + dropped.characterPractice + dropped.drillResults,
    },
  };
}
