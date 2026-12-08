import type { SetLog, Tracking } from '@/lib/db/types';
import { countable } from './calc';

// Double progression, suggested (never applied automatically):
// add reps inside the target range; once every working set at the working weight reaches the top of the range
// (and recorded effort isn't at failure), suggest one small weight increase and reps back near the bottom.

export type Suggestion = {
  kind: 'add_reps' | 'add_weight' | 'reach_range' | 'hold' | 'add_time';
  weightKg: number | null;
  reps: number | null;
  durationSec?: number;
  basedOn: { weightKg: number | null; reps: number | null; durationSec?: number };
};

export function suggestNext(
  previousSets: SetLog[],
  range: { repMin: number; repMax: number },
  incrementKg: number,
  tracking: Tracking,
): Suggestion | null {
  const sets = previousSets.filter(countable);
  if (!sets.length) return null;
  const { repMin, repMax } = range;

  if (tracking === 'duration') {
    const best = Math.max(...sets.map((s) => s.durationSec ?? 0));
    if (!best) return null;
    return { kind: 'add_time', weightKg: null, reps: null, durationSec: best + 5, basedOn: { weightKg: null, reps: null, durationSec: best } };
  }

  const assisted = tracking === 'assisted';
  const weights = sets.map((s) => s.weightKg ?? 0);
  // Working weight: heaviest load (least assistance for assisted exercises).
  const w = assisted ? Math.min(...weights) : Math.max(...weights);
  const atW = sets.filter((s) => Math.round((s.weightKg ?? 0) * 100) === Math.round(w * 100));
  const reps = atW.map((s) => s.reps ?? 0);
  const first = reps[0];
  const basedOn = { weightKg: tracking === 'reps_only' ? null : w, reps: first };
  const rirs = atW.map((s) => s.rir).filter((r): r is number => r !== null && r !== undefined);
  const atFailure = rirs.length > 0 && rirs.some((r) => r === 0);
  const canLoad = tracking !== 'reps_only' && incrementKg > 0 && !(assisted && w <= 0);

  if (reps.every((r) => r >= repMax)) {
    if (atFailure || !canLoad) {
      return atFailure
        ? { kind: 'hold', weightKg: basedOn.weightKg, reps: repMax, basedOn }
        : { kind: 'add_reps', weightKg: basedOn.weightKg, reps: first + 1, basedOn };
    }
    const next = assisted ? Math.max(0, w - incrementKg) : w + incrementKg;
    return { kind: 'add_weight', weightKg: next, reps: repMin, basedOn };
  }
  if (Math.min(...reps) < repMin) return { kind: 'reach_range', weightKg: basedOn.weightKg, reps: repMin, basedOn };
  return { kind: 'add_reps', weightKg: basedOn.weightKg, reps: Math.min(repMax, first + 1), basedOn };
}
