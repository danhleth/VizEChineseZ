// Dexie schema for every learner-state entity (data-model.md › Learner state).
//
// Transactions use strict durability on Chromium so a resolved write has reached disk before
// the UI advances (Chromium otherwise defaults to "relaxed" durability).

import Dexie, { type Table } from 'dexie';
import type {
  CharacterPractice,
  DayActivity,
  DrillResult,
  LessonProgress,
  Meta,
  ReviewCard,
  ReviewLogEntry,
  Settings,
} from '@/core/types';

export const DATABASE_NAME = 'echinesez';
export const SCHEMA_VERSION = 1;

/** Keys of the two singleton tables (stored with outbound keys). */
export const SETTINGS_KEY = 'settings';
export const META_KEY = 'meta';

export class EChineseDB extends Dexie {
  declare readonly cards: Table<ReviewCard, string>;
  declare readonly reviewLogs: Table<ReviewLogEntry, number>;
  declare readonly lessonProgress: Table<LessonProgress, string>;
  declare readonly characterPractice: Table<CharacterPractice, string>;
  declare readonly drillResults: Table<DrillResult, number>;
  declare readonly dayActivity: Table<DayActivity, string>;
  declare readonly settings: Table<Settings, string>;
  declare readonly meta: Table<Meta, string>;

  constructor(name: string = DATABASE_NAME) {
    super(name, { chromeTransactionDurability: 'strict' });
    this.version(SCHEMA_VERSION).stores({
      cards: 'id, due, wordId',
      reviewLogs: '++id, cardId, wordId, reviewedAt',
      lessonProgress: 'lessonId',
      characterPractice: 'char',
      drillResults: '++id, unitId, takenAt',
      dayActivity: 'day',
      settings: '',
      meta: '',
    });
  }

  /** Every learner-state table, for whole-state transactions (export, import, reset). */
  get learnerTables() {
    return [
      this.cards,
      this.reviewLogs,
      this.lessonProgress,
      this.characterPractice,
      this.drillResults,
      this.dayActivity,
      this.settings,
      this.meta,
    ];
  }
}
