# tests/e2e — Playwright

`npm run test:e2e` builds, serves the production preview on port 4173 and runs every spec in
two projects: `phone` (390×844, touch) and `desktop` (1280×800), both Chromium.
One spec per user story: `us1-daily-loop.spec.ts` … `us5-settings-offline.spec.ts`.
`smoke.spec.ts` covers routing and navigation from setup (T006).
