// Streak line (design.md §5 Streak, §6 Today): seal + title (Charis 21) + state sentence.
//   active  — filled seal, "6-day streak" / "You studied today"
//   pending — outline seal, "6-day streak" / "Study today to keep it going"
//   zero    — dashed seal, "Welcome" / "Study today to start a streak"
//   broken  — zero look, "Welcome back" / "Start a new streak today" (never scolds)

import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Seal } from './Seal';
import styles from './StreakBadge.module.css';

export type StreakState = 'active' | 'pending' | 'zero' | 'broken';

export interface StreakBadgeProps {
  /** Current streak in days (shown on the seal; 0 for zero/broken). */
  count: number;
  state: StreakState;
  /** Override the default title / sentence (from the common catalogue). */
  title?: ReactNode;
  sentence?: ReactNode;
  /** Default "today-streak" (contracts/ui-routes.md). */
  testId?: string;
}

export function StreakBadge({ count, state, title, sentence, testId = 'today-streak' }: StreakBadgeProps) {
  const { t } = useTranslation();
  const zeroish = state === 'zero' || state === 'broken';
  const defaultTitle =
    state === 'broken' ? t('ui.streak.welcomeBack') : state === 'zero' ? t('ui.streak.welcome') : t('ui.streak.days', { count });
  const defaultSentence =
    state === 'active'
      ? t('ui.streak.studiedToday')
      : state === 'pending'
        ? t('ui.streak.keepGoing')
        : state === 'broken'
          ? t('ui.streak.startNew')
          : t('ui.streak.startStreak');
  return (
    <div className={styles.streak} data-testid={testId}>
      <Seal variant={state === 'active' ? 'filled' : state === 'pending' ? 'pending' : 'empty'}>{zeroish ? 0 : count}</Seal>
      <p className={styles.text}>
        <b className={styles.title}>{title ?? defaultTitle}</b>
        <span className={styles.sentence}>{sentence ?? defaultSentence}</span>
      </p>
    </div>
  );
}
