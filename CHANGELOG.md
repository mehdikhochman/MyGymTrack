# Changelog

## Unreleased

### Phase 2 — Progress and performance

- Progress dashboard: this week / this month with a fair comparison (same elapsed point of the previous period), workouts per week, strength trends, recent records, weekly sets per muscle against editable targets, consistency heatmap and week streak, active goals. Period filter: 7 days to all time.
- Exercise progress page: estimated 1RM, top weight, volume and reps-at-weight charts, filters by session type and period, best performances, best reps per weight, record timeline, session history. Weight conventions stay separate, with links between them.
- Personal records are derived from history (edits recalculate them); record badges in history.
- Goals: strength, weekly workouts, week streak, running/cycling distance, pace, body weight and measurements. Progress comes from logged data; one-off goals complete themselves with a short celebration.
- Muscle targets page with secondary-muscle counting (0 or ½ set).
- Charts load on demand and include a screen-reader data table.

### Phase 1 — Foundation and workout logging

- Rebuilt the app from scratch as **Progress**, a local-first PWA (Next.js, TypeScript strict, Tailwind, Dexie, Zod).
- Versioned IndexedDB schema with migrations and a repository abstraction.
- Mobile bottom navigation and desktop sidebar, light/dark/system theme, EN/FR with device detection.
- Onboarding: language, weight unit, weekly target, start empty or with sample data.
- Exercise library with ~100 built-in exercises, search, filters, custom exercises, archive.
- Workout templates: create, edit, reorder, duplicate, archive. Default "Leg Day" template.
- Active logging: Heavy/Medium/Light, prefill from the last comparable session, warm-up sets, RIR, notes, steppers, complete/undo, reorder/replace/add/skip exercises, autosave and restore.
- Weight conventions with separate comparable histories.
- Timestamp-based rest timer with pause, skip, +15 s/+30 s, sound and vibration.
- Workout summary, history with filters, session detail, edit, duplicate, delete.
