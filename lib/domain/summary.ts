import type { CardioLog, Session, SetLog } from '@/lib/db/types';
import { sessionTotals } from './calc';
import { addDays, dayKey, startOfMonth, startOfWeek } from './dates';

// Weekly and monthly summaries, and the comparison with the previous period.

export type Period = 'week' | 'month';

/** [from, to) of the current period shifted by `offset` periods (−1 = previous). */
export function periodBounds(period: Period, now = new Date(), offset = 0) {
  if (period === 'week') {
    const from = addDays(startOfWeek(now), offset * 7);
    return { from, to: addDays(from, 7) };
  }
  const m = startOfMonth(now);
  const from = new Date(m.getFullYear(), m.getMonth() + offset, 1);
  return { from, to: new Date(from.getFullYear(), from.getMonth() + 1, 1) };
}

export type PeriodTotals = {
  workouts: number;
  workingSets: number;
  totalReps: number;
  volume: number;
  durationSec: number;
  activeDays: number;
  run: { count: number; distanceKm: number; durationSec: number };
  ride: { count: number; distanceKm: number; durationSec: number };
};

export function periodTotals(
  sessions: Session[], setsBySession: Map<string, SetLog[]>, cardio: CardioLog[], from: Date, to: Date,
): PeriodTotals {
  const inside = (iso: string) => { const t = Date.parse(iso); return t >= from.getTime() && t < to.getTime(); };
  const days = new Set<string>();
  const out: PeriodTotals = {
    workouts: 0, workingSets: 0, totalReps: 0, volume: 0, durationSec: 0, activeDays: 0,
    run: { count: 0, distanceKm: 0, durationSec: 0 }, ride: { count: 0, distanceKm: 0, durationSec: 0 },
  };
  for (const s of sessions) {
    if (s.status !== 'completed' || !inside(s.startedAt)) continue;
    const tot = sessionTotals(s, setsBySession.get(s.id) ?? []);
    out.workouts++;
    out.workingSets += tot.workingSets;
    out.totalReps += tot.totalReps;
    out.volume += tot.volume;
    out.durationSec += tot.durationSec ?? 0;
    days.add(dayKey(s.startedAt));
  }
  for (const c of cardio) {
    if (!inside(c.date)) continue;
    const bucket = out[c.activity];
    bucket.count++;
    bucket.distanceKm += c.distanceKm;
    bucket.durationSec += c.durationSec;
    days.add(dayKey(c.date));
  }
  out.activeDays = days.size;
  return out;
}

/**
 * The previous period cut at the same elapsed point (Monday to Wednesday vs Monday to Wednesday),
 * so an unfinished week is never compared with a full one.
 */
export function previousToDate(period: Period, now = new Date()) {
  const cur = periodBounds(period, now);
  const prev = periodBounds(period, now, -1);
  const elapsed = now.getTime() - cur.from.getTime();
  return { from: prev.from, to: new Date(Math.min(prev.to.getTime(), prev.from.getTime() + elapsed)) };
}

/** Relative change in percent; null when there is nothing to compare with. */
export function change(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

/** Number of activities per local day (heatmap). */
export function activityByDay(dates: string[]) {
  const m = new Map<string, number>();
  for (const iso of dates) { const k = dayKey(iso); m.set(k, (m.get(k) ?? 0) + 1); }
  return m;
}

/** Weeks (Monday dates) covering the last `weeks` weeks up to now, oldest first. */
export function lastWeeks(weeks: number, now = new Date()) {
  const start = startOfWeek(now);
  return Array.from({ length: weeks }, (_, i) => addDays(start, (i - weeks + 1) * 7));
}

/** Count per week (Monday key) for the given dates. */
export function perWeek(dates: string[]) {
  const m = new Map<string, number>();
  for (const iso of dates) { const k = dayKey(startOfWeek(new Date(iso))); m.set(k, (m.get(k) ?? 0) + 1); }
  return m;
}
