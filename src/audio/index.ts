// Audio: fallback-chain planning (chain.ts), the player (player.ts) and the useAudio hook.
export { planAudio, pickChineseVoice, isMandarinVoice, clampRate, type AudioSource, type AudioStep, type VoiceLike } from './chain';
export { AudioPlayer, getAudioPlayer, setAudioPlayer, playSteps, createBrowserBackend, type AudioBackend, type AudioStatus, type PlayOutcome } from './player';
export { useAudio, type UseAudio } from './useAudio';
