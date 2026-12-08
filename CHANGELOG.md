# Changelog

## Unreleased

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
