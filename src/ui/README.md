# src/ui — design system (owner: UI engineer, Track A, T007–T011)

Spec: `specs/001-beginner-hsk1-app/design/design.md`. Import everything from `@/ui` (`index.ts`).
Browse every component in every state, with usage snippets, at **`/dev/gallery`** (dev builds).

- `styles.css` — global entry (imported by `src/app/main.tsx`): Andika + Charis SIL from
  `@fontsource`, then `tokens.css` (copied unchanged from the design), then `base.css`.
- `layout/` — `AppShell` + `PrimaryNav` (bottom bar < 840 px, side rail ≥ 840 px), `SessionFrame`
  (full-screen flows), `Page` / `PageHeader` / `DateHeading` / `SectionTitle`.
- `components/` — generic: Button, ButtonLink, IconButton, Card, ProgressBar, StepProgress,
  StatTile, Dialog, Toast, SearchField, FilterChip, ListRow, RowList, Toggle, SegmentedControl,
  Stepper, Slider, SettingRow, EmptyState, Badge, StatusSquare, Icon.
- `learning/` — TianzigeCell, WordCells, Hanzi, PinyinText, GlossBlock, AudioButton, WordCard,
  ExampleBlock, CharacterLink, WordRow, QuizOption(s), AnswerFeedback, ReviewCard, GradeButtons,
  RevealButton, ToneShape, ToneRow, Seal, StreakBadge, SoundGrid, ProgressSheet, DailyMeter,
  MiniWordStrip, WriterFrame and friends.
- `types.ts` — structural prop types mirroring data-model.md (a content `Word` fits `WordLike`).

Rules: components are presentational (no database/settings/content reads); no hard-coded
English (shared strings live in the `ui.*` keys of `src/i18n/locales/*/common.json`); styling is
plain CSS modules on the design tokens; put `lang="zh-Hans"` only on elements holding hanzi.
