// Tone pitch-shape diagram (design.md §3.2, §5 "Tone pitch-shape diagram"): a square on sunk
// with five dashed level lines and a 5 px round-capped contour, in the tone colour.
// 56 px in the tones view and drill feedback, 40 px in drill options.

import { useTranslation } from 'react-i18next';
import { cx } from '../lib/cx';
import type { Tone } from '../types';
import styles from './ToneShape.module.css';

const CONTOURS: Record<1 | 2 | 3 | 4, string> = {
  1: 'M12 10H48',
  2: 'M12 30L48 10',
  3: 'M12 40Q22 52 30 50T48 20',
  4: 'M12 10L48 50',
};

export interface ToneShapeProps {
  tone: Tone;
  size?: 40 | 56;
  /** Tone colour (default true). */
  colored?: boolean;
  /** Give it an accessible name ("Tone 3") instead of hiding it (when it stands alone). */
  labelled?: boolean;
}

export function ToneShape({ tone, size = 56, colored = true, labelled = false }: ToneShapeProps) {
  const { t } = useTranslation();
  const a11y = labelled
    ? { role: 'img', 'aria-label': tone === 5 ? t('ui.tone.neutral') : t('ui.tone.name', { n: tone }) }
    : { 'aria-hidden': true as const };
  return (
    <svg
      className={cx(styles.contour, colored && styles[`t${tone}`])}
      viewBox="0 0 60 60"
      width={size}
      height={size}
      focusable="false"
      {...a11y}
    >
      <path className={styles.lv} d="M4 10H56M4 20H56M4 30H56M4 40H56M4 50H56" />
      {tone === 5 ? <circle cx="30" cy="40" r="5" fill="currentColor" /> : <path className={styles.c} d={CONTOURS[tone]} />}
    </svg>
  );
}
