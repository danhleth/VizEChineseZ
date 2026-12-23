// Quiz option (design.md §5 "Quiz option"). Full width, ≥ 56 px, rule-strong border, sheet
// fill. Answering is immediate on tap (no Check button).
//   default · hover (ink border) · focus ring · selected (2 px ink; only if a confirm step is
//   ever added) · correct (correct-bg, 2 px border, "✓ Correct") · wrong (wrong-bg, "✕ Your
//   answer") · rest (after answering: ink-2, disabled).
// Key badges 1–4 show on fine pointers. On correct/wrong surfaces pinyin takes the state colour.

import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../components/Icon';
import { cx } from '../lib/cx';
import type { Glosses, GlossLanguage, Syllable, Tone } from '../types';
import { GlossBlock } from './GlossBlock';
import { Hanzi } from './Hanzi';
import { PinyinText } from './PinyinText';
import { ToneShape } from './ToneShape';
import styles from './QuizOption.module.css';

export type QuizOptionState = 'default' | 'selected' | 'correct' | 'wrong' | 'rest';

export interface QuizOptionProps {
  state?: QuizOptionState;
  onSelect: () => void;
  /** 1–4: the key badge and shortcut shown on fine pointers. */
  keyNumber?: number;
  /** The option content: <OptionGloss>, <OptionHanzi>, <OptionPinyin> or <OptionTone>. */
  children: ReactNode;
  /** id of the feedback sheet, set on the chosen option after answering. */
  describedBy?: string;
  /** Default "quiz-option"; the tone/syllable drill passes "drill-option". */
  testId?: string;
}

export function QuizOption({ state = 'default', onSelect, keyNumber, children, describedBy, testId = 'quiz-option' }: QuizOptionProps) {
  const { t } = useTranslation();
  const answered = state === 'correct' || state === 'wrong' || state === 'rest';
  const onState = state === 'correct' || state === 'wrong';
  return (
    <button
      type="button"
      className={cx(styles.option, styles[state])}
      disabled={answered}
      aria-pressed={state === 'selected' ? true : undefined}
      aria-describedby={describedBy}
      data-testid={testId}
      data-state={state}
      data-on-state={onState ? '' : undefined}
      onClick={onSelect}
    >
      {keyNumber != null && (
        <span className={styles.key} aria-hidden="true">
          {keyNumber}
        </span>
      )}
      <span className={styles.content}>{children}</span>
      {state === 'correct' ? (
        <span className={cx(styles.state, styles.stateCorrect)}>
          <Icon name="check" size="sm" />
          {t('ui.quiz.correct')}
        </span>
      ) : state === 'wrong' ? (
        <span className={cx(styles.state, styles.stateWrong)}>
          <Icon name="cross" size="sm" />
          {t('ui.quiz.yourAnswer')}
        </span>
      ) : null}
    </button>
  );
}

export interface QuizOptionsProps {
  children: ReactNode;
  /** Accessible group name (default "Answers"). */
  label?: string;
  /** `list` (default, stacked) or `grid` (≥ 96 px tiles, tone / syllable drill): four options 2 × 2; three in one row where it fits, else 2 + 1 full width. */
  layout?: 'list' | 'grid';
  /** Keyboard 1–4 picks option index 0–3. Omit to disable the shortcut (e.g. after answering). */
  onKeyPick?: (index: number) => void;
}

export function QuizOptions({ children, label, layout = 'list', onKeyPick }: QuizOptionsProps) {
  const { t } = useTranslation();
  useEffect(() => {
    if (!onKeyPick) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || isTyping(event.target)) return;
      const n = Number(event.key);
      if (n >= 1 && n <= 4) {
        event.preventDefault();
        onKeyPick(n - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onKeyPick]);
  return (
    <div className={cx(styles.options, layout === 'grid' && styles.grid)} role="group" aria-label={label ?? t('ui.quiz.answers')}>
      {children}
    </div>
  );
}

export function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

/** Meaning option: a gloss block (18 px). */
export function OptionGloss({ gloss, languages }: { gloss: Glosses; languages: readonly GlossLanguage[] }) {
  return <GlossBlock gloss={gloss} languages={languages} size="option" inInteractive tags={false} />;
}

/** Character option: 40 px hanzi, optionally with tone-coloured pinyin (listening questions). */
export function OptionHanzi({ hanzi, syllables, pinyin }: { hanzi: string; syllables?: readonly Syllable[]; pinyin?: string }) {
  return (
    <span className={styles.hanziOpt}>
      <Hanzi size="option">{hanzi}</Hanzi>
      {syllables && <PinyinText syllables={syllables} text={pinyin} size="lg" />}
    </span>
  );
}

/** Tone / pinyin recall option: 28 px pinyin, NEVER tone-coloured (the colour would give the
 *  answer away). Takes plain text on purpose. */
export function OptionPinyin({ text }: { text: string }) {
  return (
    <span className={styles.pinyinOpt} lang="zh-Latn-pinyin">
      {text}
    </span>
  );
}

/** Tone drill option: 40 px pitch shape, toned pinyin and the tone name ("Tone 2").
 *  `colored={false}` draws the shape in ink, for questions where colour must not hint. */
export function OptionTone({ tone, pinyin, name, colored = true }: { tone: Tone; pinyin: string; name?: string; colored?: boolean }) {
  const { t } = useTranslation();
  return (
    <span className={styles.toneOpt}>
      <ToneShape tone={tone} size={40} colored={colored} />
      <span className={styles.pinyinOpt} lang="zh-Latn-pinyin">
        {pinyin}
      </span>
      <span className={styles.toneName}>{name ?? (tone === 5 ? t('ui.tone.neutral') : t('ui.tone.name', { n: tone }))}</span>
    </span>
  );
}
