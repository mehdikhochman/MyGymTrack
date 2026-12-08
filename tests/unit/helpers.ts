import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { setStore } from '@/lib/db';
import { ProgressDB } from '@/lib/db/schema';
import { createDexieStore } from '@/lib/db/store';
import type { Session, SessionExercise, SetLog } from '@/lib/db/types';

let n = 0;
/** A fresh, isolated database for each test. */
export async function freshStore() {
  const db = new ProgressDB(`test-${Date.now()}-${n++}`);
  await db.open();
  const s = createDexieStore(db);
  setStore(s, db);
  return { db, s, close: async () => { db.close(); await Dexie.delete(db.name); } };
}

export const ex = (over: Partial<SessionExercise> = {}): SessionExercise => ({
  exerciseId: 'ex_leg_press', name: 'Leg Press', primaryMuscle: 'quads', secondaryMuscles: ['glutes'], equipment: 'machine',
  tracking: 'weight_reps', convention: 'plates_only', repMin: 8, repMax: 12, restSec: 120, ...over,
});

export const session = (over: Partial<Session> = {}): Session => ({
  id: `s${n++}`, name: 'Leg Day', type: 'heavy', startedAt: '2026-11-01T18:00:00.000Z', status: 'completed', exercises: [ex()], ...over,
});

export const set = (over: Partial<SetLog> = {}): SetLog => ({
  id: `set${n++}`, sessionId: 's', exerciseId: 'ex_leg_press', exerciseOrder: 0, setNumber: 1, weightKg: 100, reps: 10,
  kind: 'working', convention: 'plates_only', completed: true, completedAt: '2026-11-01T18:10:00.000Z', ...over,
});
