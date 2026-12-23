// Settings singleton, created with defaults on first read.

import { settingsSchema } from '@/core/backup';
import { defaultSettings, type Settings } from '@/core/types';
import { SETTINGS_KEY, type EChineseDB } from '../schema';

export class InvalidSettingsError extends Error {
  override readonly name = 'InvalidSettingsError';
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(`Invalid setting ${field}: ${message}`);
  }
}

/** Validate a complete settings object; throws InvalidSettingsError. */
export function validateSettings(value: unknown): Settings {
  const parsed = settingsSchema.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new InvalidSettingsError(issue?.path.map(String).join('.') ?? '', issue?.message ?? 'invalid');
  }
  return parsed.data;
}

/** Stored settings, or defaults when none are stored (does not write). */
export async function readSettings(db: EChineseDB): Promise<Settings> {
  const stored = await db.settings.get(SETTINGS_KEY);
  if (!stored) return defaultSettings;
  // Tolerate a record written by an older build that lacks a newer field.
  const merged = { ...defaultSettings, ...stored };
  const parsed = settingsSchema.safeParse(merged);
  return parsed.success ? parsed.data : defaultSettings;
}

/**
 * Stored settings, creating the first-run record on first run (`initial`, e.g. the defaults
 * with the browser's interface language).
 */
export async function ensureSettings(db: EChineseDB, initial: Settings = defaultSettings): Promise<Settings> {
  return db.transaction('rw', db.settings, async () => {
    const stored = await db.settings.get(SETTINGS_KEY);
    if (stored) return readSettings(db);
    const first = validateSettings(initial);
    await db.settings.put(first, SETTINGS_KEY);
    return first;
  });
}

export async function writeSettings(db: EChineseDB, patch: Partial<Settings>): Promise<Settings> {
  return db.transaction('rw', db.settings, async () => {
    const current = await readSettings(db);
    const next = validateSettings({ ...current, ...patch });
    await db.settings.put(next, SETTINGS_KEY);
    return next;
  });
}
