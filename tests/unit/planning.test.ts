import { describe, expect, it } from 'vitest';
import type { ScheduleEntry } from '@/lib/db/types';
import { performanceOf } from '@/lib/domain/calc';
import { suggestNext } from '@/lib/domain/overload';
import { detectPlateau } from '@/lib/domain/plateau';
import { recentlyTrained } from '@/lib/domain/recovery';
import { isRestDay, planFor, pruneOverrides } from '@/lib/domain/schedule';
import { buildInsights, type InsightInput } from '@/lib/domain/insights';
import { ex, session, set } from './helpers';

const range = { repMin: 8, repMax: 12 };
const sets = (pairs: [number, number, number?][]) => pairs.map(([w, r, rir], i) => set({ weightKg: w, reps: r, rir: rir ?? null, setNumber: i + 1 }));

describe('progression suggestions (double progression)', () => {
  it('adds a rep inside the range', () => {
    expect(suggestNext(sets([[100, 9], [100, 8]]), range, 5, 'weight_reps')).toMatchObject({ kind: 'add_reps', weightKg: 100, reps: 10 });
  });
  it('adds one increment once every set reaches the top of the range', () => {
    expect(suggestNext(sets([[100, 12], [100, 12]]), range, 5, 'weight_reps')).toMatchObject({ kind: 'add_weight', weightKg: 105, reps: 8 });
  });
  it('adds weight once the top of the range is reached, even when sets went to failure (RIR 0)', () => {
    expect(suggestNext(sets([[100, 12, 0], [100, 12, 1]]), range, 5, 'weight_reps')).toMatchObject({ kind: 'add_weight', weightKg: 105, reps: 8 });
  });

  it('ignores a lighter back-off or drop set when judging the working weight', () => {
    expect(suggestNext(sets([[100, 12, 1], [100, 12, 1], [70, 15, 0]]), range, 2.5, 'weight_reps')).toMatchObject({ kind: 'add_weight', weightKg: 102.5 });
  });

  it('gives no suggestion for fixed-rep jumps', () => {
    expect(suggestNext(sets([[0, 3, 2], [0, 3, 2]]), { repMin: 3, repMax: 3 }, 2.5, 'reps_only')).toBeNull();
  });
  it('aims for the bottom of the range when below it', () => {
    expect(suggestNext(sets([[100, 6], [100, 5]]), range, 5, 'weight_reps')).toMatchObject({ kind: 'reach_range', reps: 8 });
  });
  it('lowers assistance for assisted exercises and ignores warm-ups', () => {
    const s = [set({ kind: 'warmup', weightKg: 50, reps: 12 }), ...sets([[30, 12], [30, 12]])];
    expect(suggestNext(s, range, 5, 'assisted')).toMatchObject({ kind: 'add_weight', weightKg: 25 });
  });
  it('suggests a little more time for holds', () => {
    expect(suggestNext([set({ weightKg: null, reps: null, durationSec: 40 })], range, 5, 'duration')).toMatchObject({ kind: 'add_time', durationSec: 45 });
  });
  it('returns nothing without previous working sets', () => {
    expect(suggestNext([set({ completed: false })], range, 5, 'weight_reps')).toBeNull();
  });
});

describe('plateau detection', () => {
  const perf = (day: number, pairs: [number, number][], type: 'heavy' | 'light' = 'heavy') => {
    const s = session({ startedAt: `2026-11-${String(day).padStart(2, '0')}T18:00:00.000Z`, type });
    return performanceOf(s, ex(), sets(pairs).map((x) => ({ ...x, sessionId: s.id })));
  };
  it('needs at least three comparable sessions of the same type', () => {
    expect(detectPlateau([perf(1, [[100, 8]]), perf(3, [[100, 8]])], 'heavy', 'weight_reps')).toBeNull();
    expect(detectPlateau([perf(1, [[100, 8]]), perf(3, [[100, 8]], 'light'), perf(5, [[100, 8]])], 'heavy', 'weight_reps')).toBeNull();
  });
  it('flags three sessions without improvement on any metric', () => {
    const p = detectPlateau([perf(1, [[100, 8]]), perf(3, [[100, 8]]), perf(5, [[100, 7]])], 'heavy', 'weight_reps');
    expect(p).toMatchObject({ type: 'heavy', sessions: 3 });
  });
  it('does not flag when reps at a weight improved', () => {
    expect(detectPlateau([perf(1, [[100, 8]]), perf(3, [[100, 8]]), perf(5, [[100, 9]])], 'heavy', 'weight_reps')).toBeNull();
  });
});

describe('recovery reminders', () => {
  const now = new Date('2026-12-09T18:00:00.000Z');
  const entry = (hoursAgo: number, over = {}) => ({
    ex: ex(), set: set({ completedAt: new Date(now.getTime() - hoursAgo * 3_600_000).toISOString(), ...over }),
  });
  it('lists muscles with at least two working sets in the last 48 h, using real timestamps', () => {
    const r = recentlyTrained([entry(20), entry(21), entry(60), entry(61)], now);
    expect(r).toEqual([{ muscle: 'quads', sets: 2, hoursAgo: 20 }]);
  });
  it('ignores warm-ups and single sets', () => {
    expect(recentlyTrained([entry(5, { kind: 'warmup' }), entry(5)], now)).toEqual([]);
  });
});

describe('weekly schedule', () => {
  const entry = (over: Partial<ScheduleEntry>): ScheduleEntry => ({ id: Math.random().toString(36), weekday: 1, kind: 'workout', order: 0, active: true, ...over });
  const tue = '2026-12-08'; // a Tuesday (weekday 1)
  it('lists the day entries sorted by time and marks done ones', () => {
    const a = entry({ templateId: 'legs', time: '18:00' });
    const b = entry({ kind: 'cardio', activity: 'run', time: '07:00' });
    const s = session({ templateId: 'legs', startedAt: new Date(2026, 11, 8, 18).toISOString() });
    const plan = planFor(tue, [a, b, entry({ weekday: 2 })], [], [s], []);
    expect(plan.map((p) => [p.entry.kind, p.status])).toEqual([['cardio', 'planned'], ['workout', 'done']]);
  });
  it('applies skips and one-off moves without changing the plan', () => {
    const a = entry({});
    const skip = planFor(tue, [a], [{ date: tue, entryId: a.id, action: 'skip' }], [], []);
    expect(skip[0].status).toBe('skipped');
    const moves = [{ date: tue, entryId: a.id, action: 'move' as const, to: '2026-12-09' }];
    expect(planFor(tue, [a], moves, [], [])).toEqual([]);
    expect(planFor('2026-12-09', [a], moves, [], [])[0]).toMatchObject({ movedFrom: tue, status: 'planned' });
  });
  it('recognises rest days and ignores paused entries', () => {
    expect(isRestDay(planFor(tue, [entry({ kind: 'rest' }), entry({ active: false })], [], [], []))).toBe(true);
  });
  it('prunes overrides older than two weeks', () => {
    const now = new Date(2026, 11, 20);
    expect(pruneOverrides([{ date: '2026-11-01', entryId: 'a', action: 'skip' }, { date: '2026-12-19', entryId: 'b', action: 'skip' }], now)).toHaveLength(1);
  });
});

describe('insights', () => {
  const base: InsightInput = {
    now: new Date(2026, 11, 12, 10), // Saturday
    weekKey: '2026-12-07', workoutsTotal: 20, thisWeek: 1, weeklyTarget: 3,
    streak: { current: 4, metThisWeek: false }, prsThisWeek: [], plateaus: [], muscles: [],
  };
  it('welcomes a new user with one clear next step', () => {
    expect(buildInsights({ ...base, workoutsTotal: 0 }).map((i) => i.kind)).toEqual(['first_steps']);
  });
  it('nudges at the end of the week only while the target is still reachable', () => {
    expect(buildInsights(base)[0]).toMatchObject({ kind: 'streak_at_risk', remaining: 2 });
    expect(buildInsights({ ...base, now: new Date(2026, 11, 13, 10), thisWeek: 0 }).some((i) => i.kind === 'streak_at_risk')).toBe(false);
    expect(buildInsights({ ...base, now: new Date(2026, 11, 8, 10) }).some((i) => i.kind === 'streak_at_risk')).toBe(false);
  });
  it('ranks records above plateaus and uses stable ids', () => {
    const pr = { kind: 'weight' as const, sessionId: 's', date: '2026-12-10', value: 110, previous: 100, scope: 'overall' as const };
    const list = buildInsights({ ...base, streak: { current: 4, metThisWeek: true }, prsThisWeek: [pr], plateaus: [{ key: 'k', name: 'Leg Press', type: 'heavy', sessions: 3, last: '2026-12-10T18:00:00Z' }] });
    expect(list.map((i) => i.kind)).toEqual(['records_week', 'target_met', 'plateau']);
    expect(list[0].id).toBe('records:2026-12-07:1');
  });
  it('mentions an under-trained muscle only from Thursday and only if it was trained', () => {
    const muscles = [{ muscle: 'hamstrings' as const, total: 2, min: 8 }, { muscle: 'chest' as const, total: 0, min: 10 }];
    expect(buildInsights({ ...base, muscles }).find((i) => i.kind === 'muscle_low')).toMatchObject({ muscle: 'hamstrings' });
    expect(buildInsights({ ...base, muscles, now: new Date(2026, 11, 8) }).some((i) => i.kind === 'muscle_low')).toBe(false);
  });
});
