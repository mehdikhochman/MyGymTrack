# Changelog

## Unreleased

- **Drop sets** on every exercise (except timed ones): "Add drop set" adds a row marked **D**, 30% lighter than the last completed set and rounded down to a weight you can load, and stops the rest timer (and no rest starts before a drop set next time). A drop set counts as **one working set** in weekly volume and workout totals; it is ignored by progression suggestions and rep records. Next time it comes back after the normal sets (not in the easy week). CSV export writes `set_type` = `drop` and import reads it back. Plan notes on Friday's leg curl and leg extension now point to the button.
- Ready-made plan **Legs: size + athletic** (Train → Plans): Monday heavy, Wednesday moderate, Friday light, Saturday run; 6 weeks then 1 easy week; block 2 swaps four exercises. One tap creates the three workouts (with coaching notes), sets the week (other schedule entries are paused) and optionally the plan's weight steps. Home and the workout screen show "Week N of 7" and that week's effort rule; easy-week workouts start with half the sets at last time's weights, without load increases.
- New exercises: Box Jump, Broad Jump, Smith Machine Romanian Deadlift, Smith Machine Calf Raise. Jumps are not counted as hypertrophy volume.
- Exercise notes from a workout are shown during the session; workouts can remember their usual session type (preselected at start).
- Progression suggestions add weight once every set reaches the top of the range, including sets taken to failure; no suggestion for fixed-rep jumps.
- Addresses from the previous MyGymTrack app (`/seance`, `/progres`, `/reglages`, `/exercices`, `/login`…) redirect to the matching Progress screen instead of a 404.

## 1.0.0 — 2026-12-08

### Phase 5 — Offline, data portability and release

- Data & privacy screen: JSON backup (versioned, photos included) and restore with preview, merge or replace, validation and a single transaction; offer to back up the device before replacing; last backup date and reminder frequency.
- CSV export as a ZIP (workouts, sets, cardio, body metrics; UTF-8 with BOM, formula-safe) and CSV import (Progress files or the ZIP, edited copies, semicolon/decimal-comma files) with preview, duplicate detection and per-row validation.
- Storage usage and quota, record counts, photo size, protected (persistent) storage request, sample data add/remove, reset preferences, delete all data with typed confirmation, privacy explanations.
- Install page: one-tap install where the browser supports it, instructions for iOS, Android and desktop, offline readiness and update explanation. Offline status bar.
- Fixes: the first service-worker install no longer reloads the page (it could swallow a tap during onboarding); button text colours were overridden by an unlayered base rule (dark-mode primary buttons had light text on green); faint text now meets AA contrast; charts no longer contain focusable elements inside hidden regions; dialogs are labelled by their title; ambiguous "Workouts" labels split into saved and logged workouts.
- Tests: backup round-trip, merge without duplicates, invalid backups, failed restore leaves data untouched, CSV escaping/parsing/import, sample data span; end-to-end backup → delete → restore, CSV import, settings and exercise creation, offline logging, axe accessibility audit in light and dark.
- `npm run check` and `npm run test:all` scripts; deployment guide for Vercel.

### Phase 4 — Planning and coaching

- Weekly schedule (Monday to Sunday): workouts from a template or any workout, runs and rides, optional time, active toggle. Skip a planned day or move it to tomorrow from Home without changing the regular plan; restore at any time.
- Home command center: today's plan with start/log, skip, move and restore; this week against the target and week streak; one insight at a time; recovery reminder; latest record; two active goals; last session; backup reminder.
- Progression suggestions from the last comparable session (same exercise, weight convention and session type), using target reps and RIR, with configurable increments per equipment type. Suggestions are never applied automatically: accept, adjust, dismiss for this session, or turn off per exercise.
- Plateau detection: at least 3 comparable sessions of the same type with no improvement in estimated 1RM, top weight or reps; shown on the exercise page with cautious wording.
- Recovery reminders for muscle groups trained hard in the last 48 hours (dismissible, can be turned off).
- Deterministic insights: records this week, streak at risk, weekly target met, plateau, low-volume muscle, first steps.
- Coaching settings page; schedule and coaching linked from Profile.

### Phase 3 — Cardio, body metrics and photos

- Runs and rides: distance, duration (minutes, mm:ss or h:mm:ss), live pace and speed, elevation, effort, notes; edit and delete.
- Cardio progress: this week and month with aggregate pace (total time ÷ total distance), distance per week, pace or speed per activity, longest activity, best week and fastest around reference distances (similar distances only, no inferred splits). Running and cycling totals stay separate.
- Body metrics (optional): body weight, waist, hips, chest, left/right thigh, arm and calf, custom measurements; trend with 7-day rolling average and neutral wording.
- Progress photos stored as Blobs in IndexedDB, resized to 1600 px and re-encoded (location and camera metadata removed), pose categories, side-by-side comparison, storage usage and quota errors handled.
- Unified history of workouts, cardio, body entries and photos with filters and paging.
- Cardio summary on the Progress dashboard; run and ride shortcuts on Train.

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
