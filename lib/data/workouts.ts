import { nowIso, store, uid } from '@/lib/db';
import type { Exercise, Session, SessionExercise, SessionType, SetLog, WorkoutTemplate } from '@/lib/db/types';
import { exerciseKey } from '@/lib/domain/calc';
import { previousPerformance } from '@/lib/domain/prefill';
import { deloadSets } from '@/lib/domain/program';
import { byComparable, loadTraining } from './training';
import { exerciseName, type Lang } from './names';

// Workout operations. Every change is written to IndexedDB immediately, so nothing is lost on refresh or crash.

export async function activeSession() {
  const list = await store().sessions.where('status', 'in_progress');
  return list.sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
}

function snapshot(ex: Exercise, lang: Lang, opts: { repMin?: number; repMax?: number; restSec: number; notes?: string }): SessionExercise {
  return {
    exerciseId: ex.id,
    name: exerciseName(ex, lang),
    primaryMuscle: ex.primaryMuscle,
    secondaryMuscles: ex.secondaryMuscles,
    equipment: ex.equipment,
    tracking: ex.tracking,
    convention: ex.defaultConvention,
    repMin: opts.repMin ?? 8,
    repMax: opts.repMax ?? 12,
    restSec: opts.restSec,
    notes: opts.notes,
  };
}

/** Set rows prefilled from the previous comparable performance (same type first). Never marked completed. */
async function prefillRows(sessionId: string, type: SessionType, ex: SessionExercise, order: number, targetSets: number, exact = false): Promise<SetLog[]> {
  const history = byComparable(await loadTraining(), { excludeSessionId: sessionId }).get(exerciseKey(ex));
  const prev = history ? previousPerformance(history.perfs, type) : null;
  const source = prev?.perf.completedSets ?? [];
  type Row = Pick<SetLog, 'weightKg' | 'reps' | 'durationSec' | 'kind' | 'drop'>;
  const toRow = (s: SetLog): Row => ({ weightKg: s.weightKg, reps: s.reps, durationSec: s.durationSec ?? null, kind: s.kind, ...(s.drop ? { drop: true } : {}) });
  // Drop sets go back at the end; the easy week leaves them out.
  let rows: Row[] = source.filter((s) => !s.drop).map(toRow);
  const drops: Row[] = exact ? [] : source.filter((s) => s.drop && s.kind === 'working').map(toRow);
  if (exact) {
    // Easy week: keep the warm-ups and only the first working sets, same weights.
    let n = 0;
    rows = rows.filter((r) => r.kind === 'warmup' || ++n <= targetSets);
  }
  const working = rows.filter((r) => r.kind === 'working');
  const last = working[working.length - 1];
  for (let n = working.length; n < targetSets; n++) {
    rows.push(last
      ? { weightKg: last.weightKg, reps: last.reps, durationSec: last.durationSec ?? null, kind: 'working' }
      : { weightKg: null, reps: null, durationSec: null, kind: 'working' });
  }
  rows = [...rows, ...drops];
  return rows.map((r, i) => ({
    id: uid(), sessionId, exerciseId: ex.exerciseId, exerciseOrder: order, setNumber: i + 1,
    weightKg: ex.tracking === 'reps_only' || ex.tracking === 'duration' ? null : r.weightKg,
    reps: ex.tracking === 'duration' ? null : r.reps,
    durationSec: r.durationSec, rir: null, kind: r.kind, convention: ex.convention, completed: false,
    ...(r.drop ? { drop: true } : {}),
  }));
}

export async function startWorkout(opts: { template?: WorkoutTemplate; type: SessionType; lang: Lang; restDefaultSec: number; name?: string; deload?: boolean }) {
  const s = store();
  const existing = await activeSession();
  if (existing) return existing.id;
  const exercises = await s.exercises.all();
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const items = (opts.template?.exercises ?? []).filter((te) => byId.has(te.exerciseId));
  const session: Session = {
    id: uid(),
    templateId: opts.template?.id,
    name: opts.template?.name ?? opts.name ?? '',
    type: opts.type,
    startedAt: nowIso(),
    status: 'in_progress',
    exercises: items.map((te) => snapshot(byId.get(te.exerciseId)!, opts.lang, { repMin: te.repMin, repMax: te.repMax, restSec: te.restSec, notes: te.notes })),
  };
  const sets: SetLog[] = [];
  for (const [order, ex] of session.exercises.entries()) {
    const target = opts.deload ? deloadSets(items[order].sets) : items[order].sets;
    sets.push(...(await prefillRows(session.id, session.type, ex, order, target, opts.deload)));
  }
  await s.transaction(async () => {
    await s.sessions.put(session);
    await s.sets.bulkPut(sets);
  });
  return session.id;
}

export async function updateSession(id: string, patch: Partial<Session>) {
  const s = store();
  const cur = await s.sessions.get(id);
  if (cur) await s.sessions.put({ ...cur, ...patch });
}

export async function updateSet(id: string, patch: Partial<SetLog>) {
  const s = store();
  const cur = await s.sets.get(id);
  if (cur) await s.sets.put({ ...cur, ...patch });
}

export async function completeSet(id: string, completed: boolean) {
  await updateSet(id, completed ? { completed: true, completedAt: nowIso() } : { completed: false, completedAt: undefined });
}

export async function addSet(sessionId: string, order: number) {
  const s = store();
  const session = await s.sessions.get(sessionId);
  const ex = session?.exercises[order];
  if (!session || !ex) return;
  const sets = (await s.sets.where('sessionId', sessionId)).filter((x) => x.exerciseOrder === order).sort((a, b) => a.setNumber - b.setNumber);
  const last = [...sets].reverse().find((x) => !x.drop) ?? sets[sets.length - 1]; // copy a normal set, not a drop set
  await s.sets.put({
    id: uid(), sessionId, exerciseId: ex.exerciseId, exerciseOrder: order, setNumber: (sets[sets.length - 1]?.setNumber ?? 0) + 1,
    weightKg: last?.weightKg ?? null, reps: last?.reps ?? null, durationSec: last?.durationSec ?? null, rir: null,
    kind: 'working', convention: ex.convention, completed: false,
  });
}

/** Weight for a drop set: 30% lighter, rounded down to a weight that can be loaded. */
export function dropWeight(fromKg: number, incrementKg: number, drop = 0.3) {
  const step = incrementKg > 0 ? incrementKg : 0.5;
  const w = Math.floor((fromKg * (1 - drop)) / step + 1e-9) * step;
  return Math.max(0, Math.round(w * 100) / 100);
}

/**
 * Adds a drop set after the last set: same exercise, straight away, lighter weight, reps to be filled in.
 * It is a working set, so it counts as one set in volume, but suggestions and rep records ignore it.
 */
export async function addDropSet(sessionId: string, order: number, incrementKg: number) {
  const s = store();
  const session = await s.sessions.get(sessionId);
  const ex = session?.exercises[order];
  if (!session || !ex) return;
  const sets = (await s.sets.where('sessionId', sessionId)).filter((x) => x.exerciseOrder === order).sort((a, b) => a.setNumber - b.setNumber);
  const working = sets.filter((x) => x.kind === 'working' && x.weightKg !== null);
  const from = [...working].reverse().find((x) => x.completed) ?? working[working.length - 1];
  const fromKg = from?.weightKg ?? null;
  const weightKg = fromKg === null ? null : ex.tracking === 'assisted' ? fromKg : dropWeight(fromKg, incrementKg);
  await s.sets.put({
    id: uid(), sessionId, exerciseId: ex.exerciseId, exerciseOrder: order, setNumber: (sets[sets.length - 1]?.setNumber ?? 0) + 1,
    weightKg, reps: null, durationSec: null, rir: null,
    kind: 'working', drop: true, convention: ex.convention, completed: false,
  });
}

export async function removeSet(id: string) {
  const s = store();
  const set = await s.sets.get(id);
  if (!set) return;
  await s.transaction(async () => {
    await s.sets.delete(id);
    const rest = (await s.sets.where('sessionId', set.sessionId)).filter((x) => x.exerciseOrder === set.exerciseOrder).sort((a, b) => a.setNumber - b.setNumber);
    await s.sets.bulkPut(rest.map((x, i) => ({ ...x, setNumber: i + 1 })));
  });
}

export async function addExercise(sessionId: string, exercise: Exercise, lang: Lang, restSec: number) {
  const s = store();
  const session = await s.sessions.get(sessionId);
  if (!session) return;
  const ex = snapshot(exercise, lang, { restSec });
  const order = session.exercises.length;
  const rows = await prefillRows(sessionId, session.type, ex, order, 3);
  await s.transaction(async () => {
    await s.sessions.put({ ...session, exercises: [...session.exercises, ex] });
    await s.sets.bulkPut(rows);
  });
}

/** Swaps an exercise; completed sets are kept only if the user hasn't logged any (they belong to the old one). */
export async function replaceExercise(sessionId: string, order: number, exercise: Exercise, lang: Lang) {
  const s = store();
  const session = await s.sessions.get(sessionId);
  const old = session?.exercises[order];
  if (!session || !old) return;
  const ex = snapshot(exercise, lang, { repMin: old.repMin, repMax: old.repMax, restSec: old.restSec });
  const targetSets = Math.max(1, (await s.sets.where('sessionId', sessionId)).filter((x) => x.exerciseOrder === order && x.kind === 'working' && !x.drop).length);
  const rows = await prefillRows(sessionId, session.type, ex, order, targetSets);
  await s.transaction(async () => {
    const oldSets = (await s.sets.where('sessionId', sessionId)).filter((x) => x.exerciseOrder === order);
    await s.sets.bulkDelete(oldSets.map((x) => x.id));
    const exercises = [...session.exercises];
    exercises[order] = ex;
    await s.sessions.put({ ...session, exercises });
    await s.sets.bulkPut(rows);
  });
}

/** Moves an exercise to a new position, renumbering every set's exercise order. */
export async function moveExercise(sessionId: string, from: number, to: number) {
  const s = store();
  const session = await s.sessions.get(sessionId);
  if (!session || to < 0 || to >= session.exercises.length || from === to) return;
  const order = session.exercises.map((_, i) => i);
  const [moved] = order.splice(from, 1);
  order.splice(to, 0, moved);
  const newIndex = new Map(order.map((oldIdx, newIdx) => [oldIdx, newIdx]));
  await s.transaction(async () => {
    const sets = await s.sets.where('sessionId', sessionId);
    await s.sets.bulkPut(sets.map((x) => ({ ...x, exerciseOrder: newIndex.get(x.exerciseOrder) ?? x.exerciseOrder })));
    await s.sessions.put({ ...session, exercises: order.map((i) => session.exercises[i]) });
  });
}

export async function removeExercise(sessionId: string, order: number) {
  const s = store();
  const session = await s.sessions.get(sessionId);
  if (!session) return;
  await s.transaction(async () => {
    const sets = await s.sets.where('sessionId', sessionId);
    await s.sets.bulkDelete(sets.filter((x) => x.exerciseOrder === order).map((x) => x.id));
    await s.sets.bulkPut(sets.filter((x) => x.exerciseOrder > order).map((x) => ({ ...x, exerciseOrder: x.exerciseOrder - 1 })));
    await s.sessions.put({ ...session, exercises: session.exercises.filter((_, i) => i !== order) });
  });
}

export async function updateSessionExercise(sessionId: string, order: number, patch: Partial<SessionExercise>) {
  const s = store();
  const session = await s.sessions.get(sessionId);
  if (!session?.exercises[order]) return;
  const exercises = [...session.exercises];
  exercises[order] = { ...exercises[order], ...patch };
  await s.transaction(async () => {
    await s.sessions.put({ ...session, exercises });
    if (patch.convention) {
      const sets = (await s.sets.where('sessionId', sessionId)).filter((x) => x.exerciseOrder === order);
      await s.sets.bulkPut(sets.map((x) => ({ ...x, convention: patch.convention! })));
    }
  });
}

/** Finishes a workout: unfinished (not completed) prefilled sets are removed, logged ones kept. */
export async function finishWorkout(sessionId: string, notes?: string) {
  const s = store();
  const session = await s.sessions.get(sessionId);
  if (!session) return;
  const endedAt = nowIso();
  await s.transaction(async () => {
    const sets = await s.sets.where('sessionId', sessionId);
    await s.sets.bulkDelete(sets.filter((x) => !x.completed).map((x) => x.id));
    const kept = sets.filter((x) => x.completed);
    // Renumber sets per exercise after removing the empty rows.
    const byOrder = new Map<number, SetLog[]>();
    for (const x of kept) byOrder.set(x.exerciseOrder, [...(byOrder.get(x.exerciseOrder) ?? []), x]);
    const renumbered = [...byOrder.values()].flatMap((list) => list.sort((a, b) => a.setNumber - b.setNumber).map((x, i) => ({ ...x, setNumber: i + 1 })));
    await s.sets.bulkPut(renumbered);
    await s.sessions.put({
      ...session, status: 'completed', endedAt, notes: notes ?? session.notes,
      durationSec: Math.round((Date.parse(endedAt) - Date.parse(session.startedAt)) / 1000),
    });
  });
}

export async function deleteSession(sessionId: string) {
  const s = store();
  await s.transaction(async () => {
    const sets = await s.sets.where('sessionId', sessionId);
    await s.sets.bulkDelete(sets.map((x) => x.id));
    await s.sessions.delete(sessionId);
  });
}
