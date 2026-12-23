// Small hand-made course used by the core and storage tests (independent of the generated
// content bundle). Includes homophones (他/她), a neutral-tone word (吗), tone sandhi as taught
// (不客气 bú kèqi) and ü (女儿) on purpose.

import { manualClock, type ManualClock } from '@/core/clock';
import { createScheduler, type Scheduler } from '@/core/scheduler';
import type { ContentIndex, LessonLike, WordLike } from '@/core/types';
import { configureServices, contentFromArrays, EChineseDB, type ServiceContext } from '@/db';

function word(
  hanzi: string,
  pinyin: string,
  pinyinNumeric: string,
  pinyinPlain: string,
  en: string[],
  vi: string[],
  lessonId: string,
): WordLike {
  return {
    id: `w-${hanzi}`,
    hanzi,
    pinyin,
    pinyinNumeric,
    pinyinPlain,
    gloss: { en: { text: en, provenance: 'source' }, vi: { text: vi, provenance: 'mt' } },
    chars: [...hanzi],
    audio: hanzi === '它' ? null : `/audio/words/${hanzi}.mp3`,
    syllableAudio: pinyinNumeric.split(' ').map((s) => `/audio/syllables/${s}.mp3`),
    lessonId,
  };
}

export const words: readonly WordLike[] = [
  word('你好', 'nǐ hǎo', 'ni3 hao3', 'nihao', ['hello', 'hi'], ['xin chào'], 'l1'),
  word('谢谢', 'xièxie', 'xie4 xie5', 'xiexie', ['thank you', 'thanks'], ['cảm ơn'], 'l1'),
  word('不客气', 'bú kèqi', 'bu2 ke4 qi5', 'bukeqi', ["you're welcome"], ['không có gì'], 'l1'),
  word('再见', 'zàijiàn', 'zai4 jian4', 'zaijian', ['goodbye'], ['tạm biệt'], 'l1'),
  word('对不起', 'duìbuqǐ', 'dui4 bu5 qi3', 'duibuqi', ['sorry'], ['xin lỗi'], 'l1'),
  word('他', 'tā', 'ta1', 'ta', ['he', 'him'], ['anh ấy'], 'l2'),
  word('她', 'tā', 'ta1', 'ta', ['she', 'her'], ['cô ấy'], 'l2'),
  word('我', 'wǒ', 'wo3', 'wo', ['I', 'me'], ['tôi'], 'l2'),
  word('你', 'nǐ', 'ni3', 'ni', ['you'], ['bạn'], 'l2'),
  word('吗', 'ma', 'ma5', 'ma', ['question particle'], ['không (trợ từ nghi vấn)'], 'l2'),
  word('爱', 'ài', 'ai4', 'ai', ['to love'], ['yêu'], 'l3'),
  word('喝', 'hē', 'he1', 'he', ['to drink'], ['uống'], 'l3'),
  word('茶', 'chá', 'cha2', 'cha', ['tea'], ['trà'], 'l3'),
  word('水', 'shuǐ', 'shui3', 'shui', ['water'], ['nước'], 'l3'),
  word('女儿', 'nǚ’ér', 'nü3 er2', 'nüer', ['daughter'], ['con gái'], 'l3'),
];

export const lessons: readonly LessonLike[] = [
  { id: 'f-tones', stage: 'foundation', order: 1, wordIds: [], unitId: 'u-tones' },
  { id: 'l1', stage: 'hsk1', order: 2, wordIds: ['w-你好', 'w-谢谢', 'w-不客气', 'w-再见', 'w-对不起'] },
  { id: 'l2', stage: 'hsk1', order: 3, wordIds: ['w-他', 'w-她', 'w-我', 'w-你', 'w-吗'] },
  { id: 'l3', stage: 'hsk1', order: 4, wordIds: ['w-爱', 'w-喝', 'w-茶', 'w-水', 'w-女儿'] },
];

export const characters = [...new Set(words.flatMap((w) => w.chars))].map((char) => ({ char }));

export const content: ContentIndex = contentFromArrays({
  contentVersion: '2026.12.22-1',
  words,
  lessons,
  characters,
  units: [{ id: 'u-tones', kind: 'tone-drill' }],
});

export function wordById(id: string): WordLike {
  const w = words.find((x) => x.id === id);
  if (!w) throw new Error(`fixture word ${id}`);
  return w;
}

let schedulerPromise: Promise<Scheduler> | null = null;
export function sharedScheduler(): Promise<Scheduler> {
  schedulerPromise ??= createScheduler();
  return schedulerPromise;
}

let dbCounter = 0;

export interface TestEnv {
  readonly ctx: ServiceContext;
  readonly db: EChineseDB;
  readonly clock: ManualClock;
}

/** A fresh database + manual clock wired into the service context. */
export function setupEnv(start = '2026-12-22T09:00:00.000Z', timeZone = 'Asia/Ho_Chi_Minh'): TestEnv {
  const db = new EChineseDB(`test-${++dbCounter}-${Math.random().toString(36).slice(2)}`);
  const clock = manualClock(start, timeZone);
  const ctx = configureServices({ db, clock, content, scheduler: sharedScheduler, appVersion: '1.0.0-test' });
  return { ctx, db, clock };
}
