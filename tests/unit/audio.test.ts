import { describe, expect, it } from 'vitest';
import { clampRate, isMandarinVoice, pickChineseVoice, planAudio, type AudioSource, type VoiceLike } from '@/audio/chain';
import { AudioPlayer, playSteps, type AudioBackend, type AudioStatus } from '@/audio/player';

const word = (audio: string | null, syllables: string[] = ['/audio/syllables/ni3.mp3', '/audio/syllables/hao3.mp3']): AudioSource => ({
  kind: 'word',
  hanzi: '你好',
  audio,
  syllableAudio: syllables,
});

describe('fallback chain', () => {
  it('word: recording → device voice → syllables', () => {
    expect(planAudio(word('/audio/words/你好.mp3'), { hasChineseVoice: true })).toEqual([
      { kind: 'file', url: '/audio/words/你好.mp3' },
      { kind: 'speech', text: '你好', lang: 'zh-CN' },
      { kind: 'sequence', urls: ['/audio/syllables/ni3.mp3', '/audio/syllables/hao3.mp3'] },
    ]);
  });

  it('word without recording or voice: syllables only', () => {
    expect(planAudio(word(null), { hasChineseVoice: false })).toEqual([
      { kind: 'sequence', urls: ['/audio/syllables/ni3.mp3', '/audio/syllables/hao3.mp3'] },
    ]);
  });

  it('word with nothing at all: empty plan (unavailable)', () => {
    expect(planAudio(word(null, []), { hasChineseVoice: false })).toEqual([]);
  });

  it('sentence: device voice only', () => {
    const sentence: AudioSource = { kind: 'sentence', text: '我爱你。' };
    expect(planAudio(sentence, { hasChineseVoice: true })).toEqual([{ kind: 'speech', text: '我爱你。', lang: 'zh-CN' }]);
    expect(planAudio(sentence, { hasChineseVoice: false })).toEqual([]);
  });

  it('foundation sound: its recording', () => {
    expect(planAudio({ kind: 'sound', audio: '/audio/syllables/ma1.mp3' }, { hasChineseVoice: false })).toEqual([
      { kind: 'file', url: '/audio/syllables/ma1.mp3' },
    ]);
  });

  it('rate is clamped to the settings range', () => {
    expect(clampRate(0.1)).toBe(0.5);
    expect(clampRate(3)).toBe(1.25);
    expect(clampRate(Number.NaN)).toBe(1);
    expect(clampRate(0.75)).toBe(0.75);
  });
});

describe('voice selection', () => {
  const v = (lang: string, localService = true, isDefault = false, name = lang): VoiceLike => ({ lang, name, localService, default: isDefault });

  it('accepts Mainland Mandarin tags only (not zh-TW, not Cantonese zh-HK)', () => {
    for (const lang of ['zh-CN', 'zh_CN', 'cmn-CN', 'zh-Hans-CN', 'ZH-cn']) expect(isMandarinVoice(v(lang))).toBe(true);
    for (const lang of ['zh-TW', 'zh-HK', 'yue-HK', 'en-US', 'vi-VN', 'ja-JP']) expect(isMandarinVoice(v(lang))).toBe(false);
  });

  it('prefers an on-device voice (works offline), then the default', () => {
    const remote = v('zh-CN', false, true, 'Google 普通话');
    const local = v('zh-CN', true, false, 'Tingting');
    expect(pickChineseVoice([v('en-US'), remote, local])?.name).toBe('Tingting');
    expect(pickChineseVoice([v('en-US'), v('zh-TW')])).toBeNull();
    expect(pickChineseVoice([])).toBeNull();
  });
});

/** Scriptable backend: each url/text either plays or fails; records calls. */
function fakeBackend(opts: { failFiles?: string[]; failSpeech?: boolean; voice?: boolean; throwSync?: boolean } = {}) {
  const calls: string[] = [];
  const pending: { resolve: () => void; signal: AbortSignal }[] = [];
  let hold = false;
  const backend: AudioBackend = {
    playFile(url, rate, signal) {
      if (opts.throwSync) throw new Error('sync boom');
      calls.push(`file:${url}@${rate}`);
      if (opts.failFiles?.includes(url)) return Promise.reject(Object.assign(new Error('NotAllowedError'), { name: 'NotAllowedError' }));
      if (hold) {
        return new Promise<void>((resolve) => {
          pending.push({ resolve, signal });
          signal.addEventListener('abort', () => resolve(), { once: true });
        });
      }
      return Promise.resolve();
    },
    speak(text, lang, rate) {
      calls.push(`speak:${text}:${lang}@${rate}`);
      return opts.failSpeech ? Promise.reject(new Error('synthesis-failed')) : Promise.resolve();
    },
    hasChineseVoice: () => opts.voice ?? true,
  };
  return { backend, calls, pending, holdPlayback: () => (hold = true) };
}

const signal = () => new AbortController().signal;

describe('playing a chain', () => {
  it('stops at the first step that plays', async () => {
    const { backend, calls } = fakeBackend();
    const steps = planAudio(word('/w.mp3'), { hasChineseVoice: true });
    expect(await playSteps(steps, backend, 1, signal())).toBe('played');
    expect(calls).toEqual(['file:/w.mp3@1']);
  });

  it('a rejected recording (e.g. autoplay blocked) falls through to the voice, then syllables', async () => {
    const a = fakeBackend({ failFiles: ['/w.mp3'] });
    expect(await playSteps(planAudio(word('/w.mp3'), { hasChineseVoice: true }), a.backend, 0.75, signal())).toBe('played');
    expect(a.calls).toEqual(['file:/w.mp3@0.75', 'speak:你好:zh-CN@0.75']);

    const b = fakeBackend({ failFiles: ['/w.mp3'], failSpeech: true });
    expect(await playSteps(planAudio(word('/w.mp3'), { hasChineseVoice: true }), b.backend, 1, signal())).toBe('played');
    expect(b.calls).toEqual(['file:/w.mp3@1', 'speak:你好:zh-CN@1', 'file:/audio/syllables/ni3.mp3@1', 'file:/audio/syllables/hao3.mp3@1']);
  });

  it('syllables play in order; one failing syllable fails that step', async () => {
    const { backend, calls } = fakeBackend({ failFiles: ['/audio/syllables/hao3.mp3'] });
    expect(await playSteps(planAudio(word(null), { hasChineseVoice: false }), backend, 1, signal())).toBe('unavailable');
    expect(calls).toEqual(['file:/audio/syllables/ni3.mp3@1', 'file:/audio/syllables/hao3.mp3@1']);
  });

  it('reports unavailable when everything fails, and never throws — even if the backend throws synchronously', async () => {
    const { backend } = fakeBackend({ throwSync: true, failSpeech: true });
    await expect(playSteps(planAudio(word('/w.mp3'), { hasChineseVoice: true }), backend, 1, signal())).resolves.toBe('unavailable');
  });

  it('an aborted chain reports stopped and tries nothing further', async () => {
    const { backend, calls } = fakeBackend({ failFiles: ['/w.mp3'] });
    const c = new AbortController();
    c.abort();
    expect(await playSteps(planAudio(word('/w.mp3'), { hasChineseVoice: true }), backend, 1, c.signal)).toBe('stopped');
    expect(calls).toEqual([]);
  });
});

describe('AudioPlayer', () => {
  it('reports playing then idle, at the requested (clamped) rate', async () => {
    const { backend, calls } = fakeBackend();
    const player = new AudioPlayer(backend);
    const statuses: AudioStatus[] = [];
    const h = player.play(word('/w.mp3'), 2, (s) => statuses.push(s));
    expect(await h.done).toBe('played');
    expect(statuses).toEqual(['playing', 'idle']);
    expect(calls).toEqual(['file:/w.mp3@1.25']);
  });

  it('reports unavailable synchronously when nothing can play (sentence, no voice)', () => {
    const { backend } = fakeBackend({ voice: false });
    const player = new AudioPlayer(backend);
    const statuses: AudioStatus[] = [];
    player.play({ kind: 'sentence', text: '你好。' }, 1, (s) => statuses.push(s));
    expect(statuses).toEqual(['unavailable']);
    expect(player.canPlay({ kind: 'sentence', text: '你好。' })).toBe(false);
    expect(player.canPlay(word('/w.mp3'))).toBe(true);
  });

  it('starting another sound stops the first (one sound at a time)', async () => {
    const f = fakeBackend();
    f.holdPlayback();
    const player = new AudioPlayer(f.backend);
    const first: AudioStatus[] = [];
    const h1 = player.play(word('/a.mp3'), 1, (s) => first.push(s));
    const h2 = player.play(word('/b.mp3'), 1);
    expect(await h1.done).toBe('stopped');
    expect(first).toEqual(['playing', 'idle']);
    f.pending.at(-1)?.resolve();
    expect(await h2.done).toBe('played');
  });

  it('stop() ends playback and the status returns to idle', async () => {
    const f = fakeBackend();
    f.holdPlayback();
    const player = new AudioPlayer(f.backend);
    const statuses: AudioStatus[] = [];
    const h = player.play(word('/a.mp3'), 1, (s) => statuses.push(s));
    player.stop();
    expect(await h.done).toBe('stopped');
    expect(statuses).toEqual(['playing', 'idle']);
  });

  it('a throwing status listener does not break playback', async () => {
    const { backend } = fakeBackend();
    const player = new AudioPlayer(backend);
    const h = player.play(word('/w.mp3'), 1, () => {
      throw new Error('listener bug');
    });
    await expect(h.done).resolves.toBe('played');
  });
});
