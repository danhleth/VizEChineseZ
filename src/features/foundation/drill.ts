// Drill rounds for the tone and syllable drills (pure; no React).
//
// A round is DRILL_LENGTH questions drawn at random from the unit's drill pool, so a learner
// never faces the whole pool (40 tone items, over a hundred syllable items) in one sitting and each round differs:
//   - one question per "contrast set" (the target together with its distractors: ma1–ma4, or
//     zhi1 / ji1 / zi1), so a round never asks the same comparison twice;
//   - tone drills spread the target tones evenly (2–3 of each of the four tones);
//   - tone-drill options are shown in tone order 1–4, so keys 1–4 always mean tones 1–4;
//     syllable-drill options are shuffled.

import { getSound, type DrillItem, type FoundationUnit, type SoundUnit } from '@/content';
import { shuffle, type Rng } from '@/core/random';
import type { Tone } from '@/ui';

export const DRILL_LENGTH = 10;

export interface DrillQuestion {
  /** Unique within the round. */
  readonly id: string;
  readonly item: DrillItem;
  readonly target: SoundUnit;
  /** Target and distractors, in the order shown. */
  readonly options: readonly SoundUnit[];
}

const MARKS: Record<string, Tone> = { '\u0304': 1, '\u0301': 2, '\u030C': 3, '\u0300': 4 };

/** Tone of a toned pinyin syllable (mā → 1, ma → 5). For several syllables, the first mark. */
export function toneOf(pinyin: string): Tone {
  for (const ch of pinyin.normalize('NFD')) {
    const tone = MARKS[ch];
    if (tone) return tone;
  }
  return 5;
}

export function isDrillUnit(unit: FoundationUnit): boolean {
  return (unit.drillPool?.length ?? 0) > 0;
}

/** Number of questions in a round of this unit. */
export function drillLength(unit: FoundationUnit): number {
  return Math.min(DRILL_LENGTH, unit.drillPool?.length ?? 0);
}

interface Resolved {
  item: DrillItem;
  target: SoundUnit;
  options: SoundUnit[];
  key: string;
}

function resolve(item: DrillItem): Resolved | null {
  const target = getSound(item.target);
  const distractors = item.distractors.map((id) => getSound(id));
  if (!target || distractors.some((d) => d === undefined)) return null;
  const options = [target, ...(distractors as SoundUnit[])];
  const key = options
    .map((s) => s.id)
    .sort()
    .join('|');
  return { item, target, options, key };
}

/** Build one round. Items with missing sounds are left out. */
export function buildDrill(unit: FoundationUnit, rng: Rng): DrillQuestion[] {
  const isTone = unit.kind === 'tone-drill';
  const items = (unit.drillPool ?? []).map(resolve).filter((r): r is Resolved => r !== null);
  const length = Math.min(DRILL_LENGTH, items.length);
  if (length === 0) return [];

  // Contrast sets in random order.
  const sets = new Map<string, Resolved[]>();
  for (const r of items) sets.set(r.key, [...(sets.get(r.key) ?? []), r]);
  const groups = shuffle([...sets.values()], rng);

  // Tone drills: an even spread of target tones (e.g. 3 3 2 2 for ten questions).
  const wantedTones: Tone[] = [];
  if (isTone) {
    const tones = shuffle([1, 2, 3, 4] as Tone[], rng);
    for (let i = 0; i < length; i++) wantedTones.push(tones[i % 4]!);
  }

  const picked: Resolved[] = [];
  const used = new Set<Resolved>();
  for (let i = 0; picked.length < length && i < length * 4; i++) {
    const group = groups[i % groups.length]!;
    const free = group.filter((r) => !used.has(r));
    if (free.length === 0) continue;
    const want = wantedTones[picked.length];
    const matching = want ? free.filter((r) => toneOf(r.target.pinyin) === want) : [];
    const choices = matching.length > 0 ? matching : free;
    const choice = choices[Math.floor(rng() * choices.length)]!;
    used.add(choice);
    picked.push(choice);
  }

  return shuffle(picked, rng).map((r, i) => ({
    id: `${i}-${r.item.id}`,
    item: r.item,
    target: r.target,
    options: isTone ? [...r.options].sort((a, b) => toneOf(a.pinyin) - toneOf(b.pinyin)) : shuffle(r.options, rng),
  }));
}

export interface DrillAnswer {
  readonly question: DrillQuestion;
  /** Sound id picked, or null when skipped (no penalty: not counted). */
  readonly picked: string | null;
  readonly correct: boolean;
}

export function drillScore(answers: readonly DrillAnswer[]): { correct: number; total: number } {
  const answered = answers.filter((a) => a.picked !== null);
  return { correct: answered.filter((a) => a.correct).length, total: answered.length };
}
