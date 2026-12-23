import { describe, expect, it } from 'vitest';
import {
  answerQuestion,
  createQuiz,
  currentQuestion,
  isQuizFinished,
  quizScore,
  skipQuestion,
  neutralToneVariants,
  sandhiAvoid,
  toneVariants,
  type QuizQuestion,
  type QuizState,
} from '@/core/quiz';
import { createRng } from '@/core/random';
import { sameSound, shareSense } from '@/core/ambiguity';
import { getLessons, getWords } from '@/content';
import { lessons, wordById, words } from './fixtures';

const lessonWords = (id: string) => (lessons.find((l) => l.id === id)?.wordIds ?? []).map(wordById);
const l1 = lessonWords('l1');
const l2 = lessonWords('l2');

function wrongKey(q: QuizQuestion): string {
  return (q.options.find((o) => o.key !== q.answerKey) ?? q.options[0])?.key ?? '';
}

/** Answer every question correctly; returns the number of questions asked. */
function runCorrect(state: QuizState, lesson = l1, seed = 1): { asked: number; state: QuizState } {
  const rng = createRng(seed);
  let asked = 0;
  while (!isQuizFinished(state)) {
    const q = currentQuestion(state) as QuizQuestion;
    state = answerQuestion(state, q.answerKey, { lessonWords: lesson, pool: words, rng }).state;
    asked++;
  }
  return { asked, state };
}

describe('tone variants', () => {
  it('changes only tone marks, preserving spacing and neutral syllables', () => {
    expect(toneVariants('hǎo').sort()).toEqual(['hào', 'háo', 'hāo'].sort());
    const v = toneVariants('bú kèqi');
    expect(v).toHaveLength(15);
    for (const x of v) {
      expect(x).toMatch(/^b[ūúǔù] k[ēéěè]qi$/);
      expect(x).not.toBe('bú kèqi');
    }
    expect(toneVariants('nǚ’ér').every((x) => /^n[ǖǘǚǜ]’[ēéěè]r$/.test(x))).toBe(true);
    expect(toneVariants('ma')).toEqual([]);
  });
});

describe('distractor rules', () => {
  const pinyinQuestions = (target: string, pool = words, seeds = 40) => {
    const out: QuizQuestion[] = [];
    for (let seed = 1; seed <= seeds; seed++) {
      const st = createQuiz([wordById(target)], pool, createRng(seed), { questionsPerWord: 4 });
      out.push(...st.queue.filter((q) => q.type === 'pinyin'));
    }
    return out;
  };

  it('a neutral-tone particle is asked against its own toned spellings (吗: ma vs mā má mǎ mà)', () => {
    expect(neutralToneVariants('ma')).toEqual(['mā', 'má', 'mǎ', 'mà']);
    expect(neutralToneVariants('ne')).toEqual(['nē', 'né', 'ně', 'nè']);
    expect(neutralToneVariants('le')).toEqual(['lē', 'lé', 'lě', 'lè']);
    expect(neutralToneVariants('mā')).toEqual([]);
    expect(neutralToneVariants('xie xie')).toEqual([]);
    for (const q of pinyinQuestions('w-吗')) {
      expect(q.answerKey).toBe('p:ma');
      expect(q.options.map((o) => o.pinyin).sort()).toEqual(expect.arrayContaining(['ma']));
      for (const o of q.options) expect(['ma', 'mā', 'má', 'mǎ', 'mà']).toContain(o.pinyin);
    }
  });

  it('never offers the citation tone of a sandhi syllable as a wrong option (不客气 bú kèqi, never bù kèqi)', () => {
    expect(sandhiAvoid({ pinyinNumeric: 'bu2 ke4 qi5', chars: ['不', '客', '气'] })).toEqual([3, null]);
    expect(sandhiAvoid({ pinyinNumeric: 'dui4 bu5 qi3', chars: ['对', '不', '起'] })).toEqual([null, null]);
    expect(sandhiAvoid({ pinyinNumeric: 'bu4', chars: ['不'] })).toEqual([null]);
    expect(sandhiAvoid({ pinyinNumeric: 'yi2 ding4', chars: ['一', '定'] })).toEqual([0, null]);
    expect(toneVariants('bú kèqi', [3, null]).some((v) => v.startsWith('bù'))).toBe(false);
    const qs = pinyinQuestions('w-不客气');
    expect(qs.length).toBeGreaterThan(0);
    for (const q of qs) expect(q.options.map((o) => o.pinyin)).not.toContain('bù kèqi');
  });

  it('no question offers two words that share any sense, in any question type (你/朋友 "bạn")', () => {
    const pengyou = { ...wordById('w-你'), id: 'w-朋友', hanzi: '朋友', pinyin: 'péngyou', pinyinNumeric: 'peng2 you5', chars: ['朋', '友'], gloss: { en: { text: ['friend'], provenance: 'source' }, vi: { text: ['bạn bè', 'bạn'], provenance: 'mt' } } };
    const pool = [...words, pengyou];
    for (let seed = 1; seed <= 60; seed++) {
      const st = createQuiz([wordById('w-你')], pool, createRng(seed), { questionsPerWord: 4 });
      for (const q of st.queue) expect(q.options.map((o) => o.wordId)).not.toContain('w-朋友');
    }
  });

  it('爱 and 喜欢 (shared "to like" / "thích") are never options of the same question, in any lesson position', () => {
    const base = wordById('w-你');
    const make = (id: string, hanzi: string, pinyin: string, en: string[], vi: string[]) => ({
      ...base, id, hanzi, pinyin, pinyinNumeric: `${pinyin}1`, chars: [...hanzi], gloss: { en: { text: en, provenance: 'source' as const }, vi: { text: vi, provenance: 'mt' as const } },
    });
    const ai = make('w-爱', '爱', 'ài', ['to love', 'to be fond of', 'to like'], ['yêu', 'thích']);
    const xihuan = make('w-喜欢', '喜欢', 'xǐhuan', ['to like', 'to be fond of'], ['thích']);
    const pool = [...words, ai, xihuan];
    for (let seed = 1; seed <= 100; seed++) {
      let st = createQuiz([ai, xihuan, ...l1], pool, createRng(seed), { questionsPerWord: 4 });
      const rng = createRng(seed + 1000);
      while (!isQuizFinished(st)) {
        const q = currentQuestion(st) as QuizQuestion;
        const ids = q.options.map((o) => o.wordId);
        expect(ids.includes('w-爱') && ids.includes('w-喜欢'), `seed ${seed} ${q.type}`).toBe(false);
        // Miss every first attempt, so re-asks (new options) are checked too.
        st = answerQuestion(st, q.retry ? q.answerKey : wrongKey(q), { lessonWords: [ai, xihuan, ...l1], pool, rng, options: { questionsPerWord: 4 } }).state;
      }
    }
  });
});

describe('course content: every lesson quiz across many seeds', () => {
  const all = getWords();
  const hsk = getLessons().filter((l) => l.stage === 'hsk1');

  it('no question holds two options that share a sense (either language) or a sound, re-asks included', () => {
    let questions = 0;
    for (const lesson of hsk) {
      const lw = lesson.wordIds.map((id) => all.find((w) => w.id === id)!);
      for (let seed = 1; seed <= 40; seed++) {
        let st = createQuiz(lw, all, createRng(seed));
        const rng = createRng(seed * 31);
        let n = 0;
        while (!isQuizFinished(st)) {
          const q = currentQuestion(st) as QuizQuestion;
          questions++;
          const opts = q.options.flatMap((o) => (o.wordId ? [all.find((w) => w.id === o.wordId)!] : []));
          for (let i = 0; i < opts.length; i++) {
            for (let j = i + 1; j < opts.length; j++) {
              const a = opts[i]!, b = opts[j]!;
              const why = `${lesson.id} seed ${seed} ${q.type}: ${a.hanzi} / ${b.hanzi}`;
              expect(shareSense(a, b, 'en'), why).toBe(false);
              expect(shareSense(a, b, 'vi'), why).toBe(false);
              expect(sameSound(a, b), why).toBe(false);
            }
          }
          // Miss every third question once, so re-asks are generated and checked.
          const miss = !q.retry && n++ % 3 === 0;
          st = answerQuestion(st, miss ? wrongKey(q) : q.answerKey, { lessonWords: lw, pool: all, rng }).state;
        }
      }
    }
    expect(questions).toBeGreaterThan(hsk.length * 40 * 10);
  });
});

describe('quiz generation', () => {
  it('is deterministic for a seed', () => {
    expect(createQuiz(l1, words, createRng(42))).toEqual(createQuiz(l1, words, createRng(42)));
    expect(createQuiz(l1, words, createRng(42))).not.toEqual(createQuiz(l1, words, createRng(43)));
  });

  it('mixes all four question types, two per word, with no word twice in a row', () => {
    const quiz = createQuiz(l1, words, createRng(7));
    expect(quiz.queue).toHaveLength(10);
    expect(new Set(quiz.queue.map((q) => q.type))).toEqual(new Set(['meaning', 'listening', 'pinyin', 'character']));
    for (const w of l1) expect(quiz.queue.filter((q) => q.wordId === w.id)).toHaveLength(2);
    for (let i = 1; i < quiz.queue.length; i++) expect(quiz.queue[i]?.wordId).not.toBe(quiz.queue[i - 1]?.wordId);
    expect(new Set(quiz.queue.map((q) => q.id)).size).toBe(quiz.queue.length);
  });

  it('every question has 4 distinct options including the answer exactly once', () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (const q of createQuiz(l2, words, createRng(seed)).queue) {
        expect(q.options).toHaveLength(4);
        expect(new Set(q.options.map((o) => o.key)).size).toBe(4);
        expect(q.options.filter((o) => o.key === q.answerKey)).toHaveLength(1);
      }
    }
  });

  it('distractors are fair: no homophones in listening, no same meaning in meaning/character', () => {
    for (let seed = 1; seed <= 50; seed++) {
      for (const q of createQuiz(l2, words, createRng(seed)).queue) {
        const target = wordById(q.wordId);
        if (q.type === 'pinyin') continue;
        for (const o of q.options) {
          if (o.key === q.answerKey) continue;
          const other = wordById(o.wordId as string);
          if (q.type === 'listening') expect(other.pinyin).not.toBe(target.pinyin); // 他 never against 她
          else expect(other.gloss.en.text[0]).not.toBe(target.gloss.en.text[0]);
        }
      }
    }
  });

  it('pinyin questions offer tone variants of the answer; neutral-tone words fall back to other pinyin', () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (const q of createQuiz(l2, words, createRng(seed), { questionsPerWord: 4 }).queue) {
        if (q.type !== 'pinyin') continue;
        expect(q.options.every((o) => o.wordId === null && typeof o.pinyin === 'string')).toBe(true);
        const answer = wordById(q.wordId).pinyin;
        if (q.wordId === 'w-我') {
          for (const o of q.options) expect(o.pinyin).toMatch(/^w[ōóǒò]$/);
        }
        if (q.wordId === 'w-吗') {
          expect(q.options.map((o) => o.pinyin)).toContain(answer);
          expect(q.options.filter((o) => o.pinyin === 'ma')).toHaveLength(1);
        }
      }
    }
  });

  it('works with a tiny course (fewer options rather than duplicates)', () => {
    const two = [wordById('w-爱'), wordById('w-茶')];
    for (const q of createQuiz(two, two, createRng(3)).queue) {
      if (q.type === 'pinyin') continue;
      expect(q.options).toHaveLength(2);
    }
  });
});

describe('answering', () => {
  it('all correct: finishes after one pass with a full score', () => {
    const { asked, state } = runCorrect(createQuiz(l1, words, createRng(5)));
    expect(asked).toBe(10);
    expect(quizScore(state)).toEqual({ correct: 10, total: 10 });
  });

  it('a missed item is re-asked (new options order) before the quiz can finish', () => {
    const rng = createRng(9);
    let state = createQuiz(l1, words, rng);
    const first = currentQuestion(state) as QuizQuestion;
    const r = answerQuestion(state, wrongKey(first), { lessonWords: l1, pool: words, rng });
    expect(r.correct).toBe(false);
    expect(r.answerKey).toBe(first.answerKey);
    state = r.state;
    expect(state.queue).toHaveLength(10); // 9 left + the re-ask
    const reask = state.queue[2] as QuizQuestion; // two other questions come first
    expect(reask.retry).toBe(true);
    expect(reask.wordId).toBe(first.wordId);
    expect(reask.type).toBe(first.type);
    expect(reask.id).not.toBe(first.id);
    const { asked, state: end } = runCorrect(state);
    expect(asked).toBe(10);
    expect(quizScore(end)).toEqual({ correct: 9, total: 10 });
    expect(end.missed).toEqual([`${first.wordId}|${first.type}`]);
  });

  it('keeps re-asking until right; repeated misses never count as first-try correct', () => {
    const rng = createRng(11);
    let state = createQuiz(l1, words, rng);
    const target = currentQuestion(state) as QuizQuestion;
    for (let i = 0; i < 3; i++) {
      // Answer every question about the target item wrongly, the rest correctly.
      while (true) {
        const q = currentQuestion(state) as QuizQuestion;
        const isTarget = q.wordId === target.wordId && q.type === target.type;
        state = answerQuestion(state, isTarget ? wrongKey(q) : q.answerKey, { lessonWords: l1, pool: words, rng }).state;
        if (isTarget) break;
      }
    }
    expect(isQuizFinished(state)).toBe(false);
    const { state: end } = runCorrect(state);
    expect(quizScore(end)).toEqual({ correct: 9, total: 10 });
  });

  it('skipping (audio unavailable) removes the item without penalty', () => {
    const state = createQuiz(l1, words, createRng(13));
    const skipped = skipQuestion(state);
    expect(skipped.queue).toHaveLength(9);
    const { state: end } = runCorrect(skipped);
    expect(quizScore(end)).toEqual({ correct: 9, total: 9 });
  });

  it('throws only when answering a finished quiz', () => {
    const { state } = runCorrect(createQuiz(l1, words, createRng(2)));
    expect(() => answerQuestion(state, 'x', { lessonWords: l1, pool: words, rng: createRng(1) })).toThrow();
  });
});
