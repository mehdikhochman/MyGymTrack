import { describe, expect, it } from 'vitest';
import type { Goal, SessionType } from '@/lib/db/types';
import { performanceOf } from '@/lib/domain/calc';
import { detectRecords } from '@/lib/domain/records';
import { muscleSets, targetStatus } from '@/lib/domain/muscles';
import { weeklyStreak } from '@/lib/domain/streak';
import { change, periodBounds, periodTotals, previousToDate } from '@/lib/domain/summary';
import { goalCurrent, goalProgress, goalReached, isWeeklyGoal, type GoalContext } from '@/lib/domain/goals';
import { exerciseTrends } from '@/lib/data/progress';
import { unitToKg } from '@/lib/domain/units';
import { ex, session, set } from './helpers';

/** One performance of the default exercise on a given day with (weight, reps) sets. */
function perf(day: number, sets: [number, number][], type: SessionType = 'heavy') {
  const s = session({ startedAt: `2026-11-${String(day).padStart(2, '0')}T18:00:00.000Z`, type });
  return performanceOf(s, ex(), sets.map(([w, r], i) => set({ sessionId: s.id, weightKg: w, reps: r, setNumber: i + 1 })));
}

describe('personal records', () => {
  it('treats the first comparable session as a baseline, not a record', () => {
    const { prs, baselines } = detectRecords([perf(1, [[100, 10]])], 'weight_reps');
    expect(prs).toEqual([]);
    expect(baselines).toHaveLength(1);
  });

  it('detects weight, rep, e1RM and volume records', () => {
    const history = [perf(1, [[100, 8], [100, 8]]), perf(3, [[100, 10], [105, 6]])];
    const kinds = detectRecords(history, 'weight_reps').prs.filter((p) => p.scope === 'overall').map((p) => p.kind).sort();
    expect(kinds).toEqual(['e1rm', 'reps', 'volume', 'weight']);
  });

  it('only counts rep records at a weight already used before', () => {
    const history = [perf(1, [[100, 8]]), perf(3, [[90, 12]])];
    const prs = detectRecords(history, 'weight_reps').prs;
    expect(prs.some((p) => p.kind === 'reps')).toBe(false);
  });

  it('never creates a record from a unit round trip', () => {
    const lb = unitToKg(220.462262, 'lb'); // ≈ 100 kg typed in pounds
    const history = [perf(1, [[100, 8]]), perf(3, [[lb, 8]])];
    expect(detectRecords(history, 'weight_reps').prs).toEqual([]);
  });

  it('recalculates when history changes (records are derived, not stored)', () => {
    const a = perf(1, [[100, 8]]), b = perf(3, [[110, 8]]);
    expect(detectRecords([a, b], 'weight_reps').prs.some((p) => p.kind === 'weight')).toBe(true);
    const edited = perf(3, [[95, 8]]);
    expect(detectRecords([a, edited], 'weight_reps').prs.some((p) => p.kind === 'weight')).toBe(false);
  });

  it('adds same-type records only when the overall one did not fire', () => {
    const history = [perf(1, [[120, 5]], 'heavy'), perf(2, [[90, 10]], 'light'), perf(4, [[95, 10]], 'light')];
    const light = detectRecords(history, 'weight_reps').prs.filter((p) => p.scope === 'light');
    expect(light.map((p) => p.kind)).toContain('weight');
  });

  it('treats less assistance as better for assisted exercises', () => {
    const s1 = session({ startedAt: '2026-11-01T18:00:00.000Z' }), s2 = session({ startedAt: '2026-11-05T18:00:00.000Z' });
    const assisted = ex({ tracking: 'assisted' });
    const history = [
      performanceOf(s1, assisted, [set({ sessionId: s1.id, weightKg: 30, reps: 8 })]),
      performanceOf(s2, assisted, [set({ sessionId: s2.id, weightKg: 20, reps: 8 })]),
    ];
    expect(detectRecords(history, 'assisted').prs.some((p) => p.kind === 'weight')).toBe(true);
  });
});

describe('muscle set totals', () => {
  const entries = [
    { ex: ex({ primaryMuscle: 'quads', secondaryMuscles: ['glutes'] }), set: set() },
    { ex: ex({ primaryMuscle: 'quads', secondaryMuscles: ['glutes'] }), set: set() },
    { ex: ex({ primaryMuscle: 'quads', secondaryMuscles: ['glutes'] }), set: set({ kind: 'warmup' }) },
    { ex: ex({ primaryMuscle: 'hamstrings', secondaryMuscles: [] }), set: set({ completed: false }) },
  ];
  it('counts completed working sets for the primary muscle only by default', () => {
    const m = muscleSets(entries, 0);
    expect(m.quads).toEqual({ direct: 2, secondary: 0, total: 2 });
    expect(m.glutes).toEqual({ direct: 0, secondary: 2, total: 0 });
    expect(m.hamstrings.total).toBe(0);
  });
  it('adds secondary muscles as half sets when chosen', () => {
    expect(muscleSets(entries, 0.5).glutes.total).toBe(1);
  });
  it('compares with a target range', () => {
    expect(targetStatus(5, { min: 10, max: 20 })).toBe('below');
    expect(targetStatus(10, { min: 10, max: 20 })).toBe('within');
    expect(targetStatus(21, { min: 10, max: 20 })).toBe('above');
  });
});

describe('weekly streak', () => {
  const now = new Date(2026, 11, 9, 12); // Wednesday 9 Dec 2026
  const d = (y: number, m: number, day: number) => new Date(y, m, day, 18).toISOString();
  it('counts consecutive weeks meeting the target; rest days do not break it', () => {
    const dates = [d(2026, 10, 23), d(2026, 10, 27), d(2026, 10, 30), d(2026, 11, 4)]; // weeks of 23 Nov and 30 Nov
    const s = weeklyStreak(dates, 2, now);
    expect(s.current).toBe(2);
    expect(s.metThisWeek).toBe(false);
  });
  it('does not fail the current, unfinished week', () => {
    const dates = [d(2026, 11, 1), d(2026, 11, 3)];
    expect(weeklyStreak(dates, 2, now).current).toBe(1);
  });
  it('includes the current week once met', () => {
    const dates = [d(2026, 11, 1), d(2026, 11, 3), d(2026, 11, 7), d(2026, 11, 8)];
    expect(weeklyStreak(dates, 2, now).current).toBe(2);
  });
  it('breaks on a missed past week', () => {
    const dates = [d(2026, 10, 16), d(2026, 10, 17), d(2026, 11, 1), d(2026, 11, 2)];
    const s = weeklyStreak(dates, 2, now);
    expect(s.current).toBe(1);
    expect(s.longest).toBe(1);
  });
});

describe('period summaries', () => {
  it('computes week and month bounds starting Monday / the 1st', () => {
    const now = new Date(2026, 11, 9, 12);
    expect(periodBounds('week', now).from).toEqual(new Date(2026, 11, 7));
    expect(periodBounds('week', now, -1).from).toEqual(new Date(2026, 10, 30));
    expect(periodBounds('month', now, -1)).toEqual({ from: new Date(2026, 10, 1), to: new Date(2026, 11, 1) });
  });
  it('totals workouts, sets and cardio separately per activity', () => {
    const s = session({ startedAt: new Date(2026, 11, 8, 18).toISOString() });
    const sets = new Map([[s.id, [set({ sessionId: s.id }), set({ sessionId: s.id, kind: 'warmup' })]]]);
    const cardio = [
      { id: 'c1', activity: 'run' as const, date: new Date(2026, 11, 8, 7).toISOString(), distanceKm: 5, durationSec: 1500, paceSecPerKm: 300, speedKmh: 12 },
      { id: 'c2', activity: 'ride' as const, date: new Date(2026, 11, 9, 7).toISOString(), distanceKm: 20, durationSec: 3600, paceSecPerKm: null, speedKmh: 20 },
    ];
    const p = periodTotals([s], sets, cardio, new Date(2026, 11, 7), new Date(2026, 11, 14));
    expect(p.workouts).toBe(1);
    expect(p.workingSets).toBe(1);
    expect(p.run.distanceKm).toBe(5);
    expect(p.ride.distanceKm).toBe(20);
    expect(p.activeDays).toBe(2);
  });
  it('compares an unfinished week with the same elapsed part of last week', () => {
    const now = new Date(2026, 11, 9, 12); // Wednesday noon
    expect(previousToDate('week', now)).toEqual({ from: new Date(2026, 10, 30), to: new Date(2026, 11, 2, 12) });
  });
  it('reports relative change, or null without a previous value', () => {
    expect(change(12, 10)).toBeCloseTo(20);
    expect(change(5, 0)).toBeNull();
  });
});

describe('exercise trends', () => {
  it('falls back to top weight when no set allows an e1RM estimate', () => {
    const history = { key: 'k', exerciseId: 'ex_leg_press', ex: ex(), perfs: [perf(1, [[100, 15]]), perf(3, [[110, 15]])] };
    const [trend] = exerciseTrends([history], null);
    expect(trend.metric).toBe('weight');
    expect(trend.change).toBeCloseTo(10);
  });
});

describe('goals', () => {
  const now = new Date(2026, 11, 9, 12);
  const base: Goal = { id: 'g', type: 'weight', exerciseId: 'ex_leg_press', startValue: 100, targetValue: 120, createdAt: '2026-11-01T00:00:00.000Z', status: 'active' };
  const ctx = (over: Partial<GoalContext> = {}): GoalContext => ({
    strength: () => [perf(1, [[100, 8]]), perf(3, [[110, 6]])],
    workoutDates: [new Date(2026, 11, 7, 18).toISOString(), new Date(2026, 11, 1, 18).toISOString()],
    cardio: [], body: [], weeklyTarget: 3, now, ...over,
  });
  it('derives the current value from logs', () => {
    expect(goalCurrent(base, ctx())).toBe(110);
    expect(goalCurrent({ ...base, type: 'reps', weightKg: 100 }, ctx())).toBe(8);
    expect(goalCurrent({ ...base, type: 'weekly_workouts' }, ctx())).toBe(1);
  });
  it('measures progress from start to target, in either direction', () => {
    expect(goalProgress(base, 110)).toBeCloseTo(0.5);
    expect(goalProgress({ startValue: 330, targetValue: 300 }, 315)).toBeCloseTo(0.5); // pace: lower is better
    expect(goalReached({ startValue: 330, targetValue: 300 }, 299)).toBe(true);
    expect(goalReached(base, 119.9)).toBe(false);
  });
  it('uses the best qualifying run for pace goals and no inferred splits', () => {
    const cardio = [
      { id: 'a', activity: 'run' as const, date: now.toISOString(), distanceKm: 3, durationSec: 840, paceSecPerKm: 280, speedKmh: null },
      { id: 'b', activity: 'run' as const, date: now.toISOString(), distanceKm: 5, durationSec: 1550, paceSecPerKm: 310, speedKmh: null },
    ];
    expect(goalCurrent({ ...base, type: 'pace', minDistanceKm: 5, startValue: 330, targetValue: 300 }, ctx({ cardio }))).toBe(310);
  });
  it('flags weekly goals that restart every week', () => {
    expect(isWeeklyGoal({ type: 'weekly_workouts' })).toBe(true);
    expect(isWeeklyGoal({ type: 'run_distance', scope: 'single' })).toBe(false);
    expect(isWeeklyGoal({ type: 'run_distance', scope: 'weekly' })).toBe(true);
  });
});
