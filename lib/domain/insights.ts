import type { Muscle, SessionType } from '@/lib/db/types';
import type { PR } from './records';
import { weekday } from './dates';

// Deterministic insights: plain rules over the user's own data, ranked by priority. No AI, no guessing.
// Each insight has a stable id (so it can be dismissed) and parameters filled in by the UI's translations.

export type Insight =
  | { id: string; kind: 'records_week'; priority: number; count: number }
  | { id: string; kind: 'target_met'; priority: number; streak: number }
  | { id: string; kind: 'streak_at_risk'; priority: number; remaining: number; streak: number }
  | { id: string; kind: 'plateau'; priority: number; exerciseKey: string; exerciseName: string; type: SessionType; sessions: number }
  | { id: string; kind: 'muscle_low'; priority: number; muscle: Muscle; sets: number; min: number }
  | { id: string; kind: 'first_steps'; priority: number };

export type InsightInput = {
  now: Date;
  weekKey: string; // Monday of the current week, used in ids so weekly insights reset
  workoutsTotal: number;
  thisWeek: number;
  weeklyTarget: number;
  streak: { current: number; metThisWeek: boolean };
  prsThisWeek: PR[];
  plateaus: { key: string; name: string; type: SessionType; sessions: number; last: string }[];
  muscles: { muscle: Muscle; total: number; min: number }[];
};

export function buildInsights(i: InsightInput): Insight[] {
  const out: Insight[] = [];
  const day = weekday(i.now); // 0 = Monday … 6 = Sunday
  if (i.workoutsTotal === 0) return [{ id: 'first_steps', kind: 'first_steps', priority: 1 }];

  if (i.prsThisWeek.length > 0) out.push({ id: `records:${i.weekKey}:${i.prsThisWeek.length}`, kind: 'records_week', priority: 80, count: i.prsThisWeek.length });

  if (i.streak.metThisWeek) {
    out.push({ id: `target:${i.weekKey}`, kind: 'target_met', priority: 60, streak: i.streak.current });
  } else {
    const remaining = i.weeklyTarget - i.thisWeek;
    const daysLeft = 7 - day; // including today
    // Only from Friday, and only while it is still achievable: a nudge, not a reproach.
    if (day >= 4 && remaining > 0 && remaining <= daysLeft && i.streak.current > 0) {
      out.push({ id: `risk:${i.weekKey}`, kind: 'streak_at_risk', priority: 70, remaining, streak: i.streak.current });
    }
  }

  // Most recent plateau first; one at a time is enough.
  const plateau = [...i.plateaus].sort((a, b) => b.last.localeCompare(a.last))[0];
  if (plateau) {
    out.push({ id: `plateau:${plateau.key}:${plateau.type}:${plateau.last.slice(0, 10)}`, kind: 'plateau', priority: 50, exerciseKey: plateau.key, exerciseName: plateau.name, type: plateau.type, sessions: plateau.sessions });
  }

  // Muscle groups trained this week but well below target, from Thursday on (earlier in the week everything is "low").
  if (day >= 3) {
    const low = i.muscles.filter((m) => m.min > 0 && m.total > 0 && m.total < m.min / 2).sort((a, b) => a.total / a.min - b.total / b.min)[0];
    if (low) out.push({ id: `muscle:${i.weekKey}:${low.muscle}`, kind: 'muscle_low', priority: 40, muscle: low.muscle, sets: low.total, min: low.min });
  }

  return out.sort((a, b) => b.priority - a.priority);
}
