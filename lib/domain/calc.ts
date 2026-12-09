import type { Convention, Session, SessionExercise, SetLog, Tracking } from '@/lib/db/types';

// Core training metrics. Only completed working sets count; warm-ups are excluded by default.

export const countable = (s: SetLog) => s.completed && s.kind === 'working';

/** Volume (weight × reps) is only defined for weighted exercises; it is a tracking metric, not a measure of growth. */
export const hasVolume = (tracking: Tracking) => tracking === 'weight_reps';

export function setVolume(s: SetLog, tracking: Tracking) {
  if (!hasVolume(tracking) || !countable(s)) return 0;
  return (s.weightKg ?? 0) * (s.reps ?? 0);
}

export const sessionExerciseVolume = (sets: SetLog[], tracking: Tracking) =>
  sets.reduce((t, s) => t + setVolume(s, tracking), 0);

/**
 * Estimated one-rep max (Epley): weight × (1 + reps / 30). A single rep is the lifted weight itself.
 * Only for weighted exercises and 1-10 reps, where the formula is reasonably accurate; null otherwise.
 */
export function estimate1RM(weightKg: number | null, reps: number | null, tracking: Tracking = 'weight_reps') {
  if (tracking !== 'weight_reps' || !weightKg || !reps || weightKg <= 0 || reps < 1 || reps > 10) return null;
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30);
}

/** Lifts can only be compared when logged the same way (same exercise and weight convention). */
export const comparableKey = (exerciseId: string, convention: Convention, label?: string) =>
  `${exerciseId}|${convention}|${(label ?? '').trim().toLowerCase()}`;

export const exerciseKey = (ex: Pick<SessionExercise, 'exerciseId' | 'convention' | 'conventionLabel'>) =>
  comparableKey(ex.exerciseId, ex.convention, ex.conventionLabel);

/** Per-session summary of one exercise, from its completed working sets. */
export type ExercisePerformance = {
  sessionId: string;
  date: string;
  type: Session['type'];
  topWeight: number | null; // heaviest weight (for assisted: least assistance)
  bestE1RM: number | null;
  volume: number;
  totalReps: number;
  maxReps: number;
  maxDuration: number;
  repsAtWeight: Map<number, number>; // weightKey (0.01 kg) -> best reps
  sets: SetLog[]; // completed working sets
  completedSets: SetLog[]; // completed sets incl. warm-ups, in order (prefill)
};

export function performanceOf(session: Session, ex: SessionExercise, sets: SetLog[]): ExercisePerformance {
  const done = sets.filter(countable);
  const weights = done.map((s) => s.weightKg).filter((w): w is number => w !== null && w !== undefined);
  const assisted = ex.tracking === 'assisted';
  const repsAtWeight = new Map<number, number>();
  for (const s of done) {
    if (s.drop) continue; // a drop set is done tired at a lighter weight: not a fair rep comparison
    const key = Math.round((s.weightKg ?? 0) * 100);
    repsAtWeight.set(key, Math.max(repsAtWeight.get(key) ?? 0, s.reps ?? 0));
  }
  const e1rms = done.map((s) => estimate1RM(s.weightKg, s.reps, ex.tracking)).filter((v): v is number => v !== null);
  return {
    sessionId: session.id,
    date: session.startedAt,
    type: session.type,
    topWeight: weights.length ? (assisted ? Math.min(...weights) : Math.max(...weights)) : null,
    bestE1RM: e1rms.length ? Math.max(...e1rms) : null,
    volume: sessionExerciseVolume(done, ex.tracking),
    totalReps: done.reduce((t, s) => t + (s.reps ?? 0), 0),
    maxReps: done.reduce((m, s) => Math.max(m, s.reps ?? 0), 0),
    maxDuration: done.reduce((m, s) => Math.max(m, s.durationSec ?? 0), 0),
    repsAtWeight,
    sets: done,
    completedSets: sets.filter((s) => s.completed).sort((a, b) => a.setNumber - b.setNumber),
  };
}

/** Summary of a whole session (completed working sets only). */
export function sessionTotals(session: Session, sets: SetLog[]) {
  const byOrder = new Map<number, SetLog[]>();
  for (const s of sets) byOrder.set(s.exerciseOrder, [...(byOrder.get(s.exerciseOrder) ?? []), s]);
  let workingSets = 0, totalReps = 0, volume = 0, exercisesDone = 0;
  session.exercises.forEach((ex, order) => {
    const done = (byOrder.get(order) ?? []).filter(countable);
    if (done.length) exercisesDone++;
    workingSets += done.length;
    totalReps += done.reduce((t, s) => t + (s.reps ?? 0), 0);
    volume += sessionExerciseVolume(done, ex.tracking);
  });
  const durationSec = session.durationSec ?? (session.endedAt ? (Date.parse(session.endedAt) - Date.parse(session.startedAt)) / 1000 : null);
  return { workingSets, totalReps, volume, exercisesDone, durationSec };
}
