// Loads Hanzi Writer character data for hero cells (design.md §2.3). Files are served from
// /hanzi/<char>.json (public/hanzi, precached for writing practice). Results — including
// "missing" — are cached for the session so a character is fetched at most once.

import { useEffect, useState } from 'react';
import type { StrokeData } from '../types';

const cache = new Map<string, StrokeData | null>();
const inflight = new Map<string, Promise<StrokeData | null>>();

/** Default URL of a character's stroke file. */
export function strokeUrl(char: string): string {
  return `${import.meta.env.BASE_URL}hanzi/${encodeURIComponent(char)}.json`;
}

function isStrokeData(value: unknown): value is StrokeData {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as { strokes?: unknown }).strokes) &&
    (value as { strokes: unknown[] }).strokes.every((s) => typeof s === 'string')
  );
}

/** Fetch (once) and cache the stroke data at `url`; resolves null when missing or invalid. */
export function loadStrokes(url: string): Promise<StrokeData | null> {
  if (cache.has(url)) return Promise.resolve(cache.get(url) ?? null);
  let pending = inflight.get(url);
  if (!pending) {
    pending = fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((json: unknown) => (isStrokeData(json) ? json : null))
      .catch(() => null)
      .then((data) => {
        cache.set(url, data);
        inflight.delete(url);
        return data;
      });
    inflight.set(url, pending);
  }
  return pending;
}

/** Seed the cache, e.g. from data the character screen already loaded. */
export function primeStrokes(url: string, data: StrokeData | null): void {
  cache.set(url, data);
}

export type StrokeState =
  | { status: 'loading'; data: null }
  | { status: 'ready'; data: StrokeData }
  | { status: 'missing'; data: null };

/**
 * Stroke data for one character.
 * @param src  URL of the stroke file; `null` = known to have none (Character.strokeData === null);
 *             `undefined` = the default /hanzi/<char>.json.
 * @param data Data supplied directly (skips fetching).
 */
export function useStrokeData(char: string, src?: string | null, data?: StrokeData | null): StrokeState {
  const url = src === undefined ? strokeUrl(char) : src;
  const initial = (): StrokeState => {
    if (data !== undefined) return data ? { status: 'ready', data } : { status: 'missing', data: null };
    if (url === null) return { status: 'missing', data: null };
    if (cache.has(url)) {
      const cached = cache.get(url) ?? null;
      return cached ? { status: 'ready', data: cached } : { status: 'missing', data: null };
    }
    return { status: 'loading', data: null };
  };
  const [state, setState] = useState<StrokeState>(initial);
  const [key, setKey] = useState(`${char}|${url}|${data === undefined ? 'fetch' : 'given'}`);
  const nextKey = `${char}|${url}|${data === undefined ? 'fetch' : 'given'}`;
  if (key !== nextKey) {
    // char / source changed: reset synchronously so a stale glyph never shows.
    setKey(nextKey);
    setState(initial());
  }

  useEffect(() => {
    if (data !== undefined || url === null || state.status !== 'loading') return;
    let live = true;
    void loadStrokes(url).then((loaded) => {
      if (live) setState(loaded ? { status: 'ready', data: loaded } : { status: 'missing', data: null });
    });
    return () => {
      live = false;
    };
  }, [url, data, state.status]);

  return data !== undefined ? (data ? { status: 'ready', data } : { status: 'missing', data: null }) : state;
}
