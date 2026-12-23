// Review cards: one per word × direction, indexed by `due` and `wordId`.

import { dueQueryBound, isDue } from '@/core/cards';
import type { ReviewCard } from '@/core/types';
import type { EChineseDB } from '../schema';

export function getCard(db: EChineseDB, id: string): Promise<ReviewCard | undefined> {
  return db.cards.get(id);
}

export function getAllCards(db: EChineseDB): Promise<ReviewCard[]> {
  return db.cards.toArray();
}

export function getCardsOfWord(db: EChineseDB, wordId: string): Promise<ReviewCard[]> {
  return db.cards.where('wordId').equals(wordId).toArray();
}

export function getCardsOfWords(db: EChineseDB, wordIds: readonly string[]): Promise<ReviewCard[]> {
  return db.cards.where('wordId').anyOf([...wordIds]).toArray();
}

/** Cards due at `now` in `timeZone` (see core/cards `isDue`). */
export async function getDueCards(db: EChineseDB, now: number, timeZone: string): Promise<ReviewCard[]> {
  const candidates = await db.cards.where('due').belowOrEqual(dueQueryBound(now)).toArray();
  return candidates.filter((c) => isDue(c, now, timeZone));
}

/** Cards not due yet, earliest due first. */
export async function getCardsNotDue(db: EChineseDB, now: number, timeZone: string): Promise<ReviewCard[]> {
  const all = await db.cards.orderBy('due').toArray();
  return all.filter((c) => !isDue(c, now, timeZone));
}

export async function putCard(db: EChineseDB, card: ReviewCard): Promise<void> {
  await db.cards.put(card);
}

export async function addCards(db: EChineseDB, cards: readonly ReviewCard[]): Promise<void> {
  if (cards.length > 0) await db.cards.bulkAdd([...cards]);
}
