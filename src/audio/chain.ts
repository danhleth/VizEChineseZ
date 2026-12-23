// Which audio to try, in which order (research.md §4 "Audio strategy"). Pure — no DOM.
//
// word:     recorded file → device zh-CN voice (if one exists) → per-syllable recordings in turn
// sentence: device zh-CN voice only
// sound:    the recorded file (pinyin-foundation sounds always have one)

export type AudioSource =
  | {
      readonly kind: 'word';
      readonly hanzi: string;
      readonly audio: string | null;
      readonly syllableAudio: readonly string[];
    }
  | { readonly kind: 'sentence'; readonly text: string }
  | { readonly kind: 'sound'; readonly audio: string };

export type AudioStep =
  | { readonly kind: 'file'; readonly url: string }
  | { readonly kind: 'speech'; readonly text: string; readonly lang: 'zh-CN' }
  | { readonly kind: 'sequence'; readonly urls: readonly string[] };

export interface AudioEnvironment {
  /** A Mandarin (zh-CN) speech-synthesis voice is installed on the device. */
  readonly hasChineseVoice: boolean;
}

/** The fallback chain for a source. Empty means nothing can play it on this device. */
export function planAudio(source: AudioSource, env: AudioEnvironment): AudioStep[] {
  const steps: AudioStep[] = [];
  switch (source.kind) {
    case 'word':
      if (source.audio) steps.push({ kind: 'file', url: source.audio });
      if (env.hasChineseVoice && source.hanzi.trim() !== '') steps.push({ kind: 'speech', text: source.hanzi, lang: 'zh-CN' });
      if (source.syllableAudio.length > 0) steps.push({ kind: 'sequence', urls: [...source.syllableAudio] });
      break;
    case 'sentence':
      if (env.hasChineseVoice && source.text.trim() !== '') steps.push({ kind: 'speech', text: source.text, lang: 'zh-CN' });
      break;
    case 'sound':
      if (source.audio) steps.push({ kind: 'file', url: source.audio });
      break;
  }
  return steps;
}

/** Minimal shape of a SpeechSynthesisVoice. */
export interface VoiceLike {
  readonly lang: string;
  readonly name: string;
  readonly localService: boolean;
  readonly default: boolean;
}

/**
 * Is this a Mainland Mandarin voice? zh-CN / zh_CN / cmn-CN / zh-Hans(-CN). Taiwan (zh-TW)
 * and Hong Kong (zh-HK — Cantonese) voices are excluded: their pronunciation differs from
 * the Putonghua taught here.
 */
export function isMandarinVoice(voice: VoiceLike): boolean {
  const lang = voice.lang.replace('_', '-').toLowerCase();
  return lang === 'zh-cn' || lang === 'cmn-cn' || lang === 'cmn-hans-cn' || lang === 'zh-hans' || lang === 'zh-hans-cn';
}

/** Best Mandarin voice: on-device first (works offline), then the platform default. */
export function pickChineseVoice<V extends VoiceLike>(voices: readonly V[]): V | null {
  const candidates = voices.filter(isMandarinVoice);
  candidates.sort((a, b) => Number(b.localService) - Number(a.localService) || Number(b.default) - Number(a.default));
  return candidates[0] ?? null;
}

/** Clamp a playback rate to the settings range. */
export function clampRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1;
  return Math.min(1.25, Math.max(0.5, rate));
}
