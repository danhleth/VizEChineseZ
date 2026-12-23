// Contract guarantees of the generated content (contracts/content-schema.md, SC-003, SC-004).
// Owner: content engineer (Track B).

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import coverageJson from '@/content/coverage.json';
import {
  CoverageSchema,
  contentVersion,
  getCharacter,
  getCharacters,
  getCredits,
  getFoundationUnit,
  getFoundationUnits,
  getLesson,
  getLessons,
  getSound,
  getSounds,
  getSoundsByUnit,
  getSource,
  getWord,
  getWordByHanzi,
  getWords,
  getWordsByLesson,
} from '@/content';
import { alignSyllables, isDeletionOf } from '../../scripts/content/lib';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const PUBLIC = join(ROOT, 'public');
const words = getWords();
const coverage = CoverageSchema.parse(coverageJson);

describe('words', () => {
  it('holds exactly the 150 HSK 1 words with unique, stable ids', () => {
    expect(words).toHaveLength(150);
    expect(new Set(words.map((w) => w.id)).size).toBe(150);
    for (const w of words) expect(w.id).toBe(`w-${w.hanzi}`);
  });

  it('gives every word hanzi, pinyin, an en and a vi gloss with provenance', () => {
    for (const w of words) {
      expect(w.hanzi.length).toBeGreaterThan(0);
      expect(w.pinyin.length).toBeGreaterThan(0);
      for (const lang of ['en', 'vi'] as const) {
        expect(w.gloss[lang].text.length, `${w.id} ${lang}`).toBeGreaterThan(0);
        expect(['source', 'mt', 'authored']).toContain(w.gloss[lang].provenance);
      }
    }
  });

  it('marks every CVDICT gloss as machine-translated', () => {
    for (const w of words) if (w.gloss.vi.sourceId === 'cvdict') expect(w.gloss.vi.provenance).toBe('mt');
  });

  it('has recorded audio or a syllable fallback for every word', () => {
    for (const w of words) expect(w.audio !== null || w.syllableAudio.length > 0, w.id).toBe(true);
  });

  it('aligns syllables to characters (chars concatenate to hanzi)', () => {
    for (const w of words) expect(w.syllables.map((s) => s.chars).join(''), w.id).toBe(w.hanzi);
    expect(getWordByHanzi('谢谢')?.syllables).toEqual([
      { text: 'xiè', tone: 4, chars: '谢' },
      { text: 'xie', tone: 5, chars: '谢' },
    ]);
    expect(getWordByHanzi('不客气')?.syllables.map((s) => s.tone)).toEqual([2, 4, 5]);
  });

  it('teaches 喂 as wèi (official HSK 1 reading)', () => {
    expect(getWordByHanzi('喂')?.pinyin).toBe('wèi');
    expect(getWordByHanzi('喂')?.pinyinNumeric).toBe('wei4');
  });

  it('keeps glosses card-sized: at most three senses', () => {
    for (const w of words) for (const lang of ['en', 'vi'] as const) expect(w.gloss[lang].text.length).toBeLessThanOrEqual(3);
  });

  it('never lets two words share a sense, per gloss language (B-1, M-7)', () => {
    const fold = (t: string) => t.normalize('NFC').trim().replace(/\s+/g, ' ').replace(/\s*[?？]$/u, '').toLocaleLowerCase();
    const allow = (JSON.parse(readFileSync(join(ROOT, 'content-src/gloss-overlaps.json'), 'utf8')) as {
      allow: { lang: string; sense: string; words: string[] }[];
    }).allow;
    for (const lang of ['en', 'vi'] as const) {
      const owner = new Map<string, string>();
      for (const w of words) {
        for (const t of new Set(w.gloss[lang].text.map(fold))) {
          const other = owner.get(t);
          const allowed = allow.some((a) => a.lang === lang && fold(a.sense) === t && a.words.includes(w.hanzi) && a.words.includes(other ?? ''));
          if (!allowed) expect(other, `${lang} "${t}": ${other} / ${w.hanzi}`).toBeUndefined();
          owner.set(t, w.hanzi);
        }
      }
    }
    const g = (h: string, lang: 'en' | 'vi') => getWordByHanzi(h)?.gloss[lang].text ?? [];
    expect(g('爱', 'en')).not.toContain('to like');
    expect(g('岁', 'en')).not.toContain('year');
    expect(g('三', 'vi')).not.toContain('ba');
  });

  it('marks a gloss source/mt exactly when it is deletion-only from the dataset (m-23)', () => {
    const sources = (JSON.parse(readFileSync(join(ROOT, 'content-src/review/gloss-sources.json'), 'utf8')) as {
      words: Record<string, { en: string[]; vi: string[] }>;
    }).words;
    for (const w of words) {
      for (const lang of ['en', 'vi'] as const) {
        const gl = w.gloss[lang];
        const fromSource = (t: string) => (sources[w.hanzi]?.[lang] ?? []).some((u) => isDeletionOf(t, u));
        if (gl.provenance === 'authored') {
          expect(gl.sourceId).toBe('echinesez-team');
          expect(gl.text.every(fromSource), `${w.id} ${lang} is deletion-only, so not authored`).toBe(false);
        } else for (const t of gl.text) expect(fromSource(t), `${w.id} ${lang} "${t}"`).toBe(true);
      }
    }
    expect(getWordByHanzi('对不起')?.gloss.vi.provenance).toBe('mt'); // "xin lỗi" ⊂ CVDICT "Tôi xin lỗi"
    expect(getWordByHanzi('爸爸')?.gloss.en.provenance).toBe('source'); // "(coll.)" deleted only
    expect(getWordByHanzi('你')?.gloss.vi.provenance).toBe('authored'); // "(đại từ)" added by the team
    expect(getWordByHanzi('会')?.gloss.en.provenance).toBe('authored'); // "(learned skill)" added
  });


  it('keeps dictionary notation and stray capitals off the cards', () => {
    for (const w of words) {
      for (const lang of ['en', 'vi'] as const) {
        for (const t of w.gloss[lang].text) {
          expect(t, w.id).not.toMatch(/[~|[\]]|\.\.\.|\b(LT|CL):/);
          if (lang === 'vi' && !/^\p{Lu}/u.test(w.pinyin)) expect(t, w.id).not.toMatch(/^\p{Lu}\p{Ll}/u);
        }
      }
    }
    expect(getWordByHanzi('大')?.gloss.vi.text).not.toContain('vĩ đại');
    expect(getWordByHanzi('吃')?.gloss.vi.text).not.toContain('tiêu thụ');
    expect(getWordByHanzi('都')?.gloss.vi.text[0]).toBe('đều');
  });

  it('writes a listed surname before a title with a capital (钱先生 Qián xiānsheng)', () => {
    const ex = getWordByHanzi('先生')?.examples.find((e) => e.zh.includes('钱先生'));
    if (ex) expect(ex.pinyin).toContain('Qián xiānsheng');
  });

  it('merges erhua into one syllable covering two characters', () => {
    expect(alignSyllables('哪儿', ['na3', 'r5'])).toEqual([{ text: 'nǎr', tone: 3, chars: '哪儿' }]);
    expect(alignSyllables('一点儿', ['yi1', 'dian3', 'r5']).map((s) => s.chars)).toEqual(['一', '点儿']);
  });

  it('writes example sentences with full-width punctuation and no spaces (m-24)', () => {
    for (const w of words) for (const e of w.examples) expect(e.zh, w.id).toMatch(/^[^\s?!,;:()]+[。？！…]$/u);
  });

  it('only attaches examples that contain the word and have a translation', () => {
    for (const w of words) {
      expect(w.examples.length).toBeLessThanOrEqual(2);
      for (const e of w.examples) {
        expect(e.zh).toContain(w.hanzi);
        expect(e.zh.replace(/[\s\p{P}\p{S}]/gu, ''), `${w.id} example is only the headword`).not.toBe(w.hanzi);
        expect(e.en !== null || e.vi !== null).toBe(true);
        expect(getSource(e.sourceId)).toBeDefined();
      }
    }
  });
});

describe('lessons', () => {
  const lessons = getLessons();

  it('orders lessons contiguously from 1, foundation first', () => {
    lessons.forEach((l, i) => expect(l.order).toBe(i + 1));
    const firstVocab = lessons.findIndex((l) => l.stage === 'hsk1');
    expect(firstVocab).toBeGreaterThan(0);
    expect(lessons.slice(firstVocab).every((l) => l.stage === 'hsk1')).toBe(true);
    for (const l of lessons.slice(0, firstVocab)) expect(getFoundationUnit(l.unitId ?? '')).toBeDefined();
  });

  it('puts every word in exactly one vocabulary lesson of 5–8 words', () => {
    const seen = new Map<string, number>();
    for (const l of lessons.filter((x) => x.stage === 'hsk1')) {
      expect(l.wordIds.length).toBeGreaterThanOrEqual(5);
      expect(l.wordIds.length).toBeLessThanOrEqual(8);
      for (const id of l.wordIds) seen.set(id, (seen.get(id) ?? 0) + 1);
    }
    expect(seen.size).toBe(150);
    expect([...seen.values()].every((n) => n === 1)).toBe(true);
    for (const w of words) expect(getLesson(w.lessonId)?.wordIds).toContain(w.id);
  });
});

describe('foundation', () => {
  it('covers all 21 initials, the finals and 4 tones + neutral', () => {
    const labels = (kind: string) => getSounds().filter((s) => s.kind === kind).map((s) => s.label.split(' ')[0]);
    expect(new Set(labels('initial'))).toEqual(new Set('b p m f d t n l g k h j q x zh ch sh r z c s'.split(' ')));
    const finals = labels('final');
    expect(finals).toHaveLength(37);
    expect(new Set(finals)).toEqual(
      new Set(
        '-i a o e i u ü ai ei ao ou er an en ang eng ong in ing ia ie iao iou ian iang iong ua uo uai uei uan uen uang ueng üe üan ün'.split(' '),
      ),
    );
    expect(labels('tone')).toHaveLength(5);
  });

  it('gives every initial and final a bilingual pronunciation hint', () => {
    for (const s of getSounds().filter((x) => x.kind === 'initial' || x.kind === 'final')) {
      expect(s.hint?.en, s.id).toBeTruthy();
      expect(s.hint?.vi, s.id).toBeTruthy();
    }
  });

  it('writes explanations as short paragraphs', () => {
    for (const u of getFoundationUnits())
      for (const text of [u.body.en, u.body.vi])
        for (const para of text.split('\n\n')) expect(para.split(/\s+/).length, `${u.id}: ${para}`).toBeLessThanOrEqual(45);
  });

  it('offers a real choice in the syllable drill: 2–3 same-tone distractors, stable ids', () => {
    const pool = getFoundationUnits().find((u) => u.kind === 'syllable-drill')?.drillPool ?? [];
    expect(pool.length).toBeGreaterThan(71);
    for (const d of pool) {
      expect(d.distractors.length, d.id).toBeGreaterThanOrEqual(2);
      expect(d.distractors.length, d.id).toBeLessThanOrEqual(3);
      expect(new Set([d.target, ...d.distractors].map((id) => id.slice(-1))).size, d.id).toBe(1);
    }
    expect(new Set(pool.map((d) => d.id)).size).toBe(pool.length);
    // ids from before the groups grew stay put
    for (const id of ['d-zhi1-ji1-zi1', 'd-ni3-li3', 'd-an1-ang1-en1-eng1', 'd-qian2-quan2'])
      expect(pool.map((d) => d.id)).toContain(id);
  });

  it('resolves every sound and drill item', () => {
    for (const u of getFoundationUnits()) {
      expect(getSoundsByUnit(u.id)).toHaveLength(u.soundIds.length);
      for (const d of u.drillPool ?? []) {
        for (const id of [d.target, ...d.distractors]) expect(getSound(id), `${u.id}/${d.id}`).toBeDefined();
        expect(d.distractors).not.toContain(d.target);
      }
    }
  });
});

describe('files', () => {
  const referenced = new Set<string>([
    ...words.flatMap((w) => [w.audio, ...w.syllableAudio]).filter((p): p is string => p !== null),
    ...getSounds().map((s) => s.audio),
    ...getCharacters().map((c) => c.strokeData).filter((p): p is string => p !== null),
  ]);

  it('has every referenced audio and stroke file on disk', () => {
    for (const p of referenced) expect(existsSync(join(PUBLIC, p)), p).toBe(true);
  });

  it('ships no unreferenced files', () => {
    for (const dir of ['audio/words', 'audio/syllables', 'hanzi']) {
      for (const f of readdirSync(join(PUBLIC, dir))) {
        if (!f.startsWith('.')) expect(referenced.has(`/${dir}/${f}`), `/${dir}/${f}`).toBe(true);
      }
    }
  });

  it('copies stroke data byte-for-byte from hanzi-writer-data', () => {
    for (const c of getCharacters()) {
      if (!c.strokeData) continue;
      const upstream = readFileSync(join(ROOT, 'node_modules/hanzi-writer-data', `${c.char}.json`));
      expect(readFileSync(join(PUBLIC, c.strokeData)).equals(upstream), c.char).toBe(true);
    }
  });

  it('keeps every generated string NFC-normalised', () => {
    const strings = (v: unknown): string[] =>
      typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...strings(x)]) : [];
    for (const name of ['words', 'characters', 'lessons', 'foundation', 'credits']) {
      const all = strings(JSON.parse(readFileSync(join(ROOT, 'src/content', `${name}.json`), 'utf8')));
      expect(all.filter((s) => s !== s.normalize('NFC')), name).toEqual([]);
    }
  });
});

describe('characters and credits', () => {
  it('has one entry per distinct character used by a word', () => {
    const used = new Set(words.flatMap((w) => w.chars));
    expect(new Set(getCharacters().map((c) => c.char))).toEqual(used);
    expect(getCharacter('爱')?.words).toContain('w-爱');
  });

  it('resolves every sourceId to a credit', () => {
    for (const w of words) for (const id of [w.gloss.en.sourceId, w.gloss.vi.sourceId]) expect(getSource(id), id).toBeDefined();
    expect(getCredits().map((s) => s.id)).toEqual(expect.arrayContaining(['tatoeba', 'audio-cmn', 'cvdict', 'hanzi-writer-data', 'makemeahanzi', 'echinesez-team']));
  });
});

describe('coverage (SC-003, SC-004)', () => {
  it('matches the bundle version', () => {
    expect(coverage.contentVersion).toBe(contentVersion);
  });

  it('meets SC-003: every word reachable, glossed and playable', () => {
    expect(coverage.words.total).toBe(150);
    expect(coverage.words.inLessons).toBe(150);
    expect(coverage.words.withRecordedAudio + coverage.words.withFallbackAudioOnly).toBe(150);
  });

  it('meets SC-004: ≥ 95% of characters have stroke data', () => {
    expect(coverage.characters.strokeDataPercent).toBeGreaterThanOrEqual(95);
  });

  it('stays inside the 15 MB precache budget', () => {
    expect(coverage.assets.totalBytes).toBeLessThanOrEqual(coverage.assets.budgetBytes);
  });

  it('loaders find words by id and lesson', () => {
    expect(getWord('w-爱')?.hanzi).toBe('爱');
    expect(getWordsByLesson('l-01').map((w) => w.hanzi)).toEqual(['你', '好', '我', '他', '她', '再见']);
    expect(getWord('w-nope')).toBeUndefined();
  });

  it('teaches 你好 as hello / xin chào in lesson 1, with an example', () => {
    const note = getLesson('l-01')?.note;
    expect(note?.en).toMatch(/你好 nǐ hǎo means “hello”/);
    expect(note?.vi).toMatch(/你好 nǐ hǎo nghĩa là “xin chào”/);
    const ex = ['你', '好'].flatMap((h) => getWordByHanzi(h)?.examples ?? []);
    expect(ex.some((e) => e.zh.includes('你好'))).toBe(true);
  });
});
