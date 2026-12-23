// Audio button (design.md §5 "Audio button").
//   idle        — 1.5 px ink ring, speaker icon
//   playing     — ink fill, three bars (static under reduced motion), aria-pressed="true";
//                 tapping again should restart playback (the caller's onPlay does that)
//   unavailable — dashed ring, speaker with a slash, "No audio on this device" beside it; still
//                 focusable, tapping it shows how to fix it.
// Accessible name "Play 谢谢". Speed comes from Settings; no per-button speed control.

import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../components/Icon';
import { cx } from '../lib/cx';
import type { AudioStatus } from '../types';
import styles from './AudioButton.module.css';

export interface AudioButtonProps {
  status: AudioStatus;
  /** Start (or restart) playback. Not called while unavailable. */
  onPlay: () => void;
  /** What is played, for the accessible name "Play {{text}}" — e.g. "谢谢". */
  text?: string;
  /** Full accessible name; overrides `text` (e.g. t('ui.audio.playExample')). */
  label?: string;
  /** md 56 (word card, default), sm 44 visual / 48 hit (inline, rows, example), lg 88 (listening prompt, drill). */
  size?: 'sm' | 'md' | 'lg';
  /** Show "No audio on this device" next to the unavailable button (default: md and lg). */
  showUnavailableText?: boolean;
  /** Called when the unavailable button is tapped (the help line is shown either way). */
  onUnavailable?: () => void;
  /** Default "audio-play" (contracts/ui-routes.md). */
  testId?: string;
}

export function AudioButton({
  status,
  onPlay,
  text,
  label,
  size = 'md',
  showUnavailableText,
  onUnavailable,
  testId = 'audio-play',
}: AudioButtonProps) {
  const { t } = useTranslation();
  const [helpOpen, setHelpOpen] = useState(false);
  const helpId = useId();
  const unavailable = status === 'unavailable';
  const name = label ?? (text ? t('ui.audio.play', { text }) : t('actions.playAudio'));
  const withText = showUnavailableText ?? size !== 'sm';
  const button = (
    <button
      type="button"
      className={cx(styles.audio, styles[size], status === 'playing' && styles.playing, unavailable && styles.unavailable)}
      aria-label={name}
      aria-pressed={unavailable ? undefined : status === 'playing'}
      aria-expanded={unavailable ? helpOpen : undefined}
      aria-describedby={unavailable && helpOpen ? helpId : undefined}
      data-testid={testId}
      data-status={status}
      onClick={() => {
        if (unavailable) {
          setHelpOpen((v) => !v);
          onUnavailable?.();
        } else {
          onPlay();
        }
      }}
    >
      {status === 'playing' ? (
        <span className={styles.bars} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      ) : (
        <Icon name={unavailable ? 'speakerOff' : 'speaker'} size={size === 'sm' ? 'sm' : 'md'} />
      )}
    </button>
  );
  if (!unavailable) return button;
  return (
    <span className={styles.wrap}>
      <span className={styles.row}>
        {button}
        {withText && <span className={styles.note}>{t('ui.audio.unavailable')}</span>}
      </span>
      {helpOpen && (
        <span id={helpId} className={styles.help}>
          {t('ui.audio.unavailableHelp')}
        </span>
      )}
    </span>
  );
}
