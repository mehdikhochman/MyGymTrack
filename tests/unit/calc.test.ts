import { describe, expect, it } from 'vitest';
import { estimate1RM, performanceOf, sessionExerciseVolume, sessionTotals, setVolume } from '@/lib/domain/calc';
import { previousPerformance } from '@/lib/domain/prefill';
import { ex, session, set } from './helpers';

describe('training volume', () => {
  it('is weight × reps of completed working sets only', () => {
    const sets = [set({ weightKg: 100, reps: 10 }), set({ weightKg: 50, reps: 10, kind: 'warmup' }), set({ weightKg: 100, reps: 8, completed: false })];
    expect(sessionExerciseVolume(sets, 'weight_reps')).toBe(1000);
    expect(setVolume(sets[1], 'weight_reps')).toBe(0);
  });
  it('is not defined for bodyweight, reps-only and duration exercises', () => {
    expect(setVolume(set({ weightKg: 10, reps: 10 }), 'bodyweight')).toBe(0);
    expect(setVolume(set({ weightKg: null, reps: 10 }), 'reps_only')).toBe(0);
  });
});

describe('estimated 1RM (Epley)', () => {
  it('weight × (1 + reps / 30)', () => {
    expect(estimate1RM(100, 10)).toBeCloseTo(133.333, 3);
    expect(estimate1RM(100, 5)).toBeCloseTo(116.667, 3);
  });
  it('uses the lifted weight for a single', () => expect(estimate1RM(140, 1)).toBe(140));
  it('is null outside 1-10 reps or for non-weighted tracking', () => {
    expect(estimate1RM(60, 15)).toBeNull();
    expect(estimate1RM(0, 5)).toBeNull();
    expect(estimate1RM(20, 5, 'bodyweight')).toBeNull();
  });
});

describe('session totals', () => {
  it('sums working sets, reps and volume per exercise', () => {
    const s = session({ exercises: [ex(), ex({ exerciseId: 'ex_plank', tracking: 'duration' })] });
    const sets = [set({ exerciseOrder: 0, weightKg: 100, reps: 10 }), set({ exerciseOrder: 0, weightKg: 100, reps: 9 }), set({ exerciseOrder: 1, weightKg: null, reps: null, durationSec: 60 })];
    const t = sessionTotals({ ...s, durationSec: 3000 }, sets);
    expect(t.workingSets).toBe(3);
    expect(t.totalReps).toBe(19);
    expect(t.volume).toBe(1900);
    expect(t.exercisesDone).toBe(2);
  });
});

describe('previous performance', () => {
  const perf = (type: 'heavy' | 'medium' | 'light', date: string) => performanceOf(session({ type, startedAt: date }), ex(), [set()]);
  it('prefers the last session of the same type', () => {
    const p = previousPerformance([perf('heavy', '2026-11-01'), perf('light', '2026-11-03')], 'heavy');
    expect(p?.source).toBe('same');
    expect(p?.perf.type).toBe('heavy');
  });
  it('falls back to the most recent session, labelled as such', () => {
    const p = previousPerformance([perf('light', '2026-11-03')], 'heavy');
    expect(p?.source).toBe('fallback');
  });
  it('returns null without history', () => expect(previousPerformance([], 'medium')).toBeNull());
});
