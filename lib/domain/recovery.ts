import type { Muscle, SessionExercise, SetLog } from '@/lib/db/types';
import { countable } from './calc';

// Informational only: which muscle groups (as primary muscle) got working sets in the last 48 hours,
// based on the real completion timestamps. It never claims a muscle is unrecovered or that training is unsafe.

export const RECOVERY_WINDOW_HOURS = 48;
export const MIN_SETS_FOR_REMINDER = 2;

export function recentlyTrained(entries: { ex: SessionExercise; set: SetLog }[], now = new Date()) {
  const byMuscle = new Map<Muscle, { sets: number; lastAt: number }>();
  const cutoff = now.getTime() - RECOVERY_WINDOW_HOURS * 3_600_000;
  for (const { ex, set } of entries) {
    if (!countable(set) || !set.completedAt) continue;
    const t = Date.parse(set.completedAt);
    if (t < cutoff || t > now.getTime()) continue;
    const cur = byMuscle.get(ex.primaryMuscle) ?? { sets: 0, lastAt: 0 };
    byMuscle.set(ex.primaryMuscle, { sets: cur.sets + 1, lastAt: Math.max(cur.lastAt, t) });
  }
  return [...byMuscle.entries()]
    .filter(([, v]) => v.sets >= MIN_SETS_FOR_REMINDER)
    .map(([muscle, v]) => ({ muscle, sets: v.sets, hoursAgo: Math.round((now.getTime() - v.lastAt) / 3_600_000) }))
    .sort((a, b) => a.hoursAgo - b.hoursAgo);
}
