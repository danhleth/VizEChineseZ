// Storage start-up and availability.
//
// `initStorage()` is awaited by src/app/main.tsx before the first render: it opens IndexedDB,
// creates default settings and Meta on first run, and applies the stored interface language,
// so a Vietnamese-interface learner never sees English flash by. It never rejects: when
// IndexedDB is missing, blocked or broken the app still starts, on default settings, and
// `getStorageStatus()` / `useStorageStatus()` tell the UI so it can say that progress cannot
// be saved and that an exported backup can be restored once storage works again.

import { browserUiLanguage, defaultSettings, type Settings } from '@/core/types';
import { setUiLanguage } from '@/i18n';
import { getServiceContext } from './context';
import { ensureMeta } from './repos/meta';
import { ensureSettings } from './repos/settings';

export type StorageStatus =
  | { readonly state: 'loading' }
  | { readonly state: 'ready' }
  | {
      readonly state: 'unavailable';
      /** unsupported: no IndexedDB in this browser/mode; open-failed: it refused to open; timeout: open never finished. */
      readonly reason: 'unsupported' | 'open-failed' | 'timeout';
      readonly message: string;
    };

/** Thrown by every write service when on-device storage cannot be used. */
export class StorageUnavailableError extends Error {
  override readonly name = 'StorageUnavailableError';
  constructor(readonly status: StorageStatus) {
    super(status.state === 'unavailable' ? `Storage unavailable (${status.reason}): ${status.message}` : 'Storage unavailable');
  }
}

let status: StorageStatus = { state: 'loading' };
let cachedSettings: Settings = defaultSettings;
const listeners = new Set<() => void>();

function setStatus(next: StorageStatus): void {
  status = next;
  for (const l of listeners) l();
}

export function getStorageStatus(): StorageStatus {
  return status;
}

export function subscribeStorageStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Last settings loaded or written; the synchronous default for `useSettings`. */
export function getCachedSettings(): Settings {
  return cachedSettings;
}

export function setCachedSettings(settings: Settings): void {
  cachedSettings = settings;
}

/** Throw StorageUnavailableError unless storage is usable (loading counts as usable). */
export function assertStorageAvailable(): void {
  if (status.state === 'unavailable') throw new StorageUnavailableError(status);
}

/** Mark storage unusable after a runtime failure (e.g. the database was deleted underneath us). */
export function reportStorageFailure(error: unknown): void {
  setStatus({ state: 'unavailable', reason: 'open-failed', message: errorMessage(error) });
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | typeof TIMEOUT> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(TIMEOUT), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(timer);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });
}
const TIMEOUT = Symbol('timeout');

export interface InitStorageOptions {
  /** Give up waiting for IndexedDB after this long (default 4000 ms). */
  readonly timeoutMs?: number;
}

/**
 * Open storage, load (or create) settings and Meta, apply the interface language.
 * Resolves with the storage status; never rejects.
 */
export async function initStorage(options: InitStorageOptions = {}): Promise<StorageStatus> {
  const { db, clock, content } = getServiceContext();
  // A fresh install starts in the browser's language (Vietnamese or English).
  const firstRun: Settings = {
    ...defaultSettings,
    uiLanguage: browserUiLanguage(typeof navigator !== 'undefined' ? navigator.language : undefined),
  };
  let settings = firstRun;
  try {
    if (typeof indexedDB === 'undefined' || indexedDB === null) {
      setStatus({ state: 'unavailable', reason: 'unsupported', message: 'IndexedDB is not available' });
    } else {
      const work = (async () => {
        await db.open();
        const s = await ensureSettings(db, firstRun);
        await ensureMeta(db, content.contentVersion, clock.now());
        return s;
      })();
      const loaded = await withTimeout(work, options.timeoutMs ?? 4000);
      if (loaded === TIMEOUT) {
        setStatus({ state: 'unavailable', reason: 'timeout', message: 'IndexedDB did not open in time' });
        // If it opens late (e.g. another tab released a blocking connection), recover.
        work.then(
          (s) => {
            cachedSettings = s;
            setStatus({ state: 'ready' });
            void setUiLanguage(s.uiLanguage).catch(() => undefined);
          },
          () => undefined,
        );
      } else {
        settings = loaded;
        setStatus({ state: 'ready' });
      }
    }
  } catch (error) {
    setStatus({ state: 'unavailable', reason: 'open-failed', message: errorMessage(error) });
  }
  cachedSettings = settings;
  try {
    await setUiLanguage(settings.uiLanguage);
  } catch {
    // i18n failure must not stop the app from starting.
  }
  return status;
}

/**
 * Ask the browser to keep this site's storage persistent (not evicted under storage pressure).
 * Call after a meaningful milestone (e.g. the first completed lesson), not at start-up: some
 * browsers show a permission prompt. Never throws; resolves to whether storage is persistent.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined;
    if (!storage) return false;
    if (typeof storage.persisted === 'function' && (await storage.persisted())) return true;
    if (typeof storage.persist !== 'function') return false;
    return await storage.persist();
  } catch {
    return false;
  }
}
