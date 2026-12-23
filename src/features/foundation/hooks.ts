// Foundation-only reads. Stored drill results for one unit, newest last; [] while storage is
// unavailable or on any read error (the unit screen then simply shows no previous result).

import { useLiveQuery } from 'dexie-react-hooks';
import type { DrillResult } from '@/core/types';
import { getServiceContext } from '@/db';
import { useStorageStatus } from '@/db/hooks';

const none: readonly DrillResult[] = [];

export function useDrillResults(unitId: string): readonly DrillResult[] {
  const storage = useStorageStatus();
  const usable = storage.state !== 'unavailable';
  return useLiveQuery(
    async () => {
      if (!usable) return none;
      try {
        return await getServiceContext().db.drillResults.where('unitId').equals(unitId).sortBy('takenAt');
      } catch {
        return none;
      }
    },
    [unitId, usable],
    none,
  );
}

/** Browser has had a user gesture, so audio may start by itself (autoplay policy). */
export function hasUserActivation(): boolean {
  const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return activation ? activation.hasBeenActive : true;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}
