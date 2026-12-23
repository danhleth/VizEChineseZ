// Character writing practice: times practised, last time, fewest mistakes.

import type { CharacterPractice } from '@/core/types';
import type { EChineseDB } from '../schema';

export function getCharacterPractice(db: EChineseDB, char: string): Promise<CharacterPractice | undefined> {
  return db.characterPractice.get(char);
}

export function getAllCharacterPractice(db: EChineseDB): Promise<CharacterPractice[]> {
  return db.characterPractice.toArray();
}

export async function recordPractice(db: EChineseDB, char: string, mistakes: number, now: number): Promise<CharacterPractice> {
  const m = Math.max(0, Math.floor(mistakes));
  const existing = await db.characterPractice.get(char);
  const record: CharacterPractice = {
    char,
    timesPractised: (existing?.timesPractised ?? 0) + 1,
    lastPractisedAt: Math.max(now, existing?.lastPractisedAt ?? now),
    bestMistakes: existing ? Math.min(existing.bestMistakes, m) : m,
  };
  await db.characterPractice.put(record);
  return record;
}
