import { nowIso, store, uid } from '@/lib/db';
import type { Exercise } from '@/lib/db/types';

export function newExercise(name: string): Exercise {
  const now = nowIso();
  return {
    id: uid(), name, description: '', primaryMuscle: 'chest', secondaryMuscles: [], equipment: 'barbell', category: 'compound',
    tracking: 'weight_reps', defaultConvention: 'total', custom: true, archived: false, createdAt: now, updatedAt: now,
  };
}

export async function saveExercise(ex: Exercise) {
  await store().exercises.put({ ...ex, updatedAt: nowIso() });
}

/** Archiving hides an exercise from pickers; its history is never deleted. */
export async function setExerciseArchived(id: string, archived: boolean) {
  const s = store();
  const ex = await s.exercises.get(id);
  if (ex) await s.exercises.put({ ...ex, archived, updatedAt: nowIso() });
}
