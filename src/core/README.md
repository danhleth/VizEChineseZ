# src/core — learning logic (owner: core engineer, Track C, T022–T030)

Pure TypeScript: no React, no IndexedDB, no DOM, no `Date.now()`. Time comes from an injected
`Clock` (`clock.ts`), randomness from a seeded `Rng` (`random.ts`). Unit-tested in `tests/unit/`.

| File | What |
|---|---|
| `types.ts` | Learner-state record types, settings defaults/limits, structural content inputs |
| `clock.ts`, `day.ts` | Injectable clock; learner-local `YYYY-MM-DD` days, calendar arithmetic, DST-exact day bounds |
| `scheduler.ts` | ts-fsrs 6 wrapper (FSRS-7 defaults): new card, 4-grade preview with interval labels, review |
| `cards.ts` | Card lifecycle (recognition → listening → production), due rule, word status |
| `session.ts` | Review session queue: chunking, sibling exclusion, "again" requeue |
| `quiz.ts` | End-of-lesson mixed quiz with re-asking |
| `progress.ts` | Streak, daily new-word limit, statistics |
| `search.ts` | Word search (hanzi, pinyin ± tones, en/vi without diacritics) |
| `backup.ts` | Backup file codec + zod validation |

Screens normally use these through `src/db` services and hooks; `quiz.ts` and `search.ts` are
used directly.
