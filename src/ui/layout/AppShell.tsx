// App shell for tab screens (design.md §4 Breakpoints, §5 Navigation).
// < 840 px: one column with a 64 px bottom bar (+ safe area) on the sheet surface.
// ≥ 840 px: a 96 px side rail on the left. Five destinations, each a character in a cell plus a
// 12 px label: the glyph is aria-hidden and the label is the link's accessible name; the current
// one is an ink-filled cell with a bold label and aria-current="page" (set by NavLink).

import type { ReactNode } from 'react';
import { NavLink } from 'react-router';
import styles from './AppShell.module.css';

export interface NavItem {
  to: string;
  /** Visible label and accessible name ("Today" / "Hôm nay"). At most 8 characters. */
  label: string;
  /** The character in the cell: 今 学 词 进 设. */
  glyph: string;
  /** Match the path exactly (Today "/"). */
  end?: boolean;
}

export interface PrimaryNavProps {
  items: readonly NavItem[];
  /** Landmark name ("Primary"). */
  label: string;
}

export function PrimaryNav({ items, label }: PrimaryNavProps) {
  return (
    <nav className={styles.nav} aria-label={label}>
      <ul className={styles.navList} role="list">
        {items.map((item) => (
          <li key={item.to}>
            <NavLink to={item.to} end={item.end} className={styles.navLink}>
              <span className={styles.glyph} lang="zh-Hans" aria-hidden="true">
                {item.glyph}
              </span>
              <span className={styles.navLabel}>{item.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export interface AppShellProps {
  /** The <PrimaryNav>. */
  nav: ReactNode;
  /** The screen (an <Outlet /> in the app). */
  children: ReactNode;
}

export function AppShell({ nav, children }: AppShellProps) {
  return (
    <div className={styles.shell}>
      <main className={styles.main}>{children}</main>
      {nav}
    </div>
  );
}
