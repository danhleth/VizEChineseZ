# src/db — on-device storage (owner: core engineer, Track C, T023, T030, T031)

Dexie schema (`schema.ts`), repositories (`repos/`), read models (`queries.ts`), write services
(`services.ts`), backup import/export (`backup.ts`), start-up (`storage.ts`) and React hooks
(`hooks.ts`).

- Screens **read** through hooks in `@/db/hooks` (live: they update when data changes) and
  **write** through services exported from `@/db`. Every service resolves only after its
  transaction committed — advance the UI after `await`.
- `initStorage()` runs in `src/app/main.tsx` before the first render: opens IndexedDB, creates
  default settings, applies the interface language. If storage is unavailable the app still
  starts; `useStorageStatus()` says why and services throw `StorageUnavailableError`.
- Tests swap the database, clock, content and scheduler with `configureServices()`.
