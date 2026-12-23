// One new word (design.md §5 "Word card", §6 Lesson flow step 2). Pinyin is always shown here —
// a word is never introduced without it, whatever the hide-pinyin setting says. The word's
// audio plays once when the card appears, if the learner has already interacted with the page
// (browsers block sound before that; they can always tap the button).

import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { to } from '@/app/paths';
import { useAudio } from '@/audio';
import { getCharacter, type Lesson, type Word } from '@/content';
import { useSettings } from '@/db/hooks';
import { Button, FooterRow, SessionFrame, StepProgress, WordCard, type CharacterLinkInfo } from '@/ui';
import { useLessonTitle } from './labels';
import styles from './Lesson.module.css';

export function hasUserActivation(): boolean {
  const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return activation ? activation.hasBeenActive : true;
}

export function wordAudioSource(word: Word) {
  return { kind: 'word' as const, hanzi: word.hanzi, audio: word.audio, syllableAudio: word.syllableAudio };
}

function characterLinks(word: Word): CharacterLinkInfo[] {
  return [...new Set(word.chars)].map((char) => {
    const c = getCharacter(char);
    return { char, strokeCount: c?.strokeData ? c.strokeCount : null, to: to.character(char) };
  });
}

const strokeSrc = (char: string) => getCharacter(char)?.strokeData ?? null;

interface WordStepProps {
  lesson: Lesson;
  words: readonly Word[];
  index: number;
  onExit: () => void;
  onBack: () => void;
  onNext: () => void;
}

export function WordStep({ lesson, words, index, onExit, onBack, onNext }: WordStepProps) {
  const { t } = useTranslation('lesson');
  const title = useLessonTitle();
  const settings = useSettings();
  const word = words[index]!;
  const example = word.examples[0];
  const audio = useAudio(wordAudioSource(word));
  const exampleAudio = useAudio(example ? { kind: 'sentence', text: example.zh } : null);
  const last = index === words.length - 1;
  const play = audio.play;

  useEffect(() => {
    if (hasUserActivation()) play();
  }, [word.id]); // once per card: `play` changes identity with the audio-speed setting

  return (
    <SessionFrame
      onExit={onExit}
      exitLabel={t('exit')}
      progress={<StepProgress total={words.length} current={index + 1} label={t('wordOf', { n: index + 1, total: words.length })} />}
      footer={
        <FooterRow>
          <Button variant="secondary" icon="back" aria-label={t('previous')} onClick={onBack} />
          <Button variant="primary" onClick={onNext} data-testid="lesson-next">
            {last ? t('startQuiz') : t('nextWord')}
          </Button>
        </FooterRow>
      }
    >
      <h1 className={styles.srOnly}>{title(lesson)}</h1>
      <WordCard
        key={word.id}
        word={word}
        glossLanguages={settings.glossLanguages}
        showPinyin
        audioStatus={audio.status}
        onPlayAudio={audio.play}
        exampleAudioStatus={exampleAudio.status}
        onPlayExample={example ? exampleAudio.play : undefined}
        characterLinks={characterLinks(word)}
        strokeSrc={strokeSrc}
      />
    </SessionFrame>
  );
}
