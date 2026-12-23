// Foundation drill results (append-only).

import type { DrillResult } from '@/core/types';
import type { EChineseDB } from '../schema';

export async function addDrillResult(db: EChineseDB, result: Omit<DrillResult, 'id'>): Promise<number> {
  return db.drillResults.add(result as DrillResult);
}

export function getDrillResultsOfUnit(db: EChineseDB, unitId: string): Promise<DrillResult[]> {
  return db.drillResults.where('unitId').equals(unitId).sortBy('takenAt');
}

export function getAllDrillResults(db: EChineseDB): Promise<DrillResult[]> {
  return db.drillResults.orderBy('id').toArray();
}
