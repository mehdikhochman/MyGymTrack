import type { CardioLog, Preferences, ScheduleEntry, Session } from '@/lib/db/types';
import { addDays, dayKey, fromDayKey, weekday } from './dates';

// Weekly schedule: recurring entries per weekday, plus one-off overrides (skip a day, move to another day).
// A planned item counts as done when a matching activity was logged that day.

export type Override = NonNullable<Preferences['overrides']>[number];
export type PlanStatus = 'planned' | 'done' | 'skipped';
export type PlanItem = { entry: ScheduleEntry; date: string; status: PlanStatus; movedFrom?: string };

/** What is planned on a local day (YYYY-MM-DD), in display order. */
export function planFor(
  day: string, entries: ScheduleEntry[], overrides: Override[], sessions: Session[], cardio: CardioLog[],
): PlanItem[] {
  const wd = weekday(fromDayKey(day));
  const active = entries.filter((e) => e.active);
  const movedAway = new Set(overrides.filter((o) => o.action === 'move' && o.date === day).map((o) => o.entryId));
  const skipped = new Set(overrides.filter((o) => o.action === 'skip' && o.date === day).map((o) => o.entryId));
  const regular = active.filter((e) => e.weekday === wd && !movedAway.has(e.id)).map((entry) => ({ entry, movedFrom: undefined as string | undefined }));
  const movedIn = overrides
    .filter((o) => o.action === 'move' && o.to === day)
    .flatMap((o) => { const entry = active.find((e) => e.id === o.entryId); return entry ? [{ entry, movedFrom: o.date }] : []; });

  const daySessions = sessions.filter((s) => s.status === 'completed' && dayKey(s.startedAt) === day);
  const dayCardio = cardio.filter((c) => dayKey(c.date) === day);
  const used = new Set<string>();
  const doneBy = (e: ScheduleEntry) => {
    if (e.kind === 'workout') {
      const s = daySessions.find((x) => !used.has(x.id) && (!e.templateId || x.templateId === e.templateId));
      if (s) { used.add(s.id); return true; }
    }
    if (e.kind === 'cardio') {
      const c = dayCardio.find((x) => !used.has(x.id) && (!e.activity || x.activity === e.activity));
      if (c) { used.add(c.id); return true; }
    }
    return false;
  };

  return [...regular, ...movedIn]
    .sort((a, b) => (a.entry.time ?? '99').localeCompare(b.entry.time ?? '99') || a.entry.order - b.entry.order)
    .map(({ entry, movedFrom }) => ({
      entry, date: day, movedFrom,
      status: entry.kind === 'rest' ? 'planned' : skipped.has(entry.id) ? 'skipped' : doneBy(entry) ? 'done' : 'planned',
    }));
}

/** A rest day: only rest entries (or nothing training-related) planned, with at least one rest entry. */
export const isRestDay = (items: PlanItem[]) => items.length > 0 && items.every((i) => i.entry.kind === 'rest');

/** Overrides to keep: drops entries older than two weeks so the list stays small. */
export function pruneOverrides(overrides: Override[], now = new Date()) {
  const cutoff = dayKey(addDays(now, -14));
  return overrides.filter((o) => (o.to ?? o.date) >= cutoff);
}

/** Planned training sessions (workouts + cardio) in the week of `monday`. */
export function plannedPerWeek(entries: ScheduleEntry[]) {
  return entries.filter((e) => e.active && e.kind !== 'rest').length;
}
