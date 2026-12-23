// End-of-lesson quiz (FR-009, FR-010).
//
// For a lesson's words, builds a mixed sequence of multiple-choice questions — meaning
// recognition, listening, pinyin/tone recall and character recognition — with plausible
// distractors, and re-asks every missed item (with reshuffled options) until it is answered
// correctly. Deterministic for a given seeded `Rng`.

import { randomInt, shuffle, type Rng } from './random';
import { confusableWords } from './ambiguity';
import type { WordLike } from './types';

/**
 * meaning:   show hanzi           → pick its meaning   (options are words; render their gloss)
 * listening: play the word's audio → pick the word     (options are words; render hanzi)
 * pinyin:    show hanzi           → pick its pinyin    (options are pinyin strings, tone variants)
 * character: show the meaning     → pick the hanzi     (options are words; render hanzi)
 */
export type QuestionType = 'meaning' | 'listening' | 'pinyin' | 'character';
export const questionTypes: readonly QuestionType[] = ['meaning', 'listening', 'pinyin', 'character'];

export interface QuizOption {
  /** Unique within the question; what `answerQuestion` receives. */
  readonly key: string;
  /** For word options: the word to render. Null for pinyin options. */
  readonly wordId: string | null;
  /** For pinyin options: the pinyin text to render. Null for word options. */
  readonly pinyin: string | null;
}

export interface QuizQuestion {
  /** Unique per asked instance (a re-ask gets a new id). */
  readonly id: string;
  readonly type: QuestionType;
  readonly wordId: string;
  readonly options: readonly QuizOption[];
  readonly answerKey: string;
  /** True when this is a re-ask of an item missed earlier. */
  readonly retry: boolean;
}

export interface QuizState {
  /** Upcoming questions; the first is the current one. */
  readonly queue: readonly QuizQuestion[];
  /** Distinct items (word × type) in the quiz, excluding skipped ones. */
  readonly totalItems: number;
  /** Items answered correctly at the first attempt. */
  readonly firstTryCorrect: number;
  /** Keys (`wordId|type`) of items missed at least once. */
  readonly missed: readonly string[];
  readonly answered: number;
  readonly nextSeq: number;
}

export interface QuizOptions {
  /** Question types per word (default 2), rotated so every type appears in the lesson. */
  readonly questionsPerWord?: number;
  /** Options per question including the answer (default 4). */
  readonly optionCount?: number;
  /** How many other questions come before a missed item returns (default 2). */
  readonly retryGap?: number;
}

export interface AnswerResult {
  readonly correct: boolean;
  readonly answerKey: string;
  readonly state: QuizState;
}

const itemKey = (q: { wordId: string; type: QuestionType }) => `${q.wordId}|${q.type}`;

// ── Pinyin tone variants ────────────────────────────────────────────────────────────────────

const toneRows: readonly (readonly string[])[] = [
  ['ā', 'á', 'ǎ', 'à', 'a'],
  ['ē', 'é', 'ě', 'è', 'e'],
  ['ī', 'í', 'ǐ', 'ì', 'i'],
  ['ō', 'ó', 'ǒ', 'ò', 'o'],
  ['ū', 'ú', 'ǔ', 'ù', 'u'],
  ['ǖ', 'ǘ', 'ǚ', 'ǜ', 'ü'],
];
const markedVowel = new Map<string, { row: number; tone: number }>();
toneRows.forEach((row, r) => row.slice(0, 4).forEach((ch, t) => markedVowel.set(ch, { row: r, tone: t })));

/**
 * Every pinyin string that differs from `pinyin` only in the tone of its marked syllables
 * (formatting and spacing preserved). Neutral-tone syllables are left alone.
 * `avoid[k]` (0-based tone index, 0 = first tone) drops every variant whose k-th marked
 * syllable carries that tone.
 */
export function toneVariants(pinyin: string, avoid: readonly (number | null)[] = []): string[] {
  const chars = [...pinyin.normalize('NFC')];
  const positions: { index: number; row: number; tone: number }[] = [];
  chars.forEach((ch, index) => {
    const m = markedVowel.get(ch);
    if (m) positions.push({ index, ...m });
  });
  if (positions.length === 0) return [];
  const results = new Set<string>();
  const total = 4 ** positions.length;
  combos: for (let combo = 0; combo < total && results.size < 64; combo++) {
    const out = [...chars];
    let rest = combo;
    for (const [k, p] of positions.entries()) {
      const tone = rest % 4;
      rest = Math.floor(rest / 4);
      if (avoid[k] === tone) continue combos;
      out[p.index] = toneRows[p.row]?.[tone] ?? out[p.index] ?? '';
    }
    const s = out.join('');
    if (s !== chars.join('')) results.add(s);
  }
  return [...results];
}

/**
 * Characters whose tone changes in context and is written as taught (不 bù → bú before a
 * fourth tone; 一 yī → yí / yì). Offering the citation tone as a "wrong" option would mark the
 * dictionary form wrong, so it is never a distractor.
 */
const CITATION_TONE: Readonly<Record<string, number>> = { 不: 4, 一: 1 };

/** For each marked syllable of `word`, the 0-based citation tone to avoid, or null. */
export function sandhiAvoid(word: Pick<WordLike, 'pinyinNumeric' | 'chars'>): (number | null)[] {
  const tones = word.pinyinNumeric.trim().split(/\s+/).map((s) => Number(s.slice(-1)));
  const avoid: (number | null)[] = [];
  tones.forEach((tone, i) => {
    if (!(tone >= 1 && tone <= 4)) return; // neutral: not a marked syllable
    const citation = CITATION_TONE[word.chars[i] ?? ''];
    avoid.push(citation !== undefined && citation !== tone ? citation - 1 : null);
  });
  return avoid;
}

/** The vowel that carries the tone mark in one syllable (a/e, the o of ou, else the last vowel). */
function toneVowelIndex(syllable: string): number {
  const s = syllable.toLowerCase();
  for (const v of ['a', 'e']) if (s.includes(v)) return s.indexOf(v);
  if (s.includes('ou')) return s.indexOf('o');
  for (let i = s.length - 1; i >= 0; i--) if ('iouü'.includes(s[i] ?? '')) return i;
  return -1;
}

/** A neutral-tone one-syllable word's toned spellings (ma → mā, má, mǎ, mà); empty otherwise. */
export function neutralToneVariants(pinyin: string): string[] {
  const chars = [...pinyin.normalize('NFC')];
  if (chars.some((ch) => markedVowel.has(ch)) || /[\s']/.test(pinyin)) return [];
  const at = toneVowelIndex(chars.join(''));
  const row = toneRows.findIndex((r) => r[4] === chars[at]?.toLowerCase());
  if (at < 0 || row < 0) return [];
  return [0, 1, 2, 3].map((tone) => chars.map((ch, i) => (i === at ? (toneRows[row]?.[tone] ?? ch) : ch)).join(''));
}

// ── Distractors ─────────────────────────────────────────────────────────────────────────────

/**
 * Would `candidate` be an unfair distractor for `target`? In every question type: the same
 * word, a shared sense in either gloss language (爱/喜欢 "to like"; 你/朋友 "bạn"), or the same
 * sound (他/她) — a learner could defend picking it (core/ambiguity.ts). Options are also kept
 * apart from each other by the same rule.
 */
const confusable = (target: WordLike, candidate: WordLike) => confusableWords(target, candidate);

function pickWordDistractors(
  target: WordLike,
  lessonWords: readonly WordLike[],
  pool: readonly WordLike[],
  count: number,
  rng: Rng,
): WordLike[] {
  const chosen: WordLike[] = [];
  const take = (candidates: readonly WordLike[]) => {
    for (const c of shuffle(candidates, rng)) {
      if (chosen.length >= count) return;
      if (confusable(target, c) || chosen.some((x) => x.id === c.id || confusable(x, c))) continue;
      chosen.push(c);
    }
  };
  // Same lesson first (same theme → plausible), then words with the same syllable count,
  // then anything in the course.
  take(lessonWords);
  const syllables = target.pinyinNumeric.trim().split(/\s+/).length;
  take(pool.filter((w) => w.pinyinNumeric.trim().split(/\s+/).length === syllables));
  take(pool);
  return chosen;
}

function pickPinyinDistractors(target: WordLike, pool: readonly WordLike[], count: number, rng: Rng): string[] {
  const own = target.pinyin.normalize('NFC');
  // Tone variants of the word itself, never the citation tone of a sandhi syllable (不客气 is
  // taught bú kèqi, so bù kèqi is not "wrong"); a neutral-tone particle gets its toned
  // spellings (ma → mā má mǎ mà) and the neutral form is the answer.
  const variants = toneVariants(own, sandhiAvoid(target));
  const chosen = shuffle(variants.length > 0 ? variants : neutralToneVariants(own), rng).slice(0, count);
  if (chosen.length < count) {
    // Still short: use other words' pinyin.
    for (const w of shuffle(pool, rng)) {
      if (chosen.length >= count) break;
      const p = w.pinyin.normalize('NFC');
      if (p !== own && !chosen.includes(p)) chosen.push(p);
    }
  }
  return chosen;
}

// ── Questions ───────────────────────────────────────────────────────────────────────────────

function buildQuestion(
  seq: number,
  type: QuestionType,
  target: WordLike,
  lessonWords: readonly WordLike[],
  pool: readonly WordLike[],
  optionCount: number,
  retry: boolean,
  rng: Rng,
): QuizQuestion {
  const id = `q${seq}`;
  if (type === 'pinyin') {
    const answer = target.pinyin.normalize('NFC');
    const options = shuffle([answer, ...pickPinyinDistractors(target, pool, optionCount - 1, rng)], rng).map(
      (p): QuizOption => ({ key: `p:${p}`, wordId: null, pinyin: p }),
    );
    return { id, type, wordId: target.id, options, answerKey: `p:${answer}`, retry };
  }
  const distractors = pickWordDistractors(target, lessonWords, pool, optionCount - 1, rng);
  const options = shuffle([target, ...distractors], rng).map(
    (w): QuizOption => ({ key: `w:${w.id}`, wordId: w.id, pinyin: null }),
  );
  return { id, type, wordId: target.id, options, answerKey: `w:${target.id}`, retry };
}

/** Reorder so the same word is not asked twice in a row where avoidable. */
function spreadWords(questions: QuizQuestion[]): QuizQuestion[] {
  const out = [...questions];
  for (let i = 1; i < out.length; i++) {
    if (out[i]?.wordId !== out[i - 1]?.wordId) continue;
    const j = out.findIndex((q, k) => k > i && q.wordId !== out[i - 1]?.wordId);
    if (j > i) {
      const tmp = out[i] as QuizQuestion;
      out[i] = out[j] as QuizQuestion;
      out[j] = tmp;
    }
  }
  return out;
}

/**
 * Create a quiz over `lessonWords`, drawing distractors from `pool` (the whole course).
 */
export function createQuiz(
  lessonWords: readonly WordLike[],
  pool: readonly WordLike[],
  rng: Rng,
  options: QuizOptions = {},
): QuizState {
  const perWord = Math.max(1, Math.min(questionTypes.length, options.questionsPerWord ?? 2));
  const optionCount = Math.max(2, options.optionCount ?? 4);
  const coursePool = pool.length > 0 ? pool : lessonWords;
  const questions: QuizQuestion[] = [];
  let seq = 0;
  const offset = randomInt(rng, questionTypes.length);
  lessonWords.forEach((word, i) => {
    for (let k = 0; k < perWord; k++) {
      const type = questionTypes[(offset + i * perWord + k) % questionTypes.length] as QuestionType;
      questions.push(buildQuestion(seq++, type, word, lessonWords, coursePool, optionCount, false, rng));
    }
  });
  return {
    queue: spreadWords(shuffle(questions, rng)),
    totalItems: questions.length,
    firstTryCorrect: 0,
    missed: [],
    answered: 0,
    nextSeq: seq,
  };
}

export function currentQuestion(state: QuizState): QuizQuestion | null {
  return state.queue[0] ?? null;
}

export function isQuizFinished(state: QuizState): boolean {
  return state.queue.length === 0;
}

/**
 * Answer the current question. A wrong answer re-inserts the item (new options order)
 * `retryGap` questions later — or at the end — so it must be answered correctly before the
 * quiz can finish. `lessonWords` and `pool` are the same arrays passed to `createQuiz`.
 */
export function answerQuestion(
  state: QuizState,
  optionKey: string,
  ctx: { lessonWords: readonly WordLike[]; pool: readonly WordLike[]; rng: Rng; options?: QuizOptions },
): AnswerResult {
  const [question, ...rest] = state.queue;
  if (!question) throw new Error('Quiz: no current question');
  const correct = optionKey === question.answerKey;
  const key = itemKey(question);
  const firstAttempt = !question.retry && !state.missed.includes(key);
  let queue: QuizQuestion[] = rest;
  let nextSeq = state.nextSeq;
  let missed = state.missed;
  if (!correct) {
    if (!missed.includes(key)) missed = [...missed, key];
    const target = ctx.lessonWords.find((w) => w.id === question.wordId) ?? ctx.pool.find((w) => w.id === question.wordId);
    if (target) {
      const optionCount = Math.max(2, ctx.options?.optionCount ?? question.options.length);
      const pool = ctx.pool.length > 0 ? ctx.pool : ctx.lessonWords;
      const again = buildQuestion(nextSeq++, question.type, target, ctx.lessonWords, pool, optionCount, true, ctx.rng);
      const gap = Math.max(0, ctx.options?.retryGap ?? 2);
      const at = Math.min(queue.length, gap);
      queue = [...queue.slice(0, at), again, ...queue.slice(at)];
    }
  }
  return {
    correct,
    answerKey: question.answerKey,
    state: {
      ...state,
      queue,
      missed,
      nextSeq,
      answered: state.answered + 1,
      firstTryCorrect: state.firstTryCorrect + (correct && firstAttempt ? 1 : 0),
    },
  };
}

/**
 * Skip the current question without penalty (e.g. a listening question when audio cannot
 * play). The item no longer counts toward the score.
 */
export function skipQuestion(state: QuizState): QuizState {
  const [question, ...rest] = state.queue;
  if (!question) return state;
  const key = itemKey(question);
  const stillCounted = question.retry || state.missed.includes(key);
  return {
    ...state,
    queue: rest.filter((q) => itemKey(q) !== key),
    // A missed-then-skipped item stays in the total (it was already answered wrongly once).
    totalItems: stillCounted ? state.totalItems : state.totalItems - 1,
  };
}

/** Final score: items right at the first attempt out of items asked. */
export function quizScore(state: QuizState): { correct: number; total: number } {
  return { correct: state.firstTryCorrect, total: state.totalItems };
}
