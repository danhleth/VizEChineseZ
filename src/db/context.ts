// The dependencies every storage service and hook uses: database, clock, content, scheduler.
// Production uses the defaults; tests (and, if needed, end-to-end setups) replace them with
// `configureServices` before use.

import { systemClock, type Clock } from '@/core/clock';
import type { Scheduler } from '@/core/scheduler';
import type { ContentIndex } from '@/core/types';
import { bundledContent } from './content';
import { EChineseDB } from './schema';

export interface ServiceContext {
  readonly db: EChineseDB;
  readonly clock: Clock;
  readonly content: ContentIndex;
  /** Resolves to the (lazily created, shared) scheduler. */
  readonly scheduler: () => Promise<Scheduler>;
  /** Application version written into backups. */
  readonly appVersion: string;
}

function lazyScheduler(): () => Promise<Scheduler> {
  let promise: Promise<Scheduler> | null = null;
  return () => {
    // Loaded on first use so the scheduler library stays out of the start-up bundle.
    promise ??= import('@/core/scheduler').then((m) => m.createScheduler()).catch((e: unknown) => {
      promise = null;
      throw e;
    });
    return promise;
  };
}

let context: ServiceContext | null = null;

export function getServiceContext(): ServiceContext {
  context ??= {
    db: new EChineseDB(),
    clock: systemClock,
    content: bundledContent(),
    scheduler: lazyScheduler(),
    appVersion: '1.0.0',
  };
  return context;
}

/** Replace parts of the service context (tests). Returns the new context. */
export function configureServices(overrides: Partial<ServiceContext>): ServiceContext {
  const base = context ?? getServiceContext();
  context = { ...base, ...overrides };
  return context;
}

/** Forget the configured context (tests); the next use builds the defaults again. */
export function resetServiceContext(): void {
  context = null;
}
