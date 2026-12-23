// Settings that apply the moment they are changed (design.md §6: there is no Save button).
//
// The screen shows the learner's choice at once (optimistically) and writes it through
// updateSettings(), which validates it. A choice stays "pending" until the stored settings —
// a live query, which lags a write slightly — catch up with it, so quick taps on a stepper each
// count even before the previous write has come back. A rejected write drops the pending
// choice (the control returns to what is stored) and reports why. Once a write has settled,
// the next stored value wins even if it differs (e.g. an import replaced the settings).

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Settings } from '@/core/types';
import { InvalidSettingsError, StorageUnavailableError, updateSettings } from '@/db';
import { useSettings } from '@/db/hooks';

export type SettingKey = keyof Settings;

export type SaveError =
  | { readonly kind: 'range'; readonly field: 'dailyNewWords' | 'sessionSize' | 'audioRate' }
  | { readonly kind: 'glossEmpty' }
  | { readonly kind: 'storage' }
  | { readonly kind: 'generic' };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function toSaveError(error: unknown): SaveError {
  if (error instanceof StorageUnavailableError) return { kind: 'storage' };
  if (error instanceof InvalidSettingsError) {
    const field = error.field.split('.')[0];
    if (field === 'glossLanguages') return { kind: 'glossEmpty' };
    if (field === 'dailyNewWords' || field === 'sessionSize' || field === 'audioRate') return { kind: 'range', field };
  }
  return { kind: 'generic' };
}

function without(current: Partial<Settings>, drop: (key: SettingKey) => boolean): Partial<Settings> {
  const keys = Object.keys(current) as SettingKey[];
  const kept = keys.filter((k) => !drop(k));
  if (kept.length === keys.length) return current;
  return Object.fromEntries(kept.map((k) => [k, current[k]])) as Partial<Settings>;
}

export interface SettingsEditor {
  /** What the controls show: stored settings with any not-yet-stored choices applied. */
  readonly settings: Settings;
  readonly error: SaveError | null;
  change(patch: Partial<Settings>): void;
  clearError(): void;
}

export function useSettingsEditor(): SettingsEditor {
  const stored = useSettings();
  const storedRef = useRef(stored);
  storedRef.current = stored;
  const [pending, setPending] = useState<Partial<Settings>>({});
  const [error, setError] = useState<SaveError | null>(null);
  const shown: Settings = { ...stored, ...pending };
  const shownRef = useRef(shown);
  shownRef.current = shown;
  /** Write sequence per key, so only the latest write of a key decides its pending state. */
  const latest = useRef(new Map<SettingKey, number>());
  const settled = useRef(new Set<SettingKey>());
  const counter = useRef(0);

  useEffect(() => {
    const wasSettled = new Set(settled.current);
    settled.current.clear();
    setPending((current) => without(current, (k) => wasSettled.has(k) || same(current[k], stored[k])));
  }, [stored]);

  const change = useCallback((patch: Partial<Settings>) => {
    const keys = (Object.keys(patch) as SettingKey[]).filter((k) => !same(patch[k], shownRef.current[k]));
    if (keys.length === 0) return;
    const seq = ++counter.current;
    for (const k of keys) {
      latest.current.set(k, seq);
      settled.current.delete(k);
    }
    const write = Object.fromEntries(keys.map((k) => [k, patch[k]])) as Partial<Settings>;
    setError(null);
    setPending((current) => ({ ...current, ...write }));
    const mine = (k: SettingKey) => latest.current.get(k) === seq;
    updateSettings(write).then(
      () => {
        const done = keys.filter(mine);
        const caughtUp = done.filter((k) => same(storedRef.current[k], write[k]));
        for (const k of done) if (!caughtUp.includes(k)) settled.current.add(k);
        if (caughtUp.length > 0) setPending((current) => without(current, (k) => caughtUp.includes(k)));
      },
      (e: unknown) => {
        setError(toSaveError(e));
        const failed = keys.filter(mine);
        setPending((current) => without(current, (k) => failed.includes(k)));
      },
    );
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return { settings: shown, error, change, clearError };
}
