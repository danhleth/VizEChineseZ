// Sample HSK 1 content for the dev gallery only, in the data-model.md Word shape. Stroke data is
// imported straight from hanzi-writer-data so the gallery renders the brush-Kai heroes even
// before public/hanzi/ is populated (production components fetch /hanzi/<char>.json instead).

import bu from 'hanzi-writer-data/不.json';
import er from 'hanzi-writer-data/儿.json';
import hao from 'hanzi-writer-data/好.json';
import jian from 'hanzi-writer-data/见.json';
import ke from 'hanzi-writer-data/客.json';
import na from 'hanzi-writer-data/哪.json';
import ni from 'hanzi-writer-data/你.json';
import qi from 'hanzi-writer-data/气.json';
import wu from 'hanzi-writer-data/无.json';
import xi from 'hanzi-writer-data/习.json';
import xie from 'hanzi-writer-data/谢.json';
import xue from 'hanzi-writer-data/学.json';
import zai from 'hanzi-writer-data/再.json';
import type { StrokeData, WordLike, WordStatus } from '../types';

export const strokes: Record<string, StrokeData> = {
  不: bu,
  儿: er,
  好: hao,
  见: jian,
  客: ke,
  哪: na,
  你: ni,
  气: qi,
  无: wu,
  习: xi,
  谢: xie,
  学: xue,
  再: zai,
};

export const nihao: WordLike = {
  hanzi: '你好',
  pinyin: 'nǐ hǎo',
  syllables: [
    { text: 'nǐ', tone: 3, chars: '你' },
    { text: 'hǎo', tone: 3, chars: '好' },
  ],
  gloss: {
    en: { text: ['hello'], provenance: 'source' },
    vi: { text: ['xin chào'], provenance: 'source' },
  },
};

export const xiexie: WordLike = {
  hanzi: '谢谢',
  pinyin: 'xièxie',
  syllables: [
    { text: 'xiè', tone: 4, chars: '谢' },
    { text: 'xie', tone: 5, chars: '谢' },
  ],
  chars: ['谢', '谢'],
  gloss: {
    en: { text: ['to thank', 'thanks'], provenance: 'source' },
    vi: { text: ['cảm ơn', 'cảm ơn bạn'], provenance: 'mt' },
  },
  examples: [{ zh: '谢谢你！', pinyin: 'Xièxie nǐ!', en: 'Thank you!', vi: 'Cảm ơn bạn!', provenance: 'mt' }],
};

export const xuexi: WordLike = {
  hanzi: '学习',
  pinyin: 'xuéxí',
  syllables: [
    { text: 'xué', tone: 2, chars: '学' },
    { text: 'xí', tone: 2, chars: '习' },
  ],
  gloss: {
    en: { text: ['to learn', 'to study'], provenance: 'source' },
    vi: { text: ['học', 'học tập'], provenance: 'mt' },
  },
  examples: [{ zh: '我在学习汉语。', pinyin: 'Wǒ zài xuéxí Hànyǔ.', en: 'I am studying Chinese.', vi: 'Tôi đang học tiếng Trung.', provenance: 'source' }],
};

export const zaijian: WordLike = {
  hanzi: '再见',
  pinyin: 'zàijiàn',
  syllables: [
    { text: 'zài', tone: 4, chars: '再' },
    { text: 'jiàn', tone: 4, chars: '见' },
  ],
  gloss: {
    en: { text: ['goodbye', 'see you'], provenance: 'source' },
    vi: { text: ['tạm biệt', 'hẹn gặp lại'], provenance: 'mt' },
  },
};

/** Erhua: one syllable covering two characters. */
export const nar: WordLike = {
  hanzi: '哪儿',
  pinyin: 'nǎr',
  syllables: [{ text: 'nǎr', tone: 3, chars: '哪儿' }],
  gloss: {
    en: { text: ['where?'], provenance: 'source' },
    vi: { text: ['ở đâu', 'chỗ nào'], provenance: 'mt' },
  },
};

/** Three characters, tone sandhi (bú) and a space in the display pinyin. */
export const bukeqi: WordLike = {
  hanzi: '不客气',
  pinyin: 'bú kèqi',
  syllables: [
    { text: 'bú', tone: 2, chars: '不' },
    { text: 'kè', tone: 4, chars: '客' },
    { text: 'qi', tone: 5, chars: '气' },
  ],
  gloss: {
    en: { text: ["you're welcome", "don't mention it"], provenance: 'source' },
    vi: { text: ['không có chi'], provenance: 'mt' },
  },
};

/** The longest Vietnamese gloss in the HSK 1 content. */
export const le: WordLike = {
  hanzi: '了',
  pinyin: 'le',
  syllables: [{ text: 'le', tone: 5, chars: '了' }],
  gloss: {
    en: { text: ['(completed action marker)', '(modal particle: change of state)'], provenance: 'source' },
    vi: {
      text: ['(trợ từ chỉ hành động đã hoàn thành)', '(trợ từ ngữ khí chỉ sự thay đổi trạng thái, tình huống hiện tại)'],
      provenance: 'mt',
    },
  },
};

export const rows: { word: WordLike; status: WordStatus }[] = [
  {
    word: xuexi,
    status: 'learning',
  },
  {
    word: {
      hanzi: '学生',
      pinyin: 'xuésheng',
      syllables: [
        { text: 'xué', tone: 2, chars: '学' },
        { text: 'sheng', tone: 5, chars: '生' },
      ],
      gloss: { en: { text: ['student'], provenance: 'source' }, vi: { text: ['học sinh'], provenance: 'source' } },
    },
    status: 'known',
  },
  {
    word: {
      hanzi: '学校',
      pinyin: 'xuéxiào',
      syllables: [
        { text: 'xué', tone: 2, chars: '学' },
        { text: 'xiào', tone: 4, chars: '校' },
      ],
      gloss: { en: { text: ['school'], provenance: 'source' }, vi: { text: ['trường học'], provenance: 'source' } },
    },
    status: 'not-started',
  },
  {
    word: {
      hanzi: '同学',
      pinyin: 'tóngxué',
      syllables: [
        { text: 'tóng', tone: 2, chars: '同' },
        { text: 'xué', tone: 2, chars: '学' },
      ],
      gloss: { en: { text: ['classmate'], provenance: 'source' }, vi: { text: ['bạn học'], provenance: 'mt' } },
    },
    status: 'not-started',
  },
];

/** 150 words: 20 well known, 26 learning, 104 not started (the prototype's numbers). */
export const sheet: WordStatus[] = Array.from({ length: 150 }, (_, i) => (i < 20 ? 'known' : i < 46 ? 'learning' : 'not-started'));
