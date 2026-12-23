// List rows (design.md §5 List row): ≥ 64 px, leading | content | trailing, 1 px hairlines
// between rows, no cards. Use inside <RowList> for the hairlines; a row is a router link (`to`),
// a button (`onClick`) or static.

import { Children, type ReactNode } from 'react';
import { Link } from 'react-router';
import { cx } from '../lib/cx';
import { Icon } from './Icon';
import styles from './ListRow.module.css';

export interface ListRowProps {
  /** Leading slot: hanzi, a status square, a seal. */
  leading?: ReactNode;
  /** Width of the leading column: `auto` (default) or `status` (48 px, Learn path). */
  leadingWidth?: 'auto' | 'status';
  /** Bold first line (Learn path, Settings). Optional. */
  title?: ReactNode;
  /** Remaining lines (pinyin, gloss, meta). */
  children?: ReactNode;
  /** Trailing slot (status square). Ignored when `chevron` is set. */
  trailing?: ReactNode;
  /** Show a chevron (navigation lists). */
  chevron?: boolean;
  /** Recommended next item: 3 px ink rule on the left (Learn path). */
  emphasis?: boolean;
  /** Router destination → renders a link. */
  to?: string;
  /** Click handler → renders a button (when `to` is absent). */
  onClick?: () => void;
  'aria-label'?: string;
  'data-testid'?: string;
}

export function ListRow({
  leading,
  leadingWidth = 'auto',
  title,
  children,
  trailing,
  chevron = false,
  emphasis = false,
  to,
  onClick,
  ...rest
}: ListRowProps) {
  const className = cx(
    styles.row,
    leading == null && styles.noLeading,
    leadingWidth === 'status' && styles.statusLead,
    emphasis && styles.emphasis,
    (to != null || onClick != null) && styles.interactive,
  );
  const content = (
    <>
      {leading != null && <span className={styles.leading}>{leading}</span>}
      <span className={styles.body}>
        {title != null && <span className={styles.title}>{title}</span>}
        {children}
      </span>
      {chevron ? <Icon name="chevron" className={styles.chev} /> : trailing != null ? <span className={styles.trailing}>{trailing}</span> : <span />}
    </>
  );
  if (to != null) {
    return (
      <Link to={to} className={className} {...rest}>
        {content}
      </Link>
    );
  }
  if (onClick != null) {
    return (
      <button type="button" className={className} onClick={onClick} {...rest}>
        {content}
      </button>
    );
  }
  return (
    <div className={className} {...rest}>
      {content}
    </div>
  );
}

/** A list of rows separated by hairlines. Each child is wrapped in an <li>. */
export function RowList({ children, 'aria-label': ariaLabel }: { children: ReactNode; 'aria-label'?: string }) {
  return (
    <ul className={styles.list} role="list" aria-label={ariaLabel}>
      {Children.map(children, (child) => (child == null || child === false ? null : <li>{child}</li>))}
    </ul>
  );
}

/** Secondary line inside a row ("Completed", "Next", "12 strokes"). */
export function RowMeta({ children }: { children: ReactNode }) {
  return <span className={styles.meta}>{children}</span>;
}
