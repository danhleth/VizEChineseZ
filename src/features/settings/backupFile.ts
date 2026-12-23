// Reading a backup file the learner picked, before anything is replaced (contracts/backup-format.md).
//
// The file is checked in this order, cheapest first, so a wrong pick (a photo, a video, a huge
// download) is turned away at once instead of being read into memory and parsed:
//   1. size: no real backup comes near MAX_BACKUP_BYTES;
//   2. the first bytes: a backup is a JSON object, so it starts with "{";
//   3. the full decode (core/backup decodeBackup): format, version and every record.
// Only a file that passes all three reaches the confirmation and importBackup().

import { decodeBackup, type BackupError } from '@/core/backup';
import { getServiceContext, knownContentIds } from '@/db';

/**
 * Generous ceiling: a year of daily study is a few MB of review history. Anything larger is not
 * an EChineseZ backup, and refusing it keeps a mistaken pick from freezing the page.
 */
export const MAX_BACKUP_BYTES = 32 * 1024 * 1024;

/** Every reason a restore can fail, each with its own message (settings.json restore.errors). */
export type RestoreErrorKind = BackupError['kind'] | 'write-failed' | 'too-large' | 'read-failed' | 'storage';

export type CheckedBackup =
  | { readonly ok: true; readonly text: string; readonly exportedAt: number }
  | { readonly ok: false; readonly kind: RestoreErrorKind };

/** A Blob-like file (File in the browser; anything with size/slice/text in tests). */
export interface PickedFile {
  readonly size: number;
  slice(start?: number, end?: number): { text(): Promise<string> };
  text(): Promise<string>;
}

export async function checkBackupFile(file: PickedFile): Promise<CheckedBackup> {
  if (file.size > MAX_BACKUP_BYTES) return { ok: false, kind: 'too-large' };
  let text: string;
  try {
    const head = await file.slice(0, 64).text();
    if (!/^\uFEFF?\s*\{/.test(head)) return { ok: false, kind: 'not-json' };
    text = await file.text();
  } catch {
    return { ok: false, kind: 'read-failed' };
  }
  const decoded = decodeBackup(text, knownContentIds(getServiceContext().content));
  if (!decoded.ok) return { ok: false, kind: decoded.error.kind };
  return { ok: true, text, exportedAt: decoded.exportedAt };
}

/** Hand a text file to the browser as a download. */
export function downloadTextFile(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser time to start the download before the URL is released.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
