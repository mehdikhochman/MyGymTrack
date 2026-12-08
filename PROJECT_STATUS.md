# Project status

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Foundation, onboarding, library, templates, logging, rest timer, history | Done |
| 2 | Progress dashboard, exercise pages, PRs, muscle volume, consistency, goals | In progress |
| 3 | Cardio, body metrics, progress photos, unified history | Not started |
| 4 | Schedule, Home command center, suggestions, plateaus, recovery, insights | Not started |
| 5 | Offline polish, backup/restore, CSV, data management, tests, docs | Not started |

## Checks (Phase 1)

- `npm run typecheck` — clean
- `npm run lint` — clean
- `npm test` — 27 unit tests passing
- `npm run test:e2e` — workout flow passing (create workout, log, reload restore, finish, edit in history, prefill next session)
- `npm run build` — all routes static

## Known limitations

- Rest timer alerts only fire while the app is open; browsers may suspend background pages.
- Routes from later phases are linked from the service worker precache list and return 404 until built.
