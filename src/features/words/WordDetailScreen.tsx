// Word detail (route /words/:wordId, US4; design.md §6 "/words/:wordId").
//
// The same word card as in a lesson (cells, pinyin, audio, meanings, example with sentence
// audio, character links), honouring the pinyin setting with a "Show pinyin" reveal. Then:
// - a learned word: its review status per direction, in the words a learner uses in reviews
//   ("Recall the meaning: next review Thursday 24 December"), and the lesson that taught it;
// - a word not started: where it is taught, with a way straight there.
// Unknown ids render the not-found state.

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { NotFoundScreen } from '@/app/NotFoundScreen';
import { to } from '@/app/paths';
import { useAudio } from '@/audio';
import { getCharacter, getLesson, getWord, type Word } from '@/content';
import { CardState, type Direction } from '@/core/types';
import type { DirectionStatus } from '@/db';
import { useSettings, useWordStatus } from '@/db/hooks';
import { lessonNumber, useLessonTitle } from '@/features/lesson/labels';
import { wordAudioSource } from '@/features/lesson/WordStep';
import { useContentLanguage, useFormatWhen } from '@/features/today/format';
import { dayDiff, toDayKey } from '@/core/day';
import { getServiceContext } from '@/db';
import { Badge, ButtonLink, Icon, ListRow, Page, RowList, StatusSquare, WordCard, type BadgeTone, type CharacterLinkInfo, type IconName } from '@/ui';
import { listSearch, uiStatus } from './course';
import styles from './Words.module.css';

export function WordDetailScreen() {
  const { wordId } = useParams();
  const word = wordId ? getWord(wordId) : undefined;
  if (!word) return <NotFoundScreen />;
  return <WordDetail key={word.id} word={word} />;
}

function characterLinks(word: Word): CharacterLinkInfo[] {
  return [...new Set(word.chars)].map((char) => {
    const c = getCharacter(char);
    return { char, strokeCount: c?.strokeData ? c.strokeCount : null, to: to.character(char) };
  });
}

const strokeSrc = (char: string) => getCharacter(char)?.strokeData ?? null;

function WordDetail({ word }: { word: Word }) {
  const { t } = useTranslation('words');
  const settings = useSettings();
  const detail = useWordStatus(word.id);
  const example = word.examples[0];
  const audio = useAudio(wordAudioSource(word));
  const exampleAudio = useAudio(example ? { kind: 'sentence', text: example.zh } : null);

  useEffect(() => {
    document.title = `${word.hanzi} · ${t('title')} · EChineseZ`;
  }, [word.hanzi, t]);

  return (
    <Page width="narrow">
      <Link to={`${to.words()}${listSearch()}`} className={styles.back}>
        <Icon name="back" size="sm" />
        {t('detail.back')}
      </Link>
      <h1 className={styles.srOnly} lang="zh-Hans">
        {word.hanzi}
      </h1>
      <WordCard
        word={word}
        glossLanguages={settings.glossLanguages}
        showPinyin={settings.showPinyin}
        audioStatus={audio.status}
        onPlayAudio={audio.play}
        exampleAudioStatus={exampleAudio.status}
        onPlayExample={example ? exampleAudio.play : undefined}
        characterLinks={characterLinks(word)}
        strokeSrc={strokeSrc}
      />
      {detail && (detail.learned ? <ReviewStatus word={word} directions={detail.directions} known={detail.status === 'well-known'} /> : <NotLearned word={word} />)}
    </Page>
  );
}

const directionKey = {
  recognition: 'ui.review.directionRecognition',
  listening: 'ui.review.directionListening',
  production: 'ui.review.directionProduction',
} as const;

const directionIcon: Record<Direction, IconName> = { recognition: 'eye', listening: 'ear', production: 'pen' };

function ReviewStatus({ word, directions, known }: { word: Word; directions: readonly DirectionStatus[]; known: boolean }) {
  const { t } = useTranslation('words');
  const { t: tc } = useTranslation();
  const when = useFormatDue();
  const title = useLessonTitle();
  const lesson = getLesson(word.lessonId);

  const state = (d: DirectionStatus, previous: string): { tone: BadgeTone | null; text: string } => {
    const card = d.card;
    if (!card) return { tone: null, text: t('detail.locked', { previous }) };
    const short = card.state === CardState.Learning || card.state === CardState.Relearning;
    if (card.isDue) return { tone: 'due', text: short ? t('detail.dueNow') : t('detail.dueToday') };
    if (card.state === CardState.New) return { tone: 'new', text: t('detail.first', { when: when(card.due, false) }) };
    return { tone: card.wellKnown ? 'known' : 'learning', text: t('detail.next', { when: when(card.due, short) }) };
  };

  return (
    <section aria-labelledby="word-review-status" className={styles.section}>
      <h2 id="word-review-status" className={styles.sectionTitle}>
        {t('detail.reviewTitle')}
      </h2>
      <p className={styles.statusLine}>
        <StatusSquare status={uiStatus(known ? 'well-known' : 'learning')} decorative />
        {known ? t('detail.status.wellKnown') : t('detail.status.learning')}
      </p>
      <ul className={styles.directions}>
        {directions.map((d, i) => {
          const previous = i > 0 ? tc(directionKey[directions[i - 1]!.direction]) : '';
          const s = state(d, previous);
          return (
            <li key={d.direction}>
              <span className={styles.direction}>
                <Icon name={directionIcon[d.direction]} size="sm" />
                {tc(directionKey[d.direction])}
              </span>
              {s.tone ? <Badge tone={s.tone}>{s.text}</Badge> : <span className={styles.locked}>{s.text}</span>}
            </li>
          );
        })}
      </ul>
      {lesson && (
        <RowList>
          <ListRow to={to.lesson(lesson.id)} chevron aria-label={t('detail.taughtIn', { lesson: title(lesson) })}>
            <span>{t('detail.taughtIn', { lesson: title(lesson) })}</span>
          </ListRow>
        </RowList>
      )}
    </section>
  );
}

/**
 * When a card is next due. Learning steps are due at an exact time ("today, 14:05"); new and
 * review cards are due for a whole local day, so only the day is given ("tomorrow",
 * "Sun 3 Jan" / "CN, 3 thg 1").
 */
function useFormatDue(): (at: number, exact: boolean) => string {
  const { t } = useTranslation('words');
  const exactWhen = useFormatWhen();
  const lang = useContentLanguage();
  return (at, exact) => {
    if (exact) return exactWhen(at);
    const { clock } = getServiceContext();
    const tz = clock.timeZone();
    const days = dayDiff(toDayKey(clock.now(), tz), toDayKey(at, tz));
    if (days <= 0) return t('detail.today');
    if (days === 1) return t('detail.tomorrow');
    const locale = lang === 'vi' ? 'vi-VN' : 'en-GB';
    return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz }).format(at);
  };
}

function NotLearned({ word }: { word: Word }) {
  const { t } = useTranslation('words');
  const lesson = getLesson(word.lessonId);
  const n = lesson ? lessonNumber(lesson.id) : null;
  if (!lesson || n == null) return null;
  const name = t('detail.lessonN', { n });
  return (
    <section className={styles.section} aria-label={t('detail.notLearned', { lesson: name })}>
      <div className={styles.nudge}>
        <p className={styles.nudgeText}>
          <StatusSquare status="not-started" decorative />
          {t('detail.notLearned', { lesson: name })}
        </p>
        <ButtonLink to={to.lesson(lesson.id)} variant="secondary">
          {t('detail.openLesson', { lesson: name })}
        </ButtonLink>
      </div>
    </section>
  );
}
