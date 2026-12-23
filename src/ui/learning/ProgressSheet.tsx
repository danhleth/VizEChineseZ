// HSK progress sheet (design.md §6 /progress): 150 cells in course order, 15 columns on phones
// and 30 on wide screens, filling with ink (□ not started, ◩ learning, ■ well known).
// role="img" with a summary label; the legend writes the states out.
// Also: DailyMeter ("New words today: 6 of 10" + ten 14 px squares) and MiniWordStrip (Today's
// one-line preview of due words in 36 px cells + "+15 more").

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StatusSquare } from '../components/StatusSquare';
import { cx } from '../lib/cx';
import type { WordStatus } from '../types';
import { TianzigeCell } from './TianzigeCell';
import styles from './ProgressSheet.module.css';

export interface ProgressSheetProps {
  /** One status per HSK 1 word, in course order. */
  statuses: readonly WordStatus[];
  /** Override the summary label ("150 words: 20 well known, 26 learning, 104 not started"). */
  label?: string;
}

export function ProgressSheet({ statuses, label }: ProgressSheetProps) {
  const { t } = useTranslation();
  const known = statuses.filter((s) => s === 'known').length;
  const learning = statuses.filter((s) => s === 'learning').length;
  const summary =
    label ?? t('ui.progress.sheet', { total: statuses.length, known, learning, notStarted: statuses.length - known - learning });
  return (
    <div className={styles.sheet} role="img" aria-label={summary}>
      {statuses.map((s, i) => (
        <i key={i} className={cx(s === 'learning' && styles.l, s === 'known' && styles.k)} />
      ))}
    </div>
  );
}

/** Legend under the sheet: ■ Well known · ◩ Learning · □ Not started. */
export function ProgressLegend() {
  const { t } = useTranslation();
  return (
    <div className={styles.legend}>
      <span>
        <StatusSquare status="known" decorative />
        {t('ui.status.known')}
      </span>
      <span>
        <StatusSquare status="learning" decorative />
        {t('ui.status.learning')}
      </span>
      <span>
        <StatusSquare status="not-started" decorative />
        {t('ui.status.notStarted')}
      </span>
    </div>
  );
}

export interface DailyMeterProps {
  /** New words learned today. */
  count: number;
  /** Daily limit. */
  total: number;
  /** Visible text, e.g. "New words today: 6 of 10". */
  label: ReactNode;
}

export function DailyMeter({ count, total, label }: DailyMeterProps) {
  return (
    <div className={styles.meter}>
      <span>{label}</span>
      <span className={styles.meterCells} aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <i key={i} className={cx(i < count && styles.on)} />
        ))}
      </span>
    </div>
  );
}

export interface MiniWordStripProps {
  /** Words to preview, in order (e.g. the first due words). */
  words: readonly string[];
  /** Total number of words the strip stands for (e.g. 18 due) — drives "+N more". Default words.length. */
  total?: number;
  /** "+N more" text; default t('ui.more', { count }). */
  moreLabel?: (count: number) => string;
  /** Show only as many whole words as fit on one line (default true). */
  oneLine?: boolean;
}

/** Decorative preview (aria-hidden): write the count out in text elsewhere. */
export function MiniWordStrip({ words, total, moreLabel, oneLine = true }: MiniWordStripProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const all = total ?? words.length;
  const labelFor = (n: number) => (moreLabel ? moreLabel(n) : t('ui.more', { count: n }));
  const labelRef = useRef(labelFor);
  labelRef.current = labelFor;
  const [fit, setFit] = useState(words.length);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const items = Array.from(el.querySelectorAll<HTMLElement>('[data-word]'));
      const more = el.querySelector<HTMLElement>('[data-more]');
      if (!more) return;
      items.forEach((n) => (n.style.display = ''));
      more.style.display = 'none';
      let count = items.length;
      const top = items[0]?.offsetTop ?? 0;
      // Anything starting above the bottom of the first word is on the first line.
      const firstLineBottom = top + (items[0]?.offsetHeight ?? 0);
      if (oneLine) {
        const firstWrapped = items.findIndex((n) => n.offsetTop >= firstLineBottom);
        if (firstWrapped >= 0) count = firstWrapped;
      }
      if (all - count > 0) {
        more.style.display = '';
        for (;;) {
          items.forEach((n, i) => (n.style.display = i < count ? '' : 'none'));
          more.dataset['label'] = labelRef.current(all - count);
          if (!oneLine || count <= 1 || more.offsetTop < firstLineBottom) break;
          count--;
        }
      }
      setFit(count);
    };
    measure();
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => ro.disconnect();
  }, [words, all, oneLine]);

  const rest = all - fit;
  return (
    <div ref={ref} className={styles.strip} aria-hidden="true">
      {words.map((w, i) => (
        <span key={i} className={styles.word} data-word="">
          {Array.from(w).map((c, j) => (
            <TianzigeCell key={j} char={c} size="mini" decorative className={j > 0 ? styles.joined : undefined} />
          ))}
        </span>
      ))}
      <span className={styles.more} data-more="" data-label={rest > 0 ? labelFor(rest) : ''} />
    </div>
  );
}
