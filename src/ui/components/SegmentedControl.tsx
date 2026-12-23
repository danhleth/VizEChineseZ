// Segmented control (design.md §5 Settings rows): sunk track, 42 px segments, selected = ink
// fill. A group of toggle buttons (aria-pressed); one is always selected. Segments share the
// width equally and their labels wrap rather than truncate.

import { cx } from '../lib/cx';
import styles from './SegmentedControl.module.css';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  /** Set when the label is in a fixed language, e.g. language names written in their own
   *  language: { value: 'vi', label: 'Tiếng Việt', lang: 'vi' }. */
  lang?: string;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible group name; or `labelledBy` pointing at a visible label. */
  label?: string;
  labelledBy?: string;
  'data-testid'?: string;
}

export function SegmentedControl<T extends string>({ options, value, onChange, label, labelledBy, ...rest }: SegmentedControlProps<T>) {
  return (
    <div
      className={styles.seg}
      role="group"
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      {...rest}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          lang={option.lang}
          className={cx(styles.segment)}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
