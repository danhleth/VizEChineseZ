// Settings rows and groups (design.md §5 Settings rows, §7). Label 16 bold + optional 14 help.
// `layout="stacked"` puts the control below (segmented); `layout="inline"` keeps it on the right
// (stepper, switch) and lets the label and help wrap.

import { useId, type ReactNode } from 'react';
import { cx } from '../lib/cx';
import styles from './SettingRow.module.css';

export interface SettingRowProps {
  label: ReactNode;
  help?: ReactNode;
  layout?: 'stacked' | 'inline';
  /** The control. A function receives the ids to wire up: labelledBy={labelId} describedBy={helpId}. */
  children: ReactNode | ((ids: { labelId: string; helpId: string | undefined }) => ReactNode);
}

export function SettingRow({ label, help, layout = 'stacked', children }: SettingRowProps) {
  const labelId = useId();
  const helpId = useId();
  const ids = { labelId, helpId: help != null ? helpId : undefined };
  return (
    <div className={cx(styles.row, layout === 'inline' && styles.inline)}>
      <div className={styles.text}>
        <span id={labelId} className={styles.label}>
          {label}
        </span>
        {help != null && (
          <span id={helpId} className={styles.help}>
            {help}
          </span>
        )}
      </div>
      <div className={styles.control}>{typeof children === 'function' ? children(ids) : children}</div>
    </div>
  );
}

export function SettingGroup({ title, children }: { title: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section className={styles.group} aria-labelledby={id}>
      <h2 id={id} className={styles.groupTitle}>
        {title}
      </h2>
      {children}
    </section>
  );
}
