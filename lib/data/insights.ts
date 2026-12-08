import type { CardioLog, Preferences } from '@/lib/db/types';
import { addDays, dayKey, startOfWeek } from '@/lib/domain/dates';
import { buildInsights } from '@/lib/domain/insights';
import { muscleSets } from '@/lib/domain/muscles';
import { detectPlateau } from '@/lib/domain/plateau';
import { recentlyTrained } from '@/lib/domain/recovery';
import { weeklyStreak } from '@/lib/domain/streak';
import { MUSCLES } from '@/lib/db/types';
import { allRecords } from './progress';
import { byComparable, setEntries, type ComparableHistory, type Training } from './training';

/** Possible plateaus on exercises trained in the last 30 days (latest session type of each). */
export function plateaus(histories: ComparableHistory[], now = new Date()) {
  const recent = now.getTime() - 30 * 86_400_000;
  return histories.flatMap((h) => {
    const last = h.perfs.at(-1);
    if (!last || Date.parse(last.date) < recent) return [];
    const p = detectPlateau(h.perfs, last.type, h.ex.tracking);
    return p ? [{ key: h.key, history: h, type: p.type, sessions: p.sessions, last: p.last }] : [];
  });
}

export function homeInsights(t: Training, cardio: CardioLog[], prefs: Preferences, nameOf: (h: ComparableHistory) => string, now = new Date()) {
  const histories = [...byComparable(t).values()];
  const monday = startOfWeek(now);
  const workouts = t.sessions.filter((s) => s.status === 'completed');
  const activity = [...workouts.map((s) => s.startedAt), ...cardio.map((c) => c.date)];
  const streak = weeklyStreak(activity, prefs.weeklyTarget, now);
  const week = muscleSets(setEntries(t, monday, addDays(monday, 7)), prefs.secondaryWeight);
  const prsThisWeek = allRecords(histories, monday).map((r) => r.pr);
  const found = plateaus(histories, now);
  const insights = buildInsights({
    now,
    weekKey: dayKey(monday),
    workoutsTotal: workouts.length,
    thisWeek: streak.thisWeek,
    weeklyTarget: prefs.weeklyTarget,
    streak,
    prsThisWeek,
    plateaus: found.map((p) => ({ key: p.key, name: nameOf(p.history), type: p.type, sessions: p.sessions, last: p.last })),
    muscles: MUSCLES.map((m) => ({ muscle: m, total: week[m].total, min: prefs.muscleTargets[m]?.min ?? 0 })),
  });
  const recovery = prefs.recoveryReminders ? recentlyTrained(setEntries(t, addDays(now, -3)), now) : [];
  const recentRecord = allRecords(histories, addDays(now, -14))[0] ?? null;
  return { insights, streak, recovery, recentRecord, plateaus: found };
}
