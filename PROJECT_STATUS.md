# Project status

Version 1.0.0. All five phases of the V1 plan are done.

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Foundation, onboarding, library, templates, logging, rest timer, history | Done |
| 2 | Progress dashboard, exercise pages, PRs, muscle volume, consistency, goals | Done |
| 3 | Cardio, body metrics, progress photos, unified history | Done |
| 4 | Schedule, Home command center, suggestions, plateaus, recovery, insights | Done |
| 5 | Offline polish, backup/restore, CSV, data management, install, accessibility, tests, docs | Done |

## Checks (latest: Phase 5)

- `npm run typecheck`: clean
- `npm run lint`: clean
- `npm test`: 94 unit tests passing (units, calculations, workouts, migrations, records, muscle totals, streaks, summaries, goals, cardio, body trends, storage, suggestions, plateaus, recovery, schedule, insights, backup round-trip and validation, merge without duplicates, transactional restore, CSV escaping/parsing/import, sample data)
- `npm run test:e2e`: 11 tests: workout logging and reload; progress and goals; cardio and body metrics; photos; schedule skip/restore; backup → delete all → restore and merge; CSV import with duplicates; French onboarding, language/theme/unit switching and custom exercise; offline logging with reload; axe WCAG 2.1 A/AA audit of 16 screens in light and dark
- `npm run build`: all routes prerendered as static pages

## Known limitations

- Rest timer alerts only fire while the app is open; browsers may suspend background pages and there is no push notification.
- Data lives in one browser on one device. Moving to another device means exporting a backup and restoring it there (no sync in V1).
- Browsers can evict site data when storage is very low unless protected storage is granted; regular backups are the safeguard.
- iOS installs from Safari only, through Share → Add to Home Screen (no install prompt API).
- CSV import recreates workouts from `sets.csv`; template structure and rep ranges are not part of the CSV format (use the JSON backup for a full copy).
- Demo data covers a leg-focused programme only.

## Possible next steps (V2)

- Optional account and cloud sync (Supabase) behind the existing repository interface.
- Background rest-timer notifications.
- Charts export as images, more goal types.
