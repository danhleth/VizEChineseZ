# Contract: Progress Backup File (export / import)

The only interface through which learner data leaves or enters the device (FR-026, SC-008).

## File

- Name: `echinesez-backup-YYYY-MM-DD.json`
- Encoding: UTF-8 JSON, one object
- Produced by Settings → Export; consumed by Settings → Import

## Shape

```json
{
  "format": "echinesez-backup",
  "formatVersion": 1,
  "exportedAt": "2026-12-22T09:30:00.000Z",
  "appVersion": "1.0.0",
  "contentVersion": "2026.12.22-1",
  "data": {
    "settings": {},
    "meta": {},
    "cards": [],
    "reviewLogs": [],
    "lessonProgress": [],
    "characterPractice": [],
    "drillResults": [],
    "dayActivity": []
  }
}
```

Each array holds the corresponding learner-state records exactly as defined in
[data-model.md](../data-model.md); timestamps are ISO-8601 strings.

## Versions and optional fields

- `formatVersion` changes only when a file of the old version cannot be read as the new one by
  defaults alone (a field renamed, removed, or changed in meaning). Such changes add a forward
  migration (import rule 2).
- A field **added** later is optional in a file and takes its default when absent; adding one
  does not change `formatVersion`. An older app reading a newer file ignores fields it does not
  know.
- Optional fields so far (format version 1):

  | Field | Added | When absent |
  |---|---|---|
  | `data.settings.dailyStudyMinutes` (`15`, `20` or `30`) | 2026-12-23 | `15` |

  Any other value is rejected like any invalid record (import rule 1).

## Export guarantees

- Contains every learner-state record; nothing else (no content, no device identifiers).
- Exporting never modifies learner state other than `meta.lastExportAt`.

## Import rules

1. Reject, changing nothing, when: the file is not JSON; `format` is not `echinesez-backup`;
   `formatVersion` is greater than the app supports; or any record fails schema validation.
   The learner sees which of these happened.
2. A lower `formatVersion` is migrated forward before validation.
3. If learner state already exists, the learner must confirm that import **replaces** it.
4. The replacement happens in a single transaction: all tables are cleared and rewritten, or
   nothing changes.
5. Records referring to content ids that no longer exist are dropped and counted; the count is
   shown after import. This is not an error.
6. After a successful import the app reloads its state; Today reflects the imported schedule.

## Round-trip requirement

Export → clear all site data → import MUST restore settings, lesson completion, every card's
schedule, review history, streak and statistics exactly (SC-008). Covered by a unit test on the
codec and an end-to-end test.
