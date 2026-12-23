import { describe, expect, it } from 'vitest';
import {
  confusableWords,
  displayedMeaning,
  homophoneGroups,
  homophonesOf,
  meaningCollisions,
  pronunciationKey,
  senseKey,
  senseKeys,
  shareSense,
} from '@/core/ambiguity';
import type { WordLike } from '@/core/types';
import { getWords } from '@/content';
import { wordById, words } from './fixtures';

/** A fixture word with chosen glosses (meaning-collision cases). */
function glossed(id: string, en: string[], vi: string[], pinyin = 'x'): WordLike {
  return {
    id,
    hanzi: id,
    pinyin,
    pinyinNumeric: 'x1',
    pinyinPlain: 'x',
    gloss: { en: { text: en, provenance: 'source' }, vi: { text: vi, provenance: 'mt' } },
    chars: [id],
    audio: null,
    syllableAudio: [],
    lessonId: 'l1',
  };
}

describe('homophones (listening cards)', () => {
  it('the pronunciation key keeps tones and drops spacing and case', () => {
    expect(pronunciationKey('Tā')).toBe('tā');
    expect(pronunciationKey('bú kèqi')).toBe(pronunciationKey('búkèqi'));
    expect(pronunciationKey('nǚ’ér')).toBe('nǚér');
    expect(pronunciationKey('ma')).not.toBe(pronunciationKey('mā'));
  });

  it('他 and 她 share a sound; other fixture words do not', () => {
    expect(homophonesOf(wordById('w-他'), words).map((w) => w.id)).toEqual(['w-她']);
    expect(homophonesOf(wordById('w-她'), words).map((w) => w.id)).toEqual(['w-他']);
    expect(homophonesOf(wordById('w-你'), words)).toEqual([]);
    expect([...homophoneGroups(words).values()].map((g) => g.map((w) => w.hanzi))).toEqual([['他', '她']]);
  });

  it('same syllable with a different tone is not a homophone (tones tell them apart)', () => {
    const ma1 = { ...wordById('w-吗'), id: 'w-妈', hanzi: '妈', pinyin: 'mā' };
    expect(homophonesOf(wordById('w-吗'), [...words, ma1])).toEqual([]);
  });

  it('computed from the course content: exactly 他/她 (tā) and 坐/做 (zuò)', () => {
    const groups = [...homophoneGroups(getWords()).values()].map((g) => g.map((w) => w.hanzi).sort().join('/'));
    expect(groups.sort()).toEqual(['他/她', '做/坐']);
  });
});

describe('meaning collisions (characters-recall cards)', () => {
  const ni = glossed('你', ['you'], ['bạn']);
  const pengyou = glossed('朋友', ['friend'], ['bạn']);
  const nian = glossed('年', ['year'], ['năm']);
  const wu = glossed('五', ['five'], ['năm; 5']);
  const pool = [ni, pengyou, nian, wu];

  it('the displayed prompt depends on the gloss languages shown', () => {
    expect(displayedMeaning(ni, ['vi'])).toBe('vi:bạn');
    expect(displayedMeaning(ni, ['en', 'vi'])).toBe('en:you\nvi:bạn');
    expect(displayedMeaning(ni, ['vi', 'en'])).toBe(displayedMeaning(ni, ['en', 'vi']));
  });

  it('identical Vietnamese-only prompts collide; with English shown too they do not', () => {
    expect(meaningCollisions(ni, pool, ['vi']).map((w) => w.id)).toEqual(['朋友']);
    expect(meaningCollisions(pengyou, pool, ['vi']).map((w) => w.id)).toEqual(['你']);
    expect(meaningCollisions(ni, pool, ['en', 'vi'])).toEqual([]);
    expect(meaningCollisions(ni, pool, ['en'])).toEqual([]);
  });

  it('a prompt contained in another word\'s senses collides too (năm ⊂ năm; 5), but not the reverse', () => {
    expect(meaningCollisions(nian, pool, ['vi']).map((w) => w.id)).toEqual(['五']);
    expect(meaningCollisions(wu, pool, ['vi'])).toEqual([]);
    // With English shown as well, "year" is not a sense of 五: the prompt is unique.
    expect(meaningCollisions(nian, pool, ['en', 'vi'])).toEqual([]);
  });

  // The shapes QA found (M-7): 喜欢 "to like; to be fond of" inside 爱 "to love; to be fond of;
  // to like"; 年 "year" inside 岁 "years of age; year".
  const ai = glossed('爱', ['to love', 'to be fond of', 'to like'], ['yêu', 'thích'], 'ài');
  const xihuan = glossed('喜欢', ['to like', 'to be fond of'], ['thích'], 'xǐhuan');
  const nian2 = glossed('年', ['year'], ['năm (thời gian)'], 'nián');
  const sui = glossed('岁', ['years of age', 'year'], ['tuổi'], 'suì');
  const shapes = [ai, xihuan, nian2, sui];

  it('subset prompts: 喜欢 is covered by 爱 in every gloss mode; 年 by 岁 in English only', () => {
    expect(meaningCollisions(xihuan, shapes, ['en']).map((w) => w.id)).toEqual(['爱']);
    expect(meaningCollisions(xihuan, shapes, ['vi']).map((w) => w.id)).toEqual(['爱']);
    expect(meaningCollisions(xihuan, shapes, ['en', 'vi']).map((w) => w.id)).toEqual(['爱']);
    expect(meaningCollisions(ai, shapes, ['en', 'vi'])).toEqual([]); // "to love" is 爱's alone
    expect(meaningCollisions(nian2, shapes, ['en']).map((w) => w.id)).toEqual(['岁']);
    expect(meaningCollisions(nian2, shapes, ['vi'])).toEqual([]);
    expect(meaningCollisions(nian2, shapes, ['en', 'vi'])).toEqual([]);
    expect(meaningCollisions(sui, shapes, ['en'])).toEqual([]);
  });

  it('senses are compared item by item: "a; b" in one item counts as two, "to " and end punctuation are ignored', () => {
    expect([...senseKeys(wu, 'vi')]).toEqual(['năm', '5']);
    expect(senseKey('To like', 'en')).toBe('like');
    expect(senseKey('thế nào?', 'vi')).toBe('thế nào');
    expect(senseKey('to', 'vi')).toBe('to'); // only English drops the infinitive marker
    expect(shareSense(ai, xihuan, 'en')).toBe(true);
    expect(shareSense(nian2, sui, 'vi')).toBe(false);
  });

  it('quiz confusability: any shared sense in either language, or the same sound, in every gloss mode', () => {
    expect(confusableWords(ai, xihuan)).toBe(true);
    expect(confusableWords(nian2, sui)).toBe(true); // English "year", even for a Vietnamese-only learner
    expect(confusableWords(ni, pengyou)).toBe(true); // Vietnamese "bạn", even for an English-only learner
    expect(confusableWords(wordById('w-他'), wordById('w-她'))).toBe(true); // tā
    expect(confusableWords(ai, nian2)).toBe(false);
    expect(confusableWords(ni, ni)).toBe(true);
    // A pair the content declares confusable.
    expect(confusableWords(ai, nian2, new Set(['年|爱']))).toBe(true);
  });

  it('comparison ignores case, spacing and Unicode form', () => {
    const a = glossed('a', ['Can'], ['có  thể']);
    const b = glossed('b', ['can'], ['có thể'.normalize('NFD')]);
    expect(meaningCollisions(a, [a, b], ['en']).map((w) => w.id)).toEqual(['b']);
    expect(meaningCollisions(a, [a, b], ['vi']).map((w) => w.id)).toEqual(['b']);
    expect(meaningCollisions(a, [a, b], [])).toEqual([]);
  });

  it('the course content has no prompt covered by another word in any gloss mode (content build check)', () => {
    const all = getWords();
    for (const mode of [['en'], ['vi'], ['en', 'vi']] as const) {
      const colliding = all.filter((w) => meaningCollisions(w, all, mode).length > 0).map((w) => w.hanzi);
      expect(colliding, mode.join('+')).toEqual([]);
    }
  });
});
