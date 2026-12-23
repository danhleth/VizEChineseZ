// Switch (design.md §5 Settings rows): 52 × 32, role="switch", hit area padded to 48 px.

import { cx } from '../lib/cx';
import styles from './Toggle.module.css';

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Accessible name. Use `labelledBy` instead when a visible label exists (SettingRow). */
  label?: string;
  labelledBy?: string;
  describedBy?: string;
  disabled?: boolean;
  'data-testid'?: string;
}

export function Toggle({ checked, onChange, label, labelledBy, describedBy, disabled, ...rest }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      className={cx(styles.switch)}
      onClick={() => onChange(!checked)}
      {...rest}
    />
  );
}
