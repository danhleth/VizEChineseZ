// The seal (印章, design.md §5 Streak): a cinnabar chop rotated −3° with an inner carved
// hairline. The one warm accent — only where the learner earned it (streak, completed lessons).
// `stamp` plays the one orchestrated motion (lesson summary): 520 ms, scale 1.25 → 1,
// rotate −8° → −3°; under reduced motion it simply appears.

import type { ReactNode } from 'react';
import { cx } from '../lib/cx';
import styles from './Seal.module.css';

export type SealVariant = 'filled' | 'pending' | 'empty';

export interface SealProps {
  /** A number (Charis 700) or one hanzi (Kai), e.g. 6 or "你". */
  children: ReactNode;
  /** filled = earned; pending = outline in seal ink; empty = dashed grey, no rotation. */
  variant?: SealVariant;
  /** sm 36 (Learn path), md 48 (streak, default), lg 52 (stat tile), xl 96 (all lessons done, summary). */
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Play the stamp-in motion once on mount. */
  stamp?: boolean;
  /** Accessible name when the seal stands alone; otherwise it is decorative. */
  label?: string;
}

function isHanzi(node: ReactNode): node is string {
  return typeof node === 'string' && /\p{Script=Han}/u.test(node);
}

export function Seal({ children, variant = 'filled', size = 'md', stamp = false, label }: SealProps) {
  const hanzi = isHanzi(children);
  return (
    <span
      className={cx(styles.seal, styles[variant], styles[size], hanzi && styles.hz, stamp && styles.stamp)}
      lang={hanzi ? 'zh-Hans' : undefined}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {children}
    </span>
  );
}
