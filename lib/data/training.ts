import { store } from '@/lib/db';
import type { Session, SessionExercise, SetLog } from '@/lib/db/types';
import { exerciseKey, performanceOf, type ExercisePerformance } from '@/lib/domain/calc';

// Loads training history into memory and indexes it. Fast enough for years of data (thousands of sessions).

export type Training = {
  sessions: Session[]; // newest first
  setsBySession: Map<string, SetLog[]>;
};

export async function loadTraining(): Promise<Training> {
  const s = store();
  const [sessions, sets] = await Promise.all([s.sessions.all(), s.sets.all()]);
  const setsBySession = new Map<string, SetLog[]>();
  for (const set of sets) {
    const list = setsBySession.get(set.sessionId);
    if (list) list.push(set);
    else setsBySession.set(set.sessionId, [set]);
  }
  for (const list of setsBySession.values()) list.sort((a, b) => a.exerciseOrder - b.exerciseOrder || a.setNumber - b.setNumber);
  sessions.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return { sessions, setsBySession };
}

export const setsOf = (t: Training, sessionId: string, order?: number) =>
  (t.setsBySession.get(sessionId) ?? []).filter((s) => order === undefined || s.exerciseOrder === order);

export type ComparableHistory = {
  key: string;
  exerciseId: string;
  ex: SessionExercise; // latest snapshot
  perfs: ExercisePerformance[]; // oldest first
};

/** Completed sessions grouped by comparable key (exercise + weight convention). */
export function byComparable(t: Training, opts: { excludeSessionId?: string } = {}) {
  const map = new Map<string, ComparableHistory>();
  for (const session of [...t.sessions].reverse()) {
    if (session.status !== 'completed' || session.id === opts.excludeSessionId) continue;
    session.exercises.forEach((ex, order) => {
      const sets = setsOf(t, session.id, order);
      if (!sets.some((s) => s.completed)) return;
      const key = exerciseKey(ex);
      const entry = map.get(key) ?? { key, exerciseId: ex.exerciseId, ex, perfs: [] };
      entry.ex = ex;
      entry.perfs.push(performanceOf(session, ex, sets));
      map.set(key, entry);
    });
  }
  return map;
}

/** Every completed set with its exercise snapshot (muscle totals, recovery). */
export function setEntries(t: Training, from?: Date, to?: Date) {
  const out: { ex: SessionExercise; set: SetLog; session: Session }[] = [];
  for (const session of t.sessions) {
    if (session.status !== 'completed') continue;
    const at = Date.parse(session.startedAt);
    if ((from && at < from.getTime()) || (to && at >= to.getTime())) continue;
    for (const set of t.setsBySession.get(session.id) ?? []) {
      const ex = session.exercises[set.exerciseOrder];
      if (ex) out.push({ ex, set, session });
    }
  }
  return out;
}
