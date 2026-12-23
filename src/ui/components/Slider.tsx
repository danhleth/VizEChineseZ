// Slider: a styled native range input. Not used by the approved screens (Settings uses a Stepper
// for counts and a SegmentedControl for audio speed — design.md §5); provided because T009 lists
// it, for any future continuous setting.

import type { CSSProperties } from 'react';
import styles from './Slider.module.css';

export interface SliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** Accessible name, or `labelledBy`. */
  label?: string;
  labelledBy?: string;
  /** Spoken value, e.g. "1.25 times speed". */
  valueText?: string;
}

export function Slider({ value, min, max, step = 1, onChange, label, labelledBy, valueText }: SliderProps) {
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <input
      type="range"
      className={styles.slider}
      style={{ '--fill': `${pct}%` } as CSSProperties}
      min={min}
      max={max}
      step={step}
      value={value}
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      aria-valuetext={valueText}
      onChange={(event) => onChange(Number(event.target.value))}
    />
  );
}
