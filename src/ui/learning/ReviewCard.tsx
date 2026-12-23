// Review card (design.md §5 "Review card", §6 /review): level-1 sheet with a direction line
// (icon + "Recall the meaning" / "Listen and recall" / "Recall the characters"), the prompt,
// then — once revealed — a dashed divider and the reveal zone (pinyin, audio, glosses, one
// example line). The reveal zone is a polite live region. Footer controls: RevealButton,
// then GradeButtons, in SessionFrame's footer.

import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../components/Card';
import { Icon, type IconName } from '../components/Icon';
import styles from './ReviewCard.module.css';

export type ReviewDirection = 'recognition' | 'listening' | 'production';

const DIRECTION: Record<ReviewDirection, { icon: IconName; key: 'ui.review.directionRecognition' | 'ui.review.directionListening' | 'ui.review.directionProduction' }> = {
  recognition: { icon: 'eye', key: 'ui.review.directionRecognition' },
  listening: { icon: 'ear', key: 'ui.review.directionListening' },
  production: { icon: 'pen', key: 'ui.review.directionProduction' },
};

export interface ReviewCardProps {
  direction: ReviewDirection;
  /** recognition: <WordCells size="auto" pinyin={showPinyin ? 'show' : 'hide'} …/> (136 px for 2 chars)
   *  listening: <AudioButton size="lg" …/> · production: <GlossBlock size="card" …/> */
  prompt: ReactNode;
  revealed: boolean;
  /** Shown after reveal: pinyin + small audio, GlossBlock, ExampleBlock size="compact" label={false};
   *  for production, the WordCells. */
  answer: ReactNode;
}

export function ReviewCard({ direction, prompt, revealed, answer }: ReviewCardProps) {
  const { t } = useTranslation();
  const d = DIRECTION[direction];
  return (
    <Card as="article" className={styles.card}>
      <p className={styles.direction}>
        <Icon name={d.icon} size="sm" />
        {t(d.key)}
      </p>
      <div className={styles.prompt}>{prompt}</div>
      <div className={styles.reveal} aria-live="polite">
        {revealed && <div className={styles.zone}>{answer}</div>}
      </div>
    </Card>
  );
}

/** Centred row used in the reveal zone: tone-coloured pinyin (24 px) next to a small audio button. */
export function RevealLine({ children }: { children: ReactNode }) {
  return <div className={styles.line}>{children}</div>;
}
