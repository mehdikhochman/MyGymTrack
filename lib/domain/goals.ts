import type { BodyMetric, CardioLog, Goal, GoalType } from '@/lib/db/types';
import type { ExercisePerformance } from './calc';
import { addDays, startOfWeek } from './dates';
import { weeklyStreak } from './streak';

// Goals: the current value is always derived from logged data, so editing history updates progress.

export type GoalContext = {
  /** Comparable performances of an exercise (optionally one weight convention), any order. */
  strength: (exerciseId: string, convention?: Goal['convention']) => ExercisePerformance[];
  workoutDates: string[]; // completed workout start times
  cardio: CardioLog[];
  body: BodyMetric[];
  weeklyTarget: number;
  now: Date;
};

/** Goals that measure the current week and start again every Monday. */
export const isWeeklyGoal = (g: Pick<Goal, 'type' | 'scope'>) =>
  g.type === 'weekly_workouts' || ((g.type === 'run_distance' || g.type === 'ride_distance') && g.scope !== 'single');

/** Lower values are better for these goals when the target is below the start (pace, assisted, body weight loss…). */
export const lowerIsBetter = (g: Pick<Goal, 'startValue' | 'targetValue'>) => g.targetValue < g.startValue;

const max = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => typeof x === 'number');
  return v.length ? Math.max(...v) : null;
};

export function goalCurrent(goal: Goal, ctx: GoalContext): number | null {
  const weekFrom = startOfWeek(ctx.now).getTime();
  const weekTo = addDays(startOfWeek(ctx.now), 7).getTime();
  const thisWeek = (iso: string) => { const t = Date.parse(iso); return t >= weekFrom && t < weekTo; };
  switch (goal.type) {
    case 'weight': case 'reps': case 'e1rm': {
      if (!goal.exerciseId) return null;
      const perfs = ctx.strength(goal.exerciseId, goal.convention);
      if (!perfs.length) return null;
      if (goal.type === 'e1rm') return max(perfs.map((p) => p.bestE1RM));
      if (goal.type === 'weight') {
        const assisted = lowerIsBetter(goal);
        const ws = perfs.map((p) => p.topWeight).filter((w): w is number => w !== null);
        return ws.length ? (assisted ? Math.min(...ws) : Math.max(...ws)) : null;
      }
      // Reps at the goal weight or heavier (0.01 kg precision).
      const min = Math.round((goal.weightKg ?? 0) * 100);
      return max(perfs.flatMap((p) => [...p.repsAtWeight].filter(([w]) => w >= min).map(([, r]) => r)));
    }
    case 'weekly_workouts':
      return ctx.workoutDates.filter(thisWeek).length;
    case 'consistency':
      return weeklyStreak([...ctx.workoutDates, ...ctx.cardio.map((c) => c.date)], ctx.weeklyTarget, ctx.now).current;
    case 'run_distance': case 'ride_distance': {
      const activity = goal.type === 'run_distance' ? 'run' : 'ride';
      const logs = ctx.cardio.filter((c) => c.activity === activity);
      if (goal.scope === 'single') return max(logs.map((c) => c.distanceKm));
      return logs.filter((c) => thisWeek(c.date)).reduce((t, c) => t + c.distanceKm, 0);
    }
    case 'pace': {
      const runs = ctx.cardio.filter((c) => c.activity === 'run' && c.distanceKm >= (goal.minDistanceKm ?? 0) && c.paceSecPerKm);
      return runs.length ? Math.min(...runs.map((c) => c.paceSecPerKm!)) : null;
    }
    case 'bodyweight': case 'measurement': {
      const field = goal.type === 'bodyweight' ? 'weightKg' : goal.measurement;
      if (!field) return null;
      const latest = [...ctx.body].sort((a, b) => b.date.localeCompare(a.date)).find((b) => typeof b[field] === 'number');
      return latest ? (latest[field] as number) : null;
    }
  }
}

/** Share of the way from start to target, 0 to 1. */
export function goalProgress(goal: Pick<Goal, 'startValue' | 'targetValue'>, current: number | null) {
  if (current === null) return 0;
  const span = goal.targetValue - goal.startValue;
  if (span === 0) return current === goal.targetValue ? 1 : 0;
  return Math.min(1, Math.max(0, (current - goal.startValue) / span));
}

export function goalReached(goal: Pick<Goal, 'startValue' | 'targetValue'>, current: number | null) {
  if (current === null) return false;
  const eps = 1e-6;
  return lowerIsBetter(goal) ? current <= goal.targetValue + eps : current >= goal.targetValue - eps;
}

/** Whole days until the target date (negative once passed); null without a date. */
export function daysLeft(goal: Pick<Goal, 'targetDate'>, now = new Date()) {
  if (!goal.targetDate) return null;
  return Math.ceil((Date.parse(goal.targetDate) - now.getTime()) / 86_400_000);
}

export const GOAL_UNITS: Record<GoalType, 'weight' | 'reps' | 'count' | 'weeks' | 'distance' | 'pace' | 'length'> = {
  weight: 'weight', reps: 'reps', e1rm: 'weight', weekly_workouts: 'count', consistency: 'weeks',
  run_distance: 'distance', ride_distance: 'distance', pace: 'pace', bodyweight: 'weight', measurement: 'length',
};
