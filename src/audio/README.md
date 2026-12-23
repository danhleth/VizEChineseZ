# src/audio — audio player (owner: core engineer, Track C, T032)

`chain.ts` (pure): which audio to try — word: recording → device zh-CN voice → per-syllable
recordings; sentence: device voice only; sound: recording. `player.ts`: runs a chain on a
backend (HTMLAudioElement / speechSynthesis), one sound at a time, never throws.
`useAudio(source)` → `{ play, stop, status: 'idle' | 'playing' | 'unavailable' }`.
