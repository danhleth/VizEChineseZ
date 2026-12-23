// Word card (design.md §5 "Word card", sheet level 1). In order: cells; pinyin under each
// cell; the audio button; gloss block; hairline + Example (target word underlined, 44 px audio,
// plain pinyin, translations); hairline + one character link per unique character; optional
// lesson note. Absent data → its section is absent.
//
// Also exported for screens that compose their own card (review reveal zone, Today first run):
// ExampleBlock, CharacterLink, LessonNote.

import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Card, Divider, SectionLabel } from '../components/Card';
import { Icon } from '../components/Icon';
import { Paragraphs } from '../components/Paragraphs';
import { cx } from '../lib/cx';
import type { AudioStatus, ExampleLike, GlossLanguage, StrokeData, WordLike } from '../types';
import { AudioButton } from './AudioButton';
import { GlossBlock } from './GlossBlock';
import { PinyinText } from './PinyinText';
import { TianzigeCell } from './TianzigeCell';
import { WordCells } from './WordCells';
import styles from './WordCard.module.css';

export interface CharacterLinkInfo {
  char: string;
  /** null when the character has no stroke data → "Stroke order not available". */
  strokeCount: number | null;
  /** Router path, e.g. to.character(char). */
  to: string;
}

export interface WordCardProps {
  word: WordLike;
  /** Settings.glossLanguages. */
  glossLanguages: readonly GlossLanguage[];
  /**
   * Settings.showPinyin for review / word detail. Lesson word cards always pass true (contract).
   * When false, the word's pinyin and the example sentence's pinyin are both hidden, and the one
   * "Show pinyin" control under the cells reveals both.
   */
  showPinyin?: boolean;
  audioStatus: AudioStatus;
  onPlayAudio: () => void;
  /** Example sentence audio; the example's play button appears only when this is given. */
  exampleAudioStatus?: AudioStatus;
  onPlayExample?: () => void;
  /** One per unique character, in order. Section absent when empty. */
  characterLinks?: readonly CharacterLinkInfo[];
  /** Optional lesson note (authored), already in the UI language. */
  note?: ReactNode;
  /** Stroke data by character when already loaded (dev gallery, tests); otherwise fetched. */
  strokes?: Readonly<Record<string, StrokeData | null>>;
  /** Stroke file URL per character (null = none). Default /hanzi/<char>.json. */
  strokeSrc?: (char: string) => string | null | undefined;
  /** Card element: article (default) or div. */
  as?: 'article' | 'div';
}

export function WordCard({
  word,
  glossLanguages,
  showPinyin = true,
  audioStatus,
  onPlayAudio,
  exampleAudioStatus,
  onPlayExample,
  characterLinks,
  note,
  strokes,
  strokeSrc,
  as = 'article',
}: WordCardProps) {
  const example = word.examples?.[0];
  // Revealing is per word: a different word starts hidden again.
  const [revealedFor, setRevealedFor] = useState<string | null>(null);
  const pinyinHidden = !showPinyin && revealedFor !== word.hanzi;
  return (
    <Card as={as} className={styles.card}>
      <WordCells
        key={word.hanzi}
        hanzi={word.hanzi}
        syllables={word.syllables}
        pinyinText={word.pinyin}
        pinyin={showPinyin ? 'show' : 'hide'}
        onRevealPinyin={() => setRevealedFor(word.hanzi)}
        strokes={strokes}
        strokeSrc={strokeSrc}
      />
      <div className={styles.audioRow}>
        <AudioButton status={audioStatus} onPlay={onPlayAudio} text={word.hanzi} />
      </div>
      <GlossBlock gloss={word.gloss} languages={glossLanguages} size="card" className={styles.gloss} />
      {example && (
        <>
          <Divider />
          <ExampleBlock
            example={example}
            target={word.hanzi}
            glossLanguages={glossLanguages}
            audioStatus={exampleAudioStatus}
            onPlay={onPlayExample}
            hidePinyin={pinyinHidden}
          />
        </>
      )}
      {characterLinks && characterLinks.length > 0 && (
        <>
          <Divider />
          <div className={styles.links}>
            {characterLinks.map((link) => (
              <CharacterLink key={link.char} {...link} />
            ))}
          </div>
        </>
      )}
      {note != null && <LessonNote>{note}</LessonNote>}
    </Card>
  );
}

export interface ExampleBlockProps {
  example: ExampleLike;
  /** The word to underline in the sentence. */
  target?: string;
  glossLanguages: readonly GlossLanguage[];
  /** Omit onPlay for no audio button. */
  audioStatus?: AudioStatus;
  onPlay?: () => void;
  /** Show the "Example" label (default true). */
  label?: boolean;
  /** `compact` = 18 px sentence, for the review reveal zone. */
  size?: 'normal' | 'compact';
  /** Leave out the pinyin line (pinyin hidden by the learner and not yet revealed). */
  hidePinyin?: boolean;
}

/** Example sentence: hanzi (target underlined), plain pinyin, translations, optional 44 px audio. */
export function ExampleBlock({
  example,
  target,
  glossLanguages,
  audioStatus = 'idle',
  onPlay,
  label = true,
  size = 'normal',
  hidePinyin = false,
}: ExampleBlockProps) {
  const { t } = useTranslation();
  const translations = {
    en: example.en != null ? { text: example.en, provenance: example.provenance } : null,
    vi: example.vi != null ? { text: example.vi, provenance: example.provenance } : null,
  };
  const shown = glossLanguages.filter((l) => translations[l] != null);
  const fallback = (['en', 'vi'] as const).filter((l) => translations[l] != null);
  return (
    <div className={styles.exampleWrap}>
      {label && <SectionLabel>{t('ui.word.example')}</SectionLabel>}
      <div className={styles.example}>
        <p className={cx(styles.zh, size === 'compact' && styles.zhCompact)} lang="zh-Hans">
          {underline(example.zh, target)}
        </p>
        {onPlay ? (
          <AudioButton status={audioStatus} onPlay={onPlay} size="sm" label={t('ui.audio.playExample')} testId="audio-play-example" />
        ) : (
          <span />
        )}
        {!hidePinyin && (
          <p className={styles.exPy}>
            <PinyinText text={example.pinyin} variant="sentence" />
          </p>
        )}
        {shown.length > 0 ? (
          <GlossBlock gloss={translations} languages={glossLanguages} size="example" className={styles.exGloss} />
        ) : fallback.length > 0 ? (
          // No translation in the learner's meaning language(s): show the one there is, tagged
          // with its language (never machine-translated here).
          <span className={cx(styles.exGloss, styles.exFallback)} data-testid="example-translation-fallback">
            <GlossBlock gloss={translations} languages={fallback} size="example" tags />
          </span>
        ) : null}
      </div>
    </div>
  );
}

function underline(sentence: string, target?: string): ReactNode {
  if (!target) return sentence;
  const idx = sentence.indexOf(target);
  if (idx < 0) return sentence;
  return (
    <>
      {sentence.slice(0, idx)}
      <u>{target}</u>
      {sentence.slice(idx + target.length)}
    </>
  );
}

/** "Watch and write 谢 · 12 strokes ›" row linking to /character/:char. */
export function CharacterLink({ char, strokeCount, to }: CharacterLinkInfo) {
  const { t } = useTranslation();
  const [before, after] = t('ui.word.watchAndWrite', { char: '\u0000' }).split('\u0000');
  return (
    <Link to={to} className={styles.charLink}>
      <TianzigeCell char={char} size="link" decorative />
      <span className={styles.charText}>
        <b>
          {before}
          <span lang="zh-Hans" className={styles.inlineHz}>
            {char}
          </span>
          {after}
        </b>
        <span className={styles.meta}>
          {strokeCount != null ? t('ui.word.strokes', { count: strokeCount }) : t('ui.word.noStrokeOrder')}
        </span>
      </span>
      <Icon name="chevron" className={styles.chev} />
    </Link>
  );
}

/** Authored lesson note: Charis on a 3 px grid-green rule. A string may hold several paragraphs. */
export function LessonNote({ children }: { children: ReactNode }) {
  return (
    <div className={styles.note}>
      <Paragraphs>{children}</Paragraphs>
    </div>
  );
}
