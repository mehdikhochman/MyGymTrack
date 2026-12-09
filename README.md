# Progress

**Make progress visible.** Progress is a local-first, installable workout and progress tracker. It answers three questions quickly:

1. What should I train today?
2. Am I improving?
3. What should I aim for next?

No account, no server, no tracking. Everything lives in your browser's IndexedDB and works offline. You can export a full backup at any time.

## Features

- **Workout logging** — templates, Heavy / Medium / Light sessions, prefill from the last comparable session, warm-up, working and drop sets (a drop set counts as one set), RIR, notes, steppers, one-tap set completion with undo, autosave and restore, rest timer that survives reloads.
- **Exercise library** — about 100 built-in exercises (EN/FR), custom exercises, archive, search and filters. Weight conventions (plates only, per side, per dumbbell…) keep histories comparable.
- **Progress** — strength charts, estimated 1RM (Epley), personal records, weekly sets per muscle against targets, summaries, consistency heatmap and streak, goals.
- **Cardio, body metrics and photos** — runs and rides with pace and speed, body measurements, private progress photos stored on device.
- **Planning and insights** — ready-made plan (legs: size + athletic, 6 + 1 weeks) with week-by-week effort rules, weekly schedule, progressive overload suggestions, cautious plateau detection, recovery reminders.
- **Your data** — versioned JSON backup and restore (photos included, merge or replace, validated and transactional), CSV export (ZIP, spreadsheet-safe, UTF-8) and import with duplicate detection, storage overview, protected storage, sample data, reset.
- **Installable and offline** — PWA with install instructions, offline app shell, update banner that never touches your data.
- English and French, kg/lb, km/mi, cm/in, light and dark themes.

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build (static pages) |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, strict |
| `npm test` | Unit tests (Vitest + fake IndexedDB) |
| `npm run test:e2e` | End-to-end tests (Playwright, mobile viewport, against the production build: run `npm run build` first) |
| `npm run check` | Typecheck, lint, unit tests and build in one go |
| `npm run test:all` | Unit tests, build, then end-to-end tests (including accessibility and offline checks) |
| `npm run icons` | Regenerate PNG app icons from the SVG logo |

Playwright uses its bundled Chromium. To point it at another binary, set `PW_CHROMIUM_PATH`.

## Deploying

The app is a static Next.js build with no server code, database or environment variables.

1. Push the repository to GitHub.
2. On Vercel (Hobby, free), choose **Add New → Project**, import the repository and keep the defaults (framework Next.js, build `npm run build`, output detected automatically).
3. Every push to the production branch deploys a new version. The version (package version + commit) names the offline cache, so installed apps pick up the update and show an "Update" banner; IndexedDB data is untouched.

Security headers and the `no-cache` rule for `/sw.js` are set in `next.config.ts`.

## Privacy

Data never leaves the device unless you export it. There is no analytics and no external API. Clearing the browser's site data deletes everything, so keep a backup (Profile → Data & privacy). Photos are resized and stripped of location and camera metadata before being stored.

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md) — structure, data model, decisions
- [PROJECT_STATUS.md](PROJECT_STATUS.md) — what is done, known limitations
- [CHANGELOG.md](CHANGELOG.md)
