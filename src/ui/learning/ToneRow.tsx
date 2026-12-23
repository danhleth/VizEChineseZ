// Tones view row (design.md §6 Foundation unit, "Tones"): contour | 36 px tone-coloured pinyin |
// "Tone 1" + description + example hanzi and gloss. Tap plays; the playing row gets a 2 px ink
// border and aria-pressed.

import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../lib/cx';
import type { Tone } from '../types';
import { ToneShape } from './ToneShape';
import styles from './ToneRow.module.css';

export interface ToneRowProps {
  tone: Tone;
  /** Toned syllable, e.g. "mā". */
  pinyin: string;
  /** Description, e.g. "High and level, held steady". */
  description: ReactNode;
  /** Example, e.g. <><Hanzi>妈</Hanzi> mum / mẹ</>. */
  example?: ReactNode;
  playing?: boolean;
  onPlay: () => void;
  /** Accessible name, e.g. "Tone 1, mā, high and level. Play". */
  label?: string;
  /** Override "Tone 1" / "Neutral tone". */
  name?: string;
}

export function ToneRow({ tone, pinyin, description, example, playing = false, onPlay, label, name }: ToneRowProps) {
  const { t } = useTranslation();
  const toneName = name ?? (tone === 5 ? t('ui.tone.neutral') : t('ui.tone.name', { n: tone }));
  return (
    <button
      type="button"
      className={cx(styles.row, playing && styles.playing)}
      aria-pressed={playing}
      aria-label={label}
      data-testid="audio-play"
      onClick={onPlay}
    >
      <ToneShape tone={tone} size={56} />
      <span className={cx(styles.py, styles[`t${tone}`])} lang="zh-Latn-pinyin">
        {pinyin}
      </span>
      <span className={styles.text}>
        <b className={styles.name}>{toneName}</b>
        <span className={styles.desc}>{description}</span>
        {example != null && <span className={styles.ex}>{example}</span>}
      </span>
    </button>
  );
}

export function ToneList({ children }: { children: ReactNode }) {
  return <div className={styles.list}>{children}</div>;
}
