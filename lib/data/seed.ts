import { store } from '@/lib/db';
import type { WorkoutTemplate } from '@/lib/db/types';
import { BUILT_IN_EXERCISES, builtInId } from './exercise-library';

export const LEG_DAY_ID = 'tpl_leg_day';

/** The sample "Leg Day" workout from the spec; fully editable by the user. */
export function legDayTemplate(name: string, description: string): WorkoutTemplate {
  const now = new Date().toISOString();
  const item = (key: string, repMin: number, repMax: number) => ({ exerciseId: builtInId(key), sets: 3, repMin, repMax, restSec: 120 });
  return {
    id: LEG_DAY_ID, name, description,
    exercises: [item('leg_press', 8, 12), item('leg_extension', 10, 15), item('romanian_deadlift', 8, 12), item('seated_leg_curl', 10, 15), item('standing_calf_raise', 12, 20)],
    defaultRestSec: 120, archived: false, createdAt: now, updatedAt: now,
  };
}

/** Adds built-in exercises that are missing (new ones in app updates) without touching the user's edits. */
export async function ensureBuiltIns() {
  const s = store();
  const existing = new Set((await s.exercises.all()).map((e) => e.id));
  const missing = BUILT_IN_EXERCISES.filter((e) => !existing.has(e.id));
  if (missing.length) await s.exercises.bulkPut(missing);
}
