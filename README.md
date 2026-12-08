# Progress

**Make progress visible.** Progress is a local-first, installable workout and progress tracker. It answers three questions quickly:

1. What should I train today?
2. Am I improving?
3. What should I aim for next?

No account, no server, no tracking. Everything lives in your browser's IndexedDB and works offline. You can export a full backup at any time.

## Features

- **Workout logging** — templates, Heavy / Medium / Light sessions, prefill from the last comparable session, warm-up and working sets, RIR, notes, steppers, one-tap set completion with undo, autosave and restore, rest timer that survives reloads.
- **Exercise library** — about 100 built-in exercises (EN/FR), custom exercises, archive, search and filters. Weight conventions (plates only, per side, per dumbbell…) keep histories comparable.
- **Progress** — strength charts, estimated 1RM (Epley), personal records, weekly sets per muscle against targets, summaries, consistency heatmap and streak, goals.
- **Cardio, body metrics and photos** — runs and rides with pace and speed, body measurements, private progress photos stored on device.
- **Planning and insights** — weekly schedule, progressive overload suggestions, cautious plateau detection, recovery reminders.
- **Your data** — JSON backup and restore (photos included), CSV export, storage overview.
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
| `npm run test:e2e` | End-to-end tests (Playwright, builds must exist: run `npm run build` first) |
| `npm run icons` | Regenerate PNG app icons from the SVG logo |

Playwright uses its bundled Chromium. To point it at another binary, set `PW_CHROMIUM_PATH`.

## Deploying

The app is a static Next.js build with no server code or environment variables. On Vercel (free tier), import the repository and keep the defaults: framework Next.js, build `npm run build`.

## Privacy

Data never leaves the device unless you export it. There is no analytics and no external API. Clearing the browser's site data deletes everything, so keep a backup (Profile → Data).

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md) — structure, data model, decisions
- [PROJECT_STATUS.md](PROJECT_STATUS.md) — what is done, known limitations
- [CHANGELOG.md](CHANGELOG.md)
