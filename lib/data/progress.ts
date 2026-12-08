import type { BodyMetric, CardioLog, SessionType, Tracking } from '@/lib/db/types';
import type { ExercisePerformance } from '@/lib/domain/calc';
import type { GoalContext } from '@/lib/domain/goals';
import { detectRecords, type PR } from '@/lib/domain/records';
import { byComparable, type ComparableHistory, type Training } from './training';

// Read models for the Progress screens, built from the in-memory training history.

export type Metric = 'e1rm' | 'weight' | 'volume' | 'reps' | 'duration';

/** Metrics that make sense for a tracking type, the first one being the headline. */
export function metricsFor(tracking: Tracking): Metric[] {
  switch (tracking) {
    case 'weight_reps': return ['e1rm', 'weight', 'volume', 'reps'];
    case 'bodyweight': return ['reps', 'weight'];
    case 'assisted': return ['weight', 'reps'];
    case 'reps_only': return ['reps'];
    case 'duration': return ['duration'];
  }
}

/** Value of a metric for one session. `atWeight` (0.01 kg key) narrows reps to one weight. */
export function metricValue(p: ExercisePerformance, metric: Metric, atWeight?: number): number | null {
  switch (metric) {
    case 'e1rm': return p.bestE1RM;
    case 'weight': return p.topWeight;
    case 'volume': return p.volume > 0 ? p.volume : null;
    case 'reps': return atWeight !== undefined ? p.repsAtWeight.get(atWeight) ?? null : p.maxReps || null;
    case 'duration': return p.maxDuration || null;
  }
}

/** Assistance weight goes down as you get stronger. */
export const lowerIsBetterMetric = (metric: Metric, tracking: Tracking) => metric === 'weight' && tracking === 'assisted';

export type ExerciseTrend = {
  history: ComparableHistory;
  perfs: ExercisePerformance[]; // in range, oldest first
  metric: Metric;
  first: number | null;
  last: number | null;
  change: number | null; // percent, positive = better
  lastDate: string;
};

export function headlineMetric(h: ComparableHistory): Metric {
  const m = metricsFor(h.ex.tracking)[0];
  // e1RM needs sets of 1-10 reps: fall back to top weight when there are none.
  if (m === 'e1rm' && h.perfs.every((p) => p.bestE1RM === null)) return 'weight';
  return m;
}

export function exerciseTrends(histories: Iterable<ComparableHistory>, from: Date | null, type?: SessionType): ExerciseTrend[] {
  const out: ExerciseTrend[] = [];
  for (const h of histories) {
    const perfs = h.perfs.filter((p) => p.sets.length && (!from || Date.parse(p.date) >= from.getTime()) && (!type || p.type === type));
    if (!perfs.length) continue;
    const metric = headlineMetric(h);
    const values = perfs.map((p) => metricValue(p, metric)).filter((v): v is number => v !== null);
    const first = values[0] ?? null, last = values.at(-1) ?? null;
    let change: number | null = null;
    if (values.length > 1 && first) {
      change = ((last! - first) / first) * 100;
      if (lowerIsBetterMetric(metric, h.ex.tracking)) change = -change;
    }
    out.push({ history: h, perfs, metric, first, last, change, lastDate: perfs.at(-1)!.date });
  }
  return out.sort((a, b) => b.lastDate.localeCompare(a.lastDate));
}

export type RecordItem = { pr: PR; history: ComparableHistory };

/** Every record (overall scope) across all exercises, newest first, optionally since a date. */
export function allRecords(histories: Iterable<ComparableHistory>, from: Date | null = null): RecordItem[] {
  const out: RecordItem[] = [];
  for (const h of histories) {
    for (const pr of detectRecords(h.perfs, h.ex.tracking).prs) {
      if (pr.scope !== 'overall') continue;
      if (from && Date.parse(pr.date) < from.getTime()) continue;
      out.push({ pr, history: h });
    }
  }
  return out.sort((a, b) => b.pr.date.localeCompare(a.pr.date));
}

export function goalContext(t: Training, cardio: CardioLog[], body: BodyMetric[], weeklyTarget: number, now = new Date()): GoalContext {
  const histories = [...byComparable(t).values()];
  return {
    strength: (exerciseId, convention) =>
      histories.filter((h) => h.exerciseId === exerciseId && (!convention || h.ex.convention === convention)).flatMap((h) => h.perfs),
    workoutDates: t.sessions.filter((s) => s.status === 'completed').map((s) => s.startedAt),
    cardio,
    body,
    weeklyTarget,
    now,
  };
}
