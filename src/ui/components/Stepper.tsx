// Stepper (design.md §5 Settings rows): 48 px round − and + with the value between them.
// Used for "New words per day" (1–50) and "Reviews per session" (10–100).

import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';
import styles from './Stepper.module.css';

export interface StepperProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** id of the visible label (SettingRow) — names the buttons ("Fewer: New words per day"). */
  labelledBy?: string;
  decreaseLabel?: string;
  increaseLabel?: string;
  /** Formats the shown value (e.g. Intl). */
  format?: (value: number) => string;
}

export function Stepper({ value, min, max, step = 1, onChange, labelledBy, decreaseLabel, increaseLabel, format }: StepperProps) {
  const { t } = useTranslation();
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <span className={styles.stepper} role="group" aria-labelledby={labelledBy}>
      <button
        type="button"
        className={styles.btn}
        aria-label={decreaseLabel ?? t('ui.stepper.decrease')}
        disabled={value <= min}
        onClick={() => onChange(clamp(value - step))}
      >
        <Icon name="minus" size="sm" />
      </button>
      <output className={styles.value} aria-live="polite">
        {format ? format(value) : value}
      </output>
      <button
        type="button"
        className={styles.btn}
        aria-label={increaseLabel ?? t('ui.stepper.increase')}
        disabled={value >= max}
        onClick={() => onChange(clamp(value + step))}
      >
        <Icon name="plus" size="sm" />
      </button>
    </span>
  );
}
