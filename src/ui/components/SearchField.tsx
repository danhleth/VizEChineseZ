// Search field + filter chips (design.md §5 Search field).

import { useId, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../lib/cx';
import { IconButton } from './Button';
import { Icon } from './Icon';
import styles from './SearchField.module.css';

export interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** Accessible label (visually hidden), e.g. "Search words". */
  label: string;
  /** e.g. "Search hanzi, pinyin or meaning" / "Tìm chữ Hán, pinyin hoặc nghĩa". */
  placeholder?: string;
  /** Default "words-search" (contracts/ui-routes.md). */
  testId?: string;
  /** id of an element describing the results (e.g. the live result count). */
  describedBy?: string;
}

export function SearchField({ value, onChange, label, placeholder, testId = 'words-search', describedBy }: SearchFieldProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();
  return (
    <div className={styles.search}>
      <Icon name="search" className={styles.icon} />
      <label htmlFor={id} className={styles.srOnly}>
        {label}
      </label>
      <input
        ref={inputRef}
        id={id}
        className={styles.input}
        type="search"
        inputMode="search"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="search"
        value={value}
        placeholder={placeholder}
        aria-describedby={describedBy}
        data-testid={testId}
        onChange={(event) => onChange(event.target.value)}
      />
      {value !== '' && (
        <IconButton
          icon="close"
          label={t('ui.search.clear')}
          className={styles.clear}
          onClick={() => {
            onChange('');
            inputRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}

export interface FilterChipsProps {
  /** Group label, e.g. "Filter by status". */
  label: string;
  children: ReactNode;
}

/** Wrapping row of filter chips (wraps onto two lines rather than scrolling sideways). */
export function FilterChips({ label, children }: FilterChipsProps) {
  return (
    <div className={styles.filters} role="group" aria-label={label}>
      {children}
    </div>
  );
}

export interface FilterChipProps {
  pressed: boolean;
  onClick: () => void;
  /** Optional leading glyph, e.g. <StatusSquare status="learning" decorative />. */
  glyph?: ReactNode;
  children: ReactNode;
}

/** 44 px pill with a 48 px hit area; selected = ink fill, aria-pressed. */
export function FilterChip({ pressed, onClick, glyph, children }: FilterChipProps) {
  return (
    <button type="button" className={cx(styles.chip)} aria-pressed={pressed} onClick={onClick}>
      {glyph}
      <span>{children}</span>
    </button>
  );
}
