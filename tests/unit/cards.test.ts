import { beforeAll, describe, expect, it } from 'vitest';
import {
  WELL_KNOWN_DAYS,
  isWellKnown,
  UNLOCK_INTERVAL_DAYS,
  cardIdOf,
  createCard,
  isDue,
  isLearned,
  matchesStatusFilter,
  nextDirection,
  recognitionCardsFor,
  siblingToCreate,
  wordStatus,
  wordStatuses,
} from '@/core/cards';
import { DAY, HOUR, MINUTE } from '@/core/clock';
import type { Scheduler } from '@/core/scheduler';
import { CardState, type ReviewCard } from '@/core/types';
import { sharedScheduler } from './fixtures';

const TZ = 'Asia/Ho_Chi_Minh'; // UTC+7, no DST
const NOW = Date.parse('2026-12-22T09:00:00Z'); // 16:00 local
const NEXT_LOCAL_MIDNIGHT = Date.parse('2026-12-22T17:00:00Z');
let s: Scheduler;

beforeAll(async () => {
  s = await sharedScheduler();
});

function graded(card: ReviewCard, grade: 1 | 2 | 3 | 4, at: number): ReviewCard {
  const r = s.review(card.fsrs, grade, at);
  return { ...card, fsrs: r.memory, due: r.memory.dueAt };
}

function withMemory(card: ReviewCard, patch: Partial<ReviewCard['fsrs']>): ReviewCard {
  const fsrs = { ...card.fsrs, ...patch };
  return { ...card, fsrs, due: fsrs.dueAt };
}

describe('card ids and directions', () => {
  it('id is wordId:direction', () => {
    expect(cardIdOf('w-爱', 'listening')).toBe('w-爱:listening');
  });

  it('directions unlock in order recognition → listening → production', () => {
    expect(nextDirection('recognition')).toBe('listening');
    expect(nextDirection('listening')).toBe('production');
    expect(nextDirection('production')).toBeNull();
  });
});

describe('lesson completion creates recognition cards', () => {
  it('one New recognition card per word, due at the next local midnight', () => {
    const cards = recognitionCardsFor(s, ['w-你好', 'w-谢谢'], new Set(), NOW, TZ);
    expect(cards.map((c) => c.id)).toEqual(['w-你好:recognition', 'w-谢谢:recognition']);
    for (const c of cards) {
      expect(c.direction).toBe('recognition');
      expect(c.fsrs.state).toBe(CardState.New);
      expect(c.due).toBe(NEXT_LOCAL_MIDNIGHT);
      expect(c.fsrs.dueAt).toBe(c.due);
      expect(c.fsrs.cardId).toBe(c.id);
      expect(c.createdAt).toBe(NOW);
      expect(isDue(c, NOW, TZ)).toBe(false); // not due on the day of the lesson
      expect(isDue(c, NEXT_LOCAL_MIDNIGHT, TZ)).toBe(true);
    }
  });

  it('skips words that already have a card and duplicate ids (re-taking a lesson)', () => {
    const cards = recognitionCardsFor(s, ['w-你好', 'w-谢谢', 'w-谢谢'], new Set(['w-你好:recognition']), NOW, TZ);
    expect(cards.map((c) => c.id)).toEqual(['w-谢谢:recognition']);
  });
});

describe('staggered siblings', () => {
  const recognition = () => createCard(s, 'w-爱', 'recognition', NOW, NOW);
  const atInterval = (card: ReviewCard, days: number) => withMemory(card, { state: CardState.Review, scheduledDays: days });

  it(`the first Review grade (interval under ${UNLOCK_INTERVAL_DAYS} days) does not unlock listening yet`, () => {
    const r = graded(recognition(), 3, NOW);
    expect(r.fsrs.state).toBe(CardState.Review);
    expect(r.fsrs.scheduledDays).toBeLessThan(UNLOCK_INTERVAL_DAYS);
    expect(siblingToCreate(s, r, new Set([r.id]), NOW, TZ)).toBeNull();
    expect(siblingToCreate(s, atInterval(r, 6.99), new Set([r.id]), NOW, TZ)).toBeNull();
  });

  it(`recognition in Review at an interval of ≥ ${UNLOCK_INTERVAL_DAYS} days creates the listening card, due next local day`, () => {
    const r = atInterval(graded(recognition(), 3, NOW), UNLOCK_INTERVAL_DAYS);
    const sibling = siblingToCreate(s, r, new Set([r.id]), NOW, TZ);
    expect(sibling?.id).toBe('w-爱:listening');
    expect(sibling?.fsrs.state).toBe(CardState.New);
    expect(sibling?.due).toBe(NEXT_LOCAL_MIDNIGHT);
  });

  it('listening at ≥ 7 days creates production; production creates nothing', () => {
    const listening = graded(createCard(s, 'w-爱', 'listening', NOW, NOW), 3, NOW);
    expect(siblingToCreate(s, listening, new Set([listening.id]), NOW, TZ)).toBeNull();
    expect(siblingToCreate(s, atInterval(listening, 12), new Set([listening.id]), NOW, TZ)?.id).toBe('w-爱:production');
    const production = atInterval(graded(createCard(s, 'w-爱', 'production', NOW, NOW), 3, NOW), 40);
    expect(siblingToCreate(s, production, new Set([production.id]), NOW, TZ)).toBeNull();
  });

  it('repairs a missing sibling under the same rule (e.g. dropped from an imported backup)', () => {
    const r = atInterval(graded(recognition(), 3, NOW), 30);
    expect(siblingToCreate(s, r, new Set([r.id]), NOW, TZ)?.id).toBe('w-爱:listening');
    expect(siblingToCreate(s, withMemory(r, { state: CardState.Relearning }), new Set([r.id]), NOW, TZ)).toBeNull();
  });

  it('nothing is created while the card is still learning, or when the sibling exists', () => {
    const learning = graded(recognition(), 1, NOW);
    expect(learning.fsrs.state).toBe(CardState.Learning);
    expect(siblingToCreate(s, learning, new Set([learning.id]), NOW, TZ)).toBeNull();
    const review = atInterval(graded(recognition(), 3, NOW), 10);
    expect(siblingToCreate(s, review, new Set([review.id, 'w-爱:listening']), NOW, TZ)).toBeNull();
  });
});

describe('isDue', () => {
  it('learning cards are due at their exact instant', () => {
    const c = graded(createCard(s, 'w-爱', 'recognition', NOW, NOW), 1, NOW); // again → 1 min
    expect(c.fsrs.state).toBe(CardState.Learning);
    expect(isDue(c, c.due - 1, TZ)).toBe(false);
    expect(isDue(c, c.due, TZ)).toBe(true);
  });

  it('review cards are due for the whole local day of their due instant', () => {
    const base = graded(createCard(s, 'w-爱', 'recognition', NOW, NOW), 3, NOW);
    const dueAt = Date.parse('2026-12-25T15:00:00Z'); // 22:00 local on the 25th
    const c = withMemory(base, { dueAt });
    expect(isDue(c, Date.parse('2026-12-24T16:59:59Z'), TZ)).toBe(false); // 23:59 on the 24th
    expect(isDue(c, Date.parse('2026-12-24T17:00:00Z'), TZ)).toBe(true); // 00:00 on the 25th
  });

  it('a past due instant is due whatever the time zone', () => {
    const base = graded(createCard(s, 'w-爱', 'recognition', NOW, NOW), 3, NOW);
    const c = withMemory(base, { dueAt: NOW - MINUTE });
    for (const tz of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'UTC']) expect(isDue(c, NOW, tz)).toBe(true);
  });
});

describe('word status', () => {
  const rec = (patch: Partial<ReviewCard['fsrs']>) =>
    withMemory(createCard(s, 'w-爱', 'recognition', NOW, NOW), patch);

  const LATER = NOW + WELL_KNOWN_DAYS * DAY; // three weeks after the lesson

  it('no recognition card → not started (other directions alone do not count)', () => {
    expect(wordStatus([], LATER)).toBe('not-started');
    expect(wordStatus([createCard(s, 'w-爱', 'listening', NOW, NOW)], LATER)).toBe('not-started');
  });

  it('a new or learning recognition card → learning (and learned)', () => {
    expect(wordStatus([rec({})], LATER)).toBe('learning');
    expect(isLearned(wordStatus([rec({})], LATER))).toBe(true);
  });

  it(`well-known: Review interval ≥ ${WELL_KNOWN_DAYS} days AND ≥ ${WELL_KNOWN_DAYS} days since the card was created`, () => {
    expect(wordStatus([rec({ state: CardState.Review, scheduledDays: 20.99 })], LATER)).toBe('learning');
    expect(wordStatus([rec({ state: CardState.Review, scheduledDays: 21 })], LATER)).toBe('well-known');
    // A lapsed card is relearning, whatever its old interval.
    expect(wordStatus([rec({ state: CardState.Relearning, scheduledDays: 90 })], LATER)).toBe('learning');
  });

  it('one "Easy" soon after the lesson is not demonstrated retention: not well-known before 21 days have passed', () => {
    const easy = rec({ state: CardState.Review, scheduledDays: 54 });
    expect(wordStatus([easy], NOW + DAY)).toBe('learning');
    expect(wordStatus([easy], LATER - 1)).toBe('learning');
    expect(wordStatus([easy], LATER)).toBe('well-known');
    expect(isWellKnown(easy, NOW + 20 * DAY)).toBe(false);
  });

  it('filters: learned = learning ∪ well-known', () => {
    expect(matchesStatusFilter('learning', 'learned')).toBe(true);
    expect(matchesStatusFilter('well-known', 'learned')).toBe(true);
    expect(matchesStatusFilter('not-started', 'learned')).toBe(false);
    expect(matchesStatusFilter('not-started', 'all')).toBe(true);
    expect(matchesStatusFilter('learning', 'well-known')).toBe(false);
  });

  it('wordStatuses groups cards by word', () => {
    const map = wordStatuses([
      rec({ state: CardState.Review, scheduledDays: 30 }),
      createCard(s, 'w-爱', 'listening', NOW, NOW + HOUR),
      createCard(s, 'w-茶', 'recognition', NOW, NOW + DAY),
    ], LATER);
    expect(map.get('w-爱')).toBe('well-known');
    expect(map.get('w-茶')).toBe('learning');
    expect(map.has('w-水')).toBe(false);
  });
});
