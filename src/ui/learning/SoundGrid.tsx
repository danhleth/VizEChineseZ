// Sound grid for initials / finals (design.md §5 "Sound grid"). Tiles sit 4 across at 360 px and
// 6 on wide screens, grouped (b p m f / d t n l / …) under 14 px group titles. A tile: 72 px
// sheet, pinyin label in Andika 24, a small example syllable in ink-2.
// States: idle · playing (ink fill, bars) · heard (6 px ink dot) · unavailable (dashed).
// The hint for the last-tapped sound shows in SoundHint, a polite live region under the grid.

import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../lib/cx';
import styles from './SoundGrid.module.css';

export interface SoundTileProps {
  /** The sound, e.g. "zh". */
  label: string;
  /** Example syllable, e.g. "zhī". */
  example?: string;
  status?: 'idle' | 'playing' | 'unavailable';
  heard?: boolean;
  onPlay: () => void;
  /** Accessible name; default "Play zh". */
  ariaLabel?: string;
}

export function SoundTile({ label, example, status = 'idle', heard = false, onPlay, ariaLabel }: SoundTileProps) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className={cx(styles.tile, status === 'playing' && styles.playing, status === 'unavailable' && styles.unavailable)}
      aria-label={ariaLabel ?? t('ui.audio.play', { text: label })}
      aria-pressed={status === 'unavailable' ? undefined : status === 'playing'}
      aria-description={heard ? t('ui.status.heard') : undefined}
      data-testid="audio-play"
      onClick={onPlay}
    >
      <span className={styles.label} lang="zh-Latn-pinyin">
        {label}
      </span>
      {example && (
        <span className={styles.example} lang="zh-Latn-pinyin">
          {example}
        </span>
      )}
      {status === 'playing' && (
        <span className={styles.bars} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      )}
      {heard && <span className={styles.dot} aria-hidden="true" />}
    </button>
  );
}

export interface SoundGroupProps {
  title: ReactNode;
  children: ReactNode;
}

/** One place-of-articulation / final-family group. */
export function SoundGroup({ title, children }: SoundGroupProps) {
  return (
    <section className={styles.group}>
      <h3 className={styles.groupTitle}>{title}</h3>
      <div className={styles.grid}>{children}</div>
    </section>
  );
}

export function SoundGrid({ children }: { children: ReactNode }) {
  return <div className={styles.groups}>{children}</div>;
}

/** Fixed panel under the grid with the hint for the last-tapped sound (aria-live polite). */
export function SoundHint({ children }: { children?: ReactNode }) {
  return (
    <div className={styles.hint} aria-live="polite">
      {children}
    </div>
  );
}
