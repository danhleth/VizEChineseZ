import { describe, expect, it } from 'vitest';
import type { WordStatus } from '@/core/cards';
import { foldLatin, pinyinKey, searchWordParts, searchWords } from '@/core/search';
import { getWords } from '@/content';
import { words } from './fixtures';

const hanzi = (query: string, opts?: Parameters<typeof searchWords>[2]) => searchWords(words, query, opts).map((w) => w.hanzi);

describe('normalisation', () => {
  it('folds tone marks, Vietnamese diacritics, đ and ü', () => {
    expect(foldLatin('Nǐ  Hǎo')).toBe('ni hao');
    expect(foldLatin('Xin Chào')).toBe('xin chao');
    expect(foldLatin('không có gì')).toBe('khong co gi');
    expect(foldLatin('Đi đâu')).toBe('di dau');
    expect(foldLatin('nǚ')).toBe('nu');
    expect(pinyinKey("ni3 hao3")).toBe('nihao');
    expect(pinyinKey('nv3')).toBe('nu');
  });
});

describe('finds 你好 by every required form', () => {
  it.each(['ni hao', 'nihao', 'nǐ hǎo', 'nǐhǎo', 'NI HAO', ' ni   hao ', 'ni3 hao3', '你好', 'hello', 'xin chao', 'xin chào', 'Xin Chào'])(
    '%s',
    (query) => {
      expect(hanzi(query)[0]).toBe('你好');
    },
  );
});

describe('matching and ranking', () => {
  it('hanzi: exact first, then words containing it', () => {
    expect(hanzi('你')).toEqual(['你', '你好']);
    expect(hanzi('客')).toEqual(['不客气']);
  });

  it('toneless pinyin finds homophones; tone marks rank the exact tone first', () => {
    expect(hanzi('ta')).toEqual(expect.arrayContaining(['他', '她']));
    expect(hanzi('ni').slice(0, 2)).toEqual(['你', '你好']); // exact before prefix
    expect(hanzi('nǐ')[0]).toBe('你');
    expect(hanzi('ni3')[0]).toBe('你');
  });

  it('pinyin with ü typed as u or v', () => {
    expect(hanzi('nuer')).toContain('女儿');
    expect(hanzi('nv er')).toContain('女儿');
    expect(hanzi('nǚ ér')).toContain('女儿');
  });

  it('English: whole sense, "to …" verbs, word starts and substrings', () => {
    expect(hanzi('love')[0]).toBe('爱');
    expect(hanzi('to love')[0]).toBe('爱');
    expect(hanzi('thanks')[0]).toBe('谢谢');
    expect(hanzi('welcome')).toContain('不客气');
    expect(hanzi('TEA')[0]).toBe('茶');
  });

  it('Vietnamese without diacritics', () => {
    expect(hanzi('yeu')[0]).toBe('爱');
    expect(hanzi('cam on')[0]).toBe('谢谢');
    expect(hanzi('tam biet')[0]).toBe('再见');
    expect(hanzi('nuoc')[0]).toBe('水');
  });

  it('meanings match from word starts, not inside words', () => {
    expect(hanzi('drink')).toEqual(['喝']);
    expect(hanzi('rink')).toEqual([]); // inside "drink"
    expect(hanzi('ater')).toEqual([]); // inside "water"
    expect(hanzi('wat')).toEqual(['水']); // start of "water", as you type
    expect(hanzi('welc')).toContain('不客气'); // start of a later word in "you're welcome"
  });

  it('Vietnamese: syllables are words, so a single syllable must be whole', () => {
    // "ta" is 他/她 by pinyin; it must not find 再见 through "tạm biệt".
    expect(hanzi('ta')).toEqual(['他', '她']);
    expect(hanzi('tam')).toEqual(['再见']);
    expect(hanzi('biet')).toEqual(['再见']);
    // In a longer query the last syllable may still be being typed.
    expect(hanzi('tam b')).toEqual(['再见']);
    expect(hanzi('cam o')).toEqual(['谢谢']);
    expect(hanzi('nuo')).toEqual([]);
  });

  it('one or two letters of pinyin match only from a syllable start', () => {
    expect(hanzi('a')).toEqual(['爱']); // ài; not chá, ma, ta, zàijiàn …
    expect(hanzi('i')).toEqual(['我']); // the English word "I"; not nǐ, ài, shuǐ …
    expect(hanzi('ji')).toEqual(['再见']); // zài|jiàn: second syllable
    expect(hanzi('ao')).toEqual([]); // inside hǎo only
    expect(hanzi('aiji')).toEqual(['再见']); // three letters or more: anywhere, as before
  });

  it('simple English plurals find the singular', () => {
    expect(hanzi('daughters')).toEqual(['女儿']);
    expect(hanzi('teas')).toEqual(['茶']);
    expect(hanzi('waters')[0]).toBe('水');
    expect(hanzi('thanks')[0]).toBe('谢谢'); // a real sense still ranks first
  });

  it('no match → empty; empty query → every word in course order', () => {
    expect(hanzi('zzzz')).toEqual([]);
    expect(hanzi('')).toEqual(words.map((w) => w.hanzi));
    expect(hanzi('   ')).toEqual(words.map((w) => w.hanzi));
  });
});

describe('status filter', () => {
  const statuses = new Map<string, WordStatus>([
    ['w-你好', 'learning'],
    ['w-谢谢', 'well-known'],
  ]);
  const statusOf = (id: string) => statuses.get(id) ?? 'not-started';

  it('filters by learned / learning / well-known / not started, with or without a query', () => {
    expect(hanzi('', { statusOf, filter: 'learned' })).toEqual(['你好', '谢谢']);
    expect(hanzi('', { statusOf, filter: 'learning' })).toEqual(['你好']);
    expect(hanzi('', { statusOf, filter: 'well-known' })).toEqual(['谢谢']);
    expect(hanzi('', { statusOf, filter: 'not-started' })).toHaveLength(words.length - 2);
    expect(hanzi('ni', { statusOf, filter: 'learned' })).toEqual(['你好']);
  });
});

describe('searchWordParts: a query made of several course words', () => {
  const parts = (query: string, list: readonly (typeof words)[number][] = words, opts?: Parameters<typeof searchWordParts>[2]) =>
    searchWordParts(list, query, opts).map((w) => w.hanzi);

  it('hanzi: every course word in the query, in query order, longer words hiding their insides', () => {
    expect(parts('你好吗')).toEqual(['你好', '吗']);
    expect(parts('我爱你')).toEqual(['我', '爱', '你']);
    expect(parts('他说不客气')).toEqual(['他', '不客气']);
    expect(parts('你，我')).toEqual(['你', '我']);
    expect(parts('学校')).toEqual([]);
  });

  it('pinyin: words of every split that covers the whole query, with or without spaces or tones', () => {
    for (const q of ['wo ai ni', 'woaini', 'wǒ ài nǐ', 'WO AI NI', 'wo3 ai4 ni3']) expect(parts(q)).toEqual(['我', '爱', '你']);
    expect(parts('ta ai cha')).toEqual(['他', '她', '爱', '茶']);
    expect(parts('ni hao ma')).toEqual(['你好', '吗']);
  });

  it('pinyin: only the splits with the fewest parts', () => {
    const he = words.find((w) => w.hanzi === '喝')!;
    const few = { ...he, id: 'w-些', hanzi: '些', pinyin: 'xiē', pinyinNumeric: 'xie1', pinyinPlain: 'xie', chars: ['些'] };
    expect(parts('xiexie ni', [...words, few])).toEqual(['谢谢', '你']);
  });

  it('pinyin: nothing when some part is not a course word', () => {
    expect(parts('wo hen hao')).toEqual([]);
    expect(parts('zzz')).toEqual([]);
    expect(parts('')).toEqual([]);
    expect(parts('hello world')).toEqual([]);
  });

  it('tone marks keep only the homophones with those tones, when any match', () => {
    const ma = { ...words.find((w) => w.hanzi === '吗')! };
    const mother = { ...ma, id: 'w-妈', hanzi: '妈', pinyin: 'mā', pinyinNumeric: 'ma1', chars: ['妈'] };
    const horse = { ...ma, id: 'w-马', hanzi: '马', pinyin: 'mǎ', pinyinNumeric: 'ma3', chars: ['马'] };
    const list = [...words, mother, horse];
    expect(parts('wo ma', list)).toEqual(['我', '吗', '妈', '马']);
    expect(parts('wǒ mǎ', list)).toEqual(['我', '马']);
    expect(parts('wǒ mà', list)).toEqual(['我', '吗', '妈', '马']); // no 4th-tone ma: keep all
  });

  it('applies the status filter', () => {
    const statusOf = (id: string) => (id === 'w-我' ? ('learning' as const) : ('not-started' as const));
    expect(parts('wo ai ni', words, { statusOf, filter: 'learned' })).toEqual(['我']);
  });
});

describe('everyday phrases and full-width input (course content)', () => {
  const course = getWords();
  const find = (q: string) => searchWords(course, q).map((w) => w.hanzi);

  it('full-width letters are normalised (NFKC): ＸＵＥ finds 学习', () => {
    expect(find('ＸＵＥ')).toContain('学习');
    expect(find('ＸＵＥ')).toEqual(find('xue'));
  });

  it('"thank you" finds 谢谢 (the sense "to thank" lies inside the query), first', () => {
    expect(find('thank you')[0]).toBe('谢谢');
  });

  it('"bye" finds 再见 (second half of the compound good + bye)', () => {
    expect(find('bye')).toContain('再见');
  });

  it('still no matches inside a plain word', () => {
    expect(find('ater')).toEqual([]);
    expect(find('rink')).toEqual([]);
  });

  it('a one-word query does not match a sense by containment', () => {
    // "you" is a sense of 你, but "thank" alone must not find 你.
    expect(find('thank')).not.toContain('你');
  });
});
