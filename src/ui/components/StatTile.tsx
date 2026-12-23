// Stat tile (design.md §5): flat sheet, 12 px radius, hairline; number in Charis 700 36 px with a
// 14 px label underneath. No icons, no trend arrows. StatGrid lays them out 2 × 2 on phones and
// 4 across on wide screens.

import type { ReactNode } from 'react';
import styles from './StatTile.module.css';

export interface StatTileProps {
  /** The number ("11", "—"), or a <Seal> for the current-streak tile. */
  value: ReactNode;
  /** Small unit after the number, e.g. "%". */
  unit?: ReactNode;
  /** Label under the number, e.g. "Best streak, days". */
  label: ReactNode;
}

export function StatTile({ value, unit, label }: StatTileProps) {
  return (
    <div className={styles.stat}>
      <p className={styles.n}>
        {value}
        {unit != null && <small>{unit}</small>}
      </p>
      <p className={styles.l}>{label}</p>
    </div>
  );
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className={styles.grid}>{children}</div>;
}
