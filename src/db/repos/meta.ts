// Meta singleton: schema/content versions, creation and last-export time.

import type { Meta } from '@/core/types';
import { META_KEY, SCHEMA_VERSION, type EChineseDB } from '../schema';

export function getMeta(db: EChineseDB): Promise<Meta | undefined> {
  return db.meta.get(META_KEY);
}

/** Create Meta on first run; record the content version the app now runs with. */
export async function ensureMeta(db: EChineseDB, contentVersion: string, now: number): Promise<Meta> {
  return db.transaction('rw', db.meta, async () => {
    const existing = await db.meta.get(META_KEY);
    const next: Meta = existing
      ? { ...existing, schemaVersion: SCHEMA_VERSION, contentVersion }
      : { schemaVersion: SCHEMA_VERSION, contentVersion, createdAt: now, lastExportAt: null };
    if (!existing || existing.contentVersion !== contentVersion || existing.schemaVersion !== SCHEMA_VERSION) {
      await db.meta.put(next, META_KEY);
    }
    return next;
  });
}

export async function setLastExportAt(db: EChineseDB, at: number, contentVersion: string): Promise<Meta> {
  const existing = await db.meta.get(META_KEY);
  const next: Meta = existing
    ? { ...existing, lastExportAt: at }
    : { schemaVersion: SCHEMA_VERSION, contentVersion, createdAt: at, lastExportAt: at };
  await db.meta.put(next, META_KEY);
  return next;
}
