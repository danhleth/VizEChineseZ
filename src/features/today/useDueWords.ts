// The first few due words (hanzi), in serving order and one per word, for Today's mini-cell
// preview. Re-runs when the due count changes or the cards table is written.

import { useLiveQuery } from 'dexie-react-hooks';
import { dueQueryBound } from '@/core/cards';
import { orderDueCards } from '@/core/session';
import { getServiceContext } from '@/db';

const none: readonly string[] = [];

export function useDueWords(dueCount: number, max = 12): readonly string[] {
  return useLiveQuery(
    async () => {
      if (dueCount <= 0) return none;
      try {
        const { db, clock, content } = getServiceContext();
        const now = clock.now();
        const cards = await db.cards.where('due').below(dueQueryBound(now)).toArray();
        const seen = new Set<string>();
        const out: string[] = [];
        for (const card of orderDueCards(cards, now, clock.timeZone())) {
          if (seen.has(card.wordId)) continue;
          seen.add(card.wordId);
          const word = content.word(card.wordId);
          if (word) out.push(word.hanzi);
          if (out.length >= max) break;
        }
        return out;
      } catch {
        return none; // decorative preview: never break Today over it
      }
    },
    [dueCount, max],
    none,
  );
}
