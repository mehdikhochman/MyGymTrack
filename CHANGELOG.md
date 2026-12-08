# Changelog

## Unreleased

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
