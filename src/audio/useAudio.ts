// React hook for an audio control:
//
//   const { play, stop, status } = useAudio({ kind: 'word', hanzi, audio, syllableAudio });
//   <AudioButton status={status} onClick={play} />
//
// status: 'idle' | 'playing' | 'unavailable'. 'unavailable' is shown up front when nothing can
// play the source on this device (e.g. a sentence with no Chinese voice installed), or after
// every option in the chain failed. Plays at the learner's audio-speed setting, one sound at a
// time app-wide, and stops when the component unmounts.

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSettings } from '@/db/hooks';
import type { AudioSource } from './chain';
import { getAudioPlayer, type AudioStatus, type PlayHandle } from './player';

export interface UseAudio {
  readonly status: AudioStatus;
  /** Start playback (stops anything else playing). Never throws. */
  play(): void;
  stop(): void;
}

function sourceKey(source: AudioSource | null): string {
  if (!source) return '';
  switch (source.kind) {
    case 'word':
      return `w|${source.hanzi}|${source.audio ?? ''}|${source.syllableAudio.join(',')}`;
    case 'sentence':
      return `s|${source.text}`;
    case 'sound':
      return `a|${source.audio}`;
  }
}

export function useAudio(source: AudioSource | null): UseAudio {
  const { audioRate } = useSettings();
  const player = getAudioPlayer();
  const key = sourceKey(source);
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const handleRef = useRef<PlayHandle | null>(null);
  /** Identifies this hook's latest play() so callbacks from superseded plays are ignored. */
  const tokenRef = useRef<object | null>(null);

  const [voicesVersion, setVoicesVersion] = useState(0);
  useEffect(() => player.onVoicesChanged(() => setVoicesVersion((v) => v + 1)), [player]);

  const playable = source !== null && player.canPlay(source);
  const [status, setStatus] = useState<AudioStatus>(playable ? 'idle' : 'unavailable');

  // A different source, or voices finished loading: reset to the source's resting state.
  useEffect(() => {
    handleRef.current?.stop();
    handleRef.current = null;
    tokenRef.current = null;
    setStatus(playable ? 'idle' : 'unavailable');
  }, [key, voicesVersion, playable]);

  // Stop on unmount.
  useEffect(
    () => () => {
      tokenRef.current = null;
      handleRef.current?.stop();
      handleRef.current = null;
    },
    [],
  );

  const play = useCallback(() => {
    const current = sourceRef.current;
    if (!current) {
      setStatus('unavailable');
      return;
    }
    const token = {};
    tokenRef.current = token;
    try {
      // The callback may run synchronously (e.g. 'unavailable' at once), so it checks a token
      // created before the call rather than the returned handle.
      handleRef.current = player.play(current, audioRate, (s) => {
        if (tokenRef.current === token) setStatus(s);
      });
    } catch {
      setStatus('unavailable');
    }
  }, [player, audioRate]);

  const stop = useCallback(() => {
    handleRef.current?.stop();
  }, []);

  return { status, play, stop };
}
