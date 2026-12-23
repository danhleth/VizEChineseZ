// Pinyin (design.md §2.1, §3.2). Andika, lang="zh-Latn-pinyin", never breaks inside a word.
// Word pinyin is tone-coloured per syllable (colour is never the only signal: the mark is in the
// text and the accessible text names each tone). Sentence pinyin is plain ink-2.
// When `hidden`, a quiet "Show pinyin" button of the same height takes its place.

import { Fragment, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../lib/cx';
import type { Syllable } from '../types';
import { splitPinyin } from './pinyin';
import styles from './PinyinText.module.css';

export type PinyinSize = 'inherit' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';

export interface PinyinTextProps {
  /** Per-syllable text + tone (Word.syllables). Omit for plain sentence pinyin. */
  syllables?: readonly Syllable[];
  /** Display string (Word.pinyin or Example.pinyin): keeps spaces/capitals. Required without syllables. */
  text?: string;
  /** Tone colours (default true with syllables). Always false for tone-recall quiz options. */
  toneColors?: boolean;
  /** `sentence` = plain ink-2 (example sentences). */
  variant?: 'word' | 'sentence';
  size?: PinyinSize;
  /** Hide behind a "Show pinyin" button (showPinyin = false). Reveals locally on tap. */
  hidden?: boolean;
  /** Called when the learner reveals hidden pinyin. */
  onReveal?: () => void;
  className?: string;
}

/** "xué, tone 2; xí, tone 2" — what a screen reader says for tone-coloured pinyin. */
export function useToneDescription() {
  const { t } = useTranslation();
  return (syllables: readonly Syllable[]) =>
    syllables
      .map((s) => `${s.text}, ${s.tone >= 1 && s.tone <= 4 ? t('ui.pinyin.tone', { n: s.tone }) : t('ui.pinyin.neutral')}`)
      .join('; ');
}

export function PinyinText({
  syllables,
  text,
  toneColors = true,
  variant = 'word',
  size = 'inherit',
  hidden = false,
  onReveal,
  className,
}: PinyinTextProps) {
  const { t } = useTranslation();
  const [revealed, setRevealed] = useState(false);
  const describe = useToneDescription();

  if (hidden && !revealed) {
    return (
      <RevealPinyinButton
        size={size}
        onClick={() => {
          setRevealed(true);
          onReveal?.();
        }}
        label={t('ui.pinyin.show')}
      />
    );
  }

  const cls = cx(styles.py, styles[`size-${size}`], variant === 'sentence' && styles.sentence, className);

  if (!syllables || variant === 'sentence') {
    return (
      <span className={cls} lang="zh-Latn-pinyin">
        {text ?? syllables?.map((s) => s.text).join('')}
      </span>
    );
  }

  const pieces = splitPinyin(syllables, text);
  const colored = toneColors;
  return (
    <span className={cls}>
      <span lang="zh-Latn-pinyin" aria-hidden={colored ? true : undefined} className={styles.word}>
        {pieces.map((p, i) =>
          p.kind === 'gap' ? (
            p.text
          ) : (
            <Fragment key={i}>
              {i > 0 && pieces[i - 1]!.kind !== 'gap' && <wbr />}
              <span className={colored ? styles[`t${p.tone}`] : undefined}>{p.text}</span>
            </Fragment>
          ),
        )}
      </span>
      {colored && (
        <span className={styles.srOnly} lang="zh-Latn-pinyin">
          {describe(syllables)}
        </span>
      )}
    </span>
  );
}

/** The quiet "Show pinyin" button that stands in for hidden pinyin (same line height). */
export function RevealPinyinButton({ label, onClick, size = 'inherit' }: { label: ReactNode; onClick: () => void; size?: PinyinSize }) {
  return (
    <button type="button" className={cx(styles.reveal, styles[`size-${size}`])} onClick={onClick}>
      <span>{label}</span>
    </button>
  );
}
