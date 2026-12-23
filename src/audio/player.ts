// Audio player: runs a fallback chain (chain.ts) on a backend, one sound at a time.
//
// `playSteps` and `AudioPlayer` are backend-agnostic and unit-tested with a fake backend;
// `createBrowserBackend` is the thin binding to HTMLAudioElement and speechSynthesis
// (exercised by end-to-end tests). Nothing here ever throws to the caller: a browser that
// rejects playback (autoplay policy, missing file, no voice) moves the chain on, and a chain
// with nothing left reports "unavailable".

import { clampRate, pickChineseVoice, planAudio, type AudioSource, type AudioStep, type VoiceLike } from './chain';

export interface AudioBackend {
  /** Play a file to its end. Rejects if it cannot play; resolves early when aborted. */
  playFile(url: string, rate: number, signal: AbortSignal): Promise<void>;
  /** Speak text with the device zh-CN voice. Rejects if it cannot; resolves early when aborted. */
  speak(text: string, lang: string, rate: number, signal: AbortSignal): Promise<void>;
  hasChineseVoice(): boolean;
  /** Notify when the installed voices change (they load asynchronously in browsers). */
  onVoicesChanged?(listener: () => void): () => void;
}

export type PlayOutcome = 'played' | 'unavailable' | 'stopped';
export type AudioStatus = 'idle' | 'playing' | 'unavailable';

async function runStep(step: AudioStep, backend: AudioBackend, rate: number, signal: AbortSignal): Promise<void> {
  switch (step.kind) {
    case 'file':
      return backend.playFile(step.url, rate, signal);
    case 'speech':
      return backend.speak(step.text, step.lang, rate, signal);
    case 'sequence':
      for (const url of step.urls) {
        if (signal.aborted) return;
        await backend.playFile(url, rate, signal);
      }
  }
}

/** Try each step in order until one plays to the end. Never throws. */
export async function playSteps(
  steps: readonly AudioStep[],
  backend: AudioBackend,
  rate: number,
  signal: AbortSignal,
): Promise<PlayOutcome> {
  for (const step of steps) {
    if (signal.aborted) return 'stopped';
    try {
      await runStep(step, backend, clampRate(rate), signal);
      return signal.aborted ? 'stopped' : 'played';
    } catch {
      // This step could not play (rejected, missing file, autoplay blocked…): try the next.
    }
  }
  return signal.aborted ? 'stopped' : 'unavailable';
}

export interface PlayHandle {
  stop(): void;
  readonly done: Promise<PlayOutcome>;
}

/** Plays one source at a time; starting another stops the current one. */
export class AudioPlayer {
  private current: AbortController | null = null;

  constructor(private readonly backend: AudioBackend) {}

  /** Can anything play this source on this device right now? */
  canPlay(source: AudioSource): boolean {
    return planAudio(source, { hasChineseVoice: this.safeHasVoice() }).length > 0;
  }

  onVoicesChanged(listener: () => void): () => void {
    return this.backend.onVoicesChanged?.(listener) ?? (() => undefined);
  }

  /**
   * Play `source` at `rate`. `onStatus` receives 'playing', then 'idle' when it ends or is
   * stopped/superseded, or 'unavailable' when nothing could play.
   */
  play(source: AudioSource, rate: number, onStatus: (status: AudioStatus) => void = () => undefined): PlayHandle {
    this.stop();
    const controller = new AbortController();
    this.current = controller;
    const steps = planAudio(source, { hasChineseVoice: this.safeHasVoice() });
    const done = (async (): Promise<PlayOutcome> => {
      if (steps.length === 0) {
        safeCall(onStatus, 'unavailable');
        return 'unavailable';
      }
      safeCall(onStatus, 'playing');
      const outcome = await playSteps(steps, this.backend, rate, controller.signal);
      if (this.current === controller) this.current = null;
      safeCall(onStatus, outcome === 'unavailable' ? 'unavailable' : 'idle');
      return outcome;
    })();
    return { stop: () => controller.abort(), done };
  }

  stop(): void {
    this.current?.abort();
    this.current = null;
  }

  private safeHasVoice(): boolean {
    try {
      return this.backend.hasChineseVoice();
    } catch {
      return false;
    }
  }
}

function safeCall(fn: (s: AudioStatus) => void, s: AudioStatus): void {
  try {
    fn(s);
  } catch {
    // A listener error must not break playback bookkeeping.
  }
}

// ── Browser binding ─────────────────────────────────────────────────────────────────────────

/** How long a file may take to start before the chain moves on (e.g. not cached offline). */
const START_TIMEOUT_MS = 8000;

export function createBrowserBackend(): AudioBackend {
  const synth: SpeechSynthesis | null =
    typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  // Calling getVoices() early makes browsers start loading the voice list.
  try {
    synth?.getVoices();
  } catch {
    /* ignore */
  }

  const voices = (): SpeechSynthesisVoice[] => {
    try {
      return synth ? synth.getVoices() : [];
    } catch {
      return [];
    }
  };

  return {
    playFile(url, rate, signal) {
      return new Promise<void>((resolve, reject) => {
        if (typeof Audio === 'undefined') {
          reject(new Error('No HTMLAudioElement'));
          return;
        }
        const el = new Audio(url);
        el.preload = 'auto';
        el.playbackRate = rate;
        el.defaultPlaybackRate = rate;
        el.preservesPitch = true;
        let settled = false;
        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          el.onended = null;
          el.onerror = null;
          signal.removeEventListener('abort', onAbort);
          if (error) {
            try {
              el.pause();
            } catch {
              /* ignore */
            }
            reject(error);
          } else resolve();
        };
        const onAbort = () => {
          try {
            el.pause();
            el.removeAttribute('src');
            el.load();
          } catch {
            /* ignore */
          }
          finish();
        };
        const timer = setTimeout(() => {
          if (el.currentTime === 0) finish(new Error('Audio did not start'));
        }, START_TIMEOUT_MS);
        el.onended = () => finish();
        el.onerror = () => finish(new Error(`Cannot play ${url}`));
        signal.addEventListener('abort', onAbort, { once: true });
        try {
          el.play().catch((e: unknown) => finish(e instanceof Error ? e : new Error(String(e))));
        } catch (e) {
          finish(e instanceof Error ? e : new Error(String(e)));
        }
      });
    },

    speak(text, lang, rate, signal) {
      return new Promise<void>((resolve, reject) => {
        if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
          reject(new Error('No speech synthesis'));
          return;
        }
        const voice = pickChineseVoice(voices());
        if (!voice) {
          reject(new Error('No zh-CN voice'));
          return;
        }
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang;
        u.voice = voice;
        u.rate = rate;
        let settled = false;
        let started = false;
        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          clearTimeout(startTimer);
          clearTimeout(endTimer);
          signal.removeEventListener('abort', onAbort);
          if (error) reject(error);
          else resolve();
        };
        const onAbort = () => {
          try {
            synth.cancel();
          } catch {
            /* ignore */
          }
          finish();
        };
        // Some engines never fire `start` (no voice data offline) or `end` (known Chromium bug).
        const startTimer = setTimeout(() => {
          if (!started) finish(new Error('Speech did not start'));
        }, 3000);
        const endTimer = setTimeout(() => finish(), 3000 + (text.length * 600) / rate);
        u.onstart = () => {
          started = true;
        };
        u.onend = () => finish();
        u.onerror = (e) => {
          if (e.error === 'interrupted' || e.error === 'canceled') finish();
          else finish(new Error(`Speech error: ${e.error}`));
        };
        signal.addEventListener('abort', onAbort, { once: true });
        try {
          synth.cancel();
          synth.speak(u);
        } catch (e) {
          finish(e instanceof Error ? e : new Error(String(e)));
        }
      });
    },

    hasChineseVoice() {
      return pickChineseVoice(voices() as readonly VoiceLike[]) !== null;
    },

    onVoicesChanged(listener) {
      if (!synth) return () => undefined;
      synth.addEventListener('voiceschanged', listener);
      return () => synth.removeEventListener('voiceschanged', listener);
    },
  };
}

let sharedPlayer: AudioPlayer | null = null;

/** The app-wide player (one sound at a time across all screens). */
export function getAudioPlayer(): AudioPlayer {
  sharedPlayer ??= new AudioPlayer(createBrowserBackend());
  return sharedPlayer;
}

/** Replace the app-wide player (tests). */
export function setAudioPlayer(player: AudioPlayer | null): void {
  sharedPlayer?.stop();
  sharedPlayer = player;
}
