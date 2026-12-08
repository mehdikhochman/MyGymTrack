# Project status

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Foundation, onboarding, library, templates, logging, rest timer, history | Done |
| 2 | Progress dashboard, exercise pages, PRs, muscle volume, consistency, goals | Done |
| 3 | Cardio, body metrics, progress photos, unified history | Done |
| 4 | Schedule, Home command center, suggestions, plateaus, recovery, insights | Done |
| 5 | Offline polish, backup/restore, CSV, data management, tests, docs | In progress |

## Checks (latest: Phase 4)

- `npm run typecheck` — clean
- `npm run lint` — clean
- `npm test` — 83 unit tests passing (units, calculations, workouts, migrations, records, muscle totals, streaks, summaries, goals, pace/speed, cardio totals and records, body trends, storage, suggestions, plateaus, recovery, schedule overrides, insights)
- `npm run test:e2e` — workout flow; progress dashboard, exercise page and goal creation; cardio logging and editing; body metrics and photo upload; schedule, skip and restore from Home
- `npm run build` — all routes static

## Known limitations

- Rest timer alerts only fire while the app is open; browsers may suspend background pages.
- Routes from later phases are linked from the service worker precache list and return 404 until built.
