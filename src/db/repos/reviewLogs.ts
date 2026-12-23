// Review log: append-only history of every grade (source of accuracy statistics).

import type { ReviewLogEntry } from '@/core/types';
import type { EChineseDB } from '../schema';

export async function appendReviewLog(db: EChineseDB, entry: Omit<ReviewLogEntry, 'id'>): Promise<number> {
  return db.reviewLogs.add(entry as ReviewLogEntry);
}

export function getAllReviewLogs(db: EChineseDB): Promise<ReviewLogEntry[]> {
  return db.reviewLogs.orderBy('id').toArray();
}

export function getReviewLogsOfCard(db: EChineseDB, cardId: string): Promise<ReviewLogEntry[]> {
  return db.reviewLogs.where('cardId').equals(cardId).sortBy('reviewedAt');
}

export function countReviewLogsSince(db: EChineseDB, since: number): Promise<number> {
  return db.reviewLogs.where('reviewedAt').aboveOrEqual(since).count();
}
