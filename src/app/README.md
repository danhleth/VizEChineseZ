# src/app — entry, router, shell

Owner: setup (T001–T006); the designer edits `Shell.tsx` / `SessionLayout.tsx` (T008) and the
PWA engineer adds `pwa.ts` (T054). Feature engineers do not edit files here.

- `router.tsx` — the single route table. Each route lazy-loads a named export from
  `src/features/<feature>/index.tsx` (its own chunk); keep the export names.
- `paths.ts` — URL patterns and link builders (`to.lesson(id)`, `to.character('你')`, …).
- `NotFoundScreen.tsx` — render it from a screen when its `:id` param is unknown.
