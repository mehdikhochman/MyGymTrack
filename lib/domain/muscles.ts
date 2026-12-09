import { MUSCLES, type Muscle, type SessionExercise, type SetLog } from '@/lib/db/types';
import { countable } from './calc';

// Weekly working sets per muscle group. Primary muscle sets count fully ("direct"); secondary muscles are
// tracked separately and only added to the total with the user's chosen weight (0 or 0.5).

export type MuscleSets = Record<Muscle, { direct: number; secondary: number; total: number }>;

/** Jumps train power, not muscle size: they are not counted as hypertrophy volume. */
export const POWER_EXERCISES = new Set(['ex_box_jump', 'ex_broad_jump']);

export function muscleSets(entries: { ex: SessionExercise; set: SetLog }[], secondaryWeight: 0 | 0.5): MuscleSets {
  const out = Object.fromEntries(MUSCLES.map((m) => [m, { direct: 0, secondary: 0, total: 0 }])) as MuscleSets;
  for (const { ex, set } of entries) {
    if (!countable(set) || POWER_EXERCISES.has(ex.exerciseId)) continue;
    out[ex.primaryMuscle].direct += 1;
    for (const m of ex.secondaryMuscles) if (m !== ex.primaryMuscle) out[m].secondary += 1;
  }
  for (const m of MUSCLES) out[m].total = out[m].direct + out[m].secondary * secondaryWeight;
  return out;
}

export type TargetStatus = 'below' | 'within' | 'above';

/** Compared with a planning target, not a medical or universal recommendation. */
export function targetStatus(total: number, target: { min: number; max: number }): TargetStatus {
  if (total < target.min) return 'below';
  if (total > target.max) return 'above';
  return 'within';
}
