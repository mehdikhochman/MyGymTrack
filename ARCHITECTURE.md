# Architecture

## Overview

Progress is a client-only Next.js (App Router) application. Every page is prerendered as static HTML and hydrates into a React app that reads and writes IndexedDB through Dexie. There is no backend.

```
app/            Routes (thin pages; each is a client component)
components/     UI: app shell, design-system primitives, feature components
lib/db/         Schema (Zod), Dexie database + migrations, repository abstraction
lib/data/       Use cases: workouts, templates, exercises, prefs, seed and sample data, import/export
lib/domain/     Pure functions: units, dates, calculations, PRs, muscles, streaks, cardio, suggestions…
lib/i18n/       Typed EN/FR dictionaries, locale formatting
public/sw.js    Service worker (offline)
tests/unit      Vitest, run against fake-indexeddb
tests/e2e       Playwright, mobile viewport, against the production build
```

## Layers

1. **Domain (`lib/domain`)** — pure, deterministic, framework-free. All calculations are here and unit-tested: unit conversion, Epley e1RM, volume, PR detection, muscle set counts, streaks, pace/speed, overload suggestions, plateau and recovery rules.
2. **Data (`lib/data`)** — use cases that combine repositories and domain logic (start a session, complete a set, compute exercise history…). UI never talks to Dexie tables directly except through hooks in `lib/hooks.ts`.
3. **Storage (`lib/db`)** — `DataStore` is a set of `Repo<T>` interfaces (get, all, put, bulkPut, delete, where…) plus `transaction`. `createDexieStore()` implements it on IndexedDB. A future Supabase implementation can implement the same interface; record IDs are UUIDs and timestamps are ISO strings so records can sync later.

## Data model

All records are validated by Zod schemas in `lib/db/types.ts` (also used to validate imports).

- **Canonical units**: kg, km, cm, seconds. Conversion happens only at display/input time (`lib/domain/units.ts`) with exact factors. Weights are compared at 0.01 kg precision so a value entered in lb and read back never creates a false record.
- **Sessions** keep a snapshot of each exercise (name, muscles, convention, rep range). Editing or archiving an exercise or template never rewrites history.
- **Sets** are stored in their own table (indexed by session, exercise, completion time).
- **Comparable history**: performances are grouped by `exerciseId + weight convention + custom label`. Plates-only leg press and total-weight leg press are separate histories. Session type (Heavy/Medium/Light) is a filter on top.
- **Personal records** are derived from history on demand, never stored, so editing or deleting a session recalculates them automatically. The first comparable session is a baseline, not a PR.

### Schema versions

`lib/db/schema.ts` declares each IndexedDB version. Published versions are never edited; a new version adds an `upgrade()` that migrates existing data. `tests/unit/migrations.test.ts` opens a v1 database with data and checks the upgrade.

## State and rendering

- Live data comes from `useLiveQuery` hooks, so every screen updates after any write.
- `AppProvider` loads preferences, applies theme and language, and exposes `t` (translate), `tp` (plural), `f` (locale + unit formatting) and toasts.
- The active session autosaves every change to IndexedDB; the rest timer is stored as timestamps in `localStorage`, so reloading or reopening the app restores both.

## Offline

`public/sw.js` precaches app routes and the static assets they reference. Navigations are network-first with cache fallback; static assets are cache-first. A new version waits until the user taps "Update"; data in IndexedDB is never touched by updates.

## Internationalisation

`lib/i18n/en.ts` is the source dictionary; `fr.ts` must match its shape (checked by TypeScript). Built-in exercises carry both names. Dates and numbers use `Intl` with the selected language.

## Decisions

- **Client-only, static export-friendly**: free hosting, instant loads, works offline, nothing to secure server-side.
- **Dexie over raw IndexedDB**: versioned migrations, transactions, live queries.
- **Derived PRs and statistics**: one source of truth (sets), no stale aggregates after edits.
- **No inferred cardio splits**: a run's best 5 km is only known when the user logs a 5 km run.
