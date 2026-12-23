// Export / import of all learner state (contracts/backup-format.md, FR-026, SC-008).

import {
  backupFileName,
  decodeBackup,
  encodeBackup,
  serializeBackup,
  type BackupError,
  type DroppedCounts,
} from '@/core/backup';
import { toDayKey } from '@/core/day';
import { defaultSettings, type LearnerSnapshot, type Settings } from '@/core/types';
import { setUiLanguage } from '@/i18n';
import { knownContentIds } from './content';
import { getServiceContext, type ServiceContext } from './context';
import { setLastExportAt } from './repos/meta';
import { readSettings } from './repos/settings';
import { META_KEY, SETTINGS_KEY, type EChineseDB } from './schema';
import { assertStorageAvailable, setCachedSettings } from './storage';

/** Read every learner-state record (inside the caller's transaction when there is one). */
export async function readSnapshot(db: EChineseDB): Promise<LearnerSnapshot> {
  const [settings, meta, cards, reviewLogs, lessonProgress, characterPractice, drillResults, dayActivity] =
    await Promise.all([
      db.settings.get(SETTINGS_KEY),
      db.meta.get(META_KEY),
      db.cards.orderBy('id').toArray(),
      db.reviewLogs.orderBy('id').toArray(),
      db.lessonProgress.orderBy('lessonId').toArray(),
      db.characterPractice.orderBy('char').toArray(),
      db.drillResults.orderBy('id').toArray(),
      db.dayActivity.orderBy('day').toArray(),
    ]);
  return {
    settings: settings ?? null,
    meta: meta ?? null,
    cards,
    reviewLogs,
    lessonProgress,
    characterPractice,
    drillResults,
    dayActivity,
  };
}

export interface ExportedBackup {
  readonly fileName: string;
  /** UTF-8 JSON text of the backup file. */
  readonly text: string;
  readonly exportedAt: number;
}

/**
 * Produce the backup file. Records the export time in Meta (the only state an export
 * changes) in the same transaction that reads the snapshot, so the file includes it.
 */
export async function exportBackup(ctx?: ServiceContext): Promise<ExportedBackup> {
  assertStorageAvailable();
  const { db, clock, content, appVersion } = ctx ?? getServiceContext();
  const now = clock.now();
  const snapshot = await db.transaction('rw', db.learnerTables, async () => {
    await setLastExportAt(db, now, content.contentVersion);
    return readSnapshot(db);
  });
  const file = encodeBackup(snapshot, { exportedAt: now, appVersion, contentVersion: content.contentVersion });
  return {
    fileName: backupFileName(toDayKey(now, clock.timeZone())),
    text: serializeBackup(file),
    exportedAt: now,
  };
}

export type ImportResult =
  | { readonly ok: true; readonly dropped: DroppedCounts; readonly settings: Settings }
  | { readonly ok: false; readonly error: BackupError | { readonly kind: 'write-failed'; readonly message: string } };

/**
 * Validate a backup file and, only if it is entirely valid, replace all learner state with it
 * in a single transaction. On any failure — invalid file or a failed write — nothing changes.
 * The caller asks the learner to confirm first when `hasLearnerState()` is true.
 */
export async function importBackup(text: string, ctx?: ServiceContext): Promise<ImportResult> {
  assertStorageAvailable();
  const { db, content } = ctx ?? getServiceContext();
  const decoded = decodeBackup(text, knownContentIds(content));
  if (!decoded.ok) return decoded;
  const { snapshot } = decoded;
  try {
    await db.transaction('rw', db.learnerTables, async () => {
      await Promise.all(db.learnerTables.map((t) => t.clear()));
      await db.settings.put(snapshot.settings ?? defaultSettings, SETTINGS_KEY);
      if (snapshot.meta) await db.meta.put(snapshot.meta, META_KEY);
      await db.cards.bulkAdd([...snapshot.cards]);
      await db.reviewLogs.bulkAdd([...snapshot.reviewLogs]);
      await db.lessonProgress.bulkAdd([...snapshot.lessonProgress]);
      await db.characterPractice.bulkAdd([...snapshot.characterPractice]);
      await db.drillResults.bulkAdd([...snapshot.drillResults]);
      await db.dayActivity.bulkAdd([...snapshot.dayActivity]);
    });
  } catch (error) {
    return { ok: false, error: { kind: 'write-failed', message: error instanceof Error ? error.message : String(error) } };
  }
  const settings = await readSettings(db);
  setCachedSettings(settings);
  try {
    await setUiLanguage(settings.uiLanguage);
  } catch {
    // Language switch failing must not report a successful import as failed.
  }
  return { ok: true, dropped: decoded.dropped, settings };
}
