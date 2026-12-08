import type { Activity, CardioLog } from '@/lib/db/types';
import { startOfWeek, dayKey } from './dates';

// Cardio maths. Pace = duration / distance; speed = distance / hours. Invalid inputs give null, never NaN or Infinity.

export function pace(distanceKm: number, durationSec: number): number | null {
  return distanceKm > 0 && durationSec > 0 ? durationSec / distanceKm : null;
}

export function speed(distanceKm: number, durationSec: number): number | null {
  return distanceKm > 0 && durationSec > 0 ? distanceKm / (durationSec / 3600) : null;
}

/** Aggregate pace over several activities: total duration / total distance (not the mean of paces). */
export function aggregatePace(logs: Pick<CardioLog, 'distanceKm' | 'durationSec'>[]) {
  const d = logs.reduce((t, l) => t + l.distanceKm, 0);
  const s = logs.reduce((t, l) => t + l.durationSec, 0);
  return pace(d, s);
}

export function totals(logs: CardioLog[]) {
  return {
    count: logs.length,
    distanceKm: logs.reduce((t, l) => t + l.distanceKm, 0),
    durationSec: logs.reduce((t, l) => t + l.durationSec, 0),
    elevationM: logs.reduce((t, l) => t + (l.elevationM ?? 0), 0),
  };
}

/** Distance per week (Monday key), one activity type at a time. */
export function weeklyDistance(logs: CardioLog[], activity: Activity) {
  const m = new Map<string, number>();
  for (const l of logs) if (l.activity === activity) {
    const k = dayKey(startOfWeek(new Date(l.date)));
    m.set(k, (m.get(k) ?? 0) + l.distanceKm);
  }
  return m;
}

/**
 * Cardio records. "Fastest" only compares activities of similar distance (within 10 % of the reference),
 * because a fast short run is not better than a slower long one. No split times are inferred.
 */
export function cardioRecords(logs: CardioLog[], activity: Activity) {
  const list = logs.filter((l) => l.activity === activity && l.distanceKm > 0 && l.durationSec > 0);
  const longest = list.reduce<CardioLog | null>((b, l) => (!b || l.distanceKm > b.distanceKm ? l : b), null);
  const weeks = weeklyDistance(list, activity);
  let bestWeek: { week: string; km: number } | null = null;
  for (const [week, km] of weeks) if (!bestWeek || km > bestWeek.km) bestWeek = { week, km };
  return { longest, bestWeek };
}

/** Fastest activity among those within ±10 % of a reference distance. */
export function fastestAround(logs: CardioLog[], activity: Activity, distanceKm: number) {
  return logs
    .filter((l) => l.activity === activity && l.distanceKm >= distanceKm * 0.9 && l.distanceKm <= distanceKm * 1.1)
    .reduce<CardioLog | null>((b, l) => {
      const p = pace(l.distanceKm, l.durationSec);
      const bp = b ? pace(b.distanceKm, b.durationSec) : null;
      return p !== null && (bp === null || p < bp) ? l : b;
    }, null);
}
