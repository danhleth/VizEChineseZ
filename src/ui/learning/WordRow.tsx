// Word list row (design.md §5 "List row", §6 /words): hanzi (30 px) | tone-coloured pinyin (16)
// above the gloss lines (Charis 16; en and vi on separate lines when both show) | status square
// (or a chevron in navigation lists). data-testid="words-row".

import { ListRow } from '../components/ListRow';
import { StatusSquare } from '../components/StatusSquare';
import type { GlossLanguage, WordLike, WordStatus } from '../types';
import { GlossBlock } from './GlossBlock';
import { Hanzi } from './Hanzi';
import { PinyinText } from './PinyinText';
import styles from './WordRow.module.css';

export interface WordRowProps {
  word: Pick<WordLike, 'hanzi' | 'pinyin' | 'syllables' | 'gloss'>;
  glossLanguages: readonly GlossLanguage[];
  /** Router path to the word detail. */
  to: string;
  /** Status square; omit and set `chevron` for navigation lists (Character "Words with 谢"). */
  status?: WordStatus;
  chevron?: boolean;
  /** Settings.showPinyin. When false the pinyin line is omitted (a row is a link, so it cannot hold a
   *  reveal button); the word detail it opens offers "Show pinyin". */
  showPinyin?: boolean;
  /** Search query to highlight in the glosses. */
  highlight?: string;
  /** Default "words-row". */
  testId?: string;
}

export function WordRow({ word, glossLanguages, to, status, chevron = false, showPinyin = true, highlight, testId = 'words-row' }: WordRowProps) {
  return (
    <ListRow
      to={to}
      leading={
        <Hanzi size="row" className={styles.hz}>
          {word.hanzi}
        </Hanzi>
      }
      trailing={status ? <StatusSquare status={status} /> : undefined}
      chevron={chevron}
      data-testid={testId}
    >
      {showPinyin && <PinyinText syllables={word.syllables} text={word.pinyin} size="md" />}
      <GlossBlock gloss={word.gloss} languages={glossLanguages} size="row" tags={false} highlight={highlight} inInteractive />
    </ListRow>
  );
}
