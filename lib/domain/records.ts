import type { SessionType, Tracking } from '@/lib/db/types';
import type { ExercisePerformance } from './calc';

// Personal records, computed from the stored history every time (so editing history recalculates them).
// Rules: completed working sets only; one record of each kind per session at most; the first comparable
// session is a baseline, not a record; weights compare at 0.01 kg in canonical kg, so changing units can't create one.

export type PRKind = 'weight' | 'reps' | 'e1rm' | 'volume' | 'duration';
export type PR = {
  kind: PRKind;
  sessionId: string;
  date: string;
  value: number;
  previous: number;
  weightKg?: number; // for rep records: the weight they were done at
  scope: 'overall' | SessionType;
};

type Best = { weight: number | null; e1rm: number | null; volume: number | null; duration: number | null; reps: Map<number, number> };
const emptyBest = (): Best => ({ weight: null, e1rm: null, volume: null, duration: null, reps: new Map() });

const k = (n: number) => Math.round(n * 100); // compare at 0.01 precision

function improvements(p: ExercisePerformance, best: Best, tracking: Tracking): Omit<PR, 'scope'>[] {
  const out: Omit<PR, 'scope'>[] = [];
  const base = { sessionId: p.sessionId, date: p.date };
  const assisted = tracking === 'assisted';
  if (p.topWeight !== null && best.weight !== null && (tracking === 'weight_reps' || assisted || p.topWeight > 0)) {
    const better = assisted ? k(p.topWeight) < k(best.weight) : k(p.topWeight) > k(best.weight);
    if (better) out.push({ ...base, kind: 'weight', value: p.topWeight, previous: best.weight });
  }
  if (p.bestE1RM !== null && best.e1rm !== null && k(p.bestE1RM) > k(best.e1rm)) {
    out.push({ ...base, kind: 'e1rm', value: p.bestE1RM, previous: best.e1rm });
  }
  if (tracking === 'weight_reps' && p.volume > 0 && best.volume !== null && k(p.volume) > k(best.volume)) {
    out.push({ ...base, kind: 'volume', value: p.volume, previous: best.volume });
  }
  if (tracking === 'duration') {
    if (p.maxDuration > 0 && best.duration !== null && p.maxDuration > best.duration) {
      out.push({ ...base, kind: 'duration', value: p.maxDuration, previous: best.duration });
    }
  } else {
    // Rep record: more reps than ever at a weight already used before. Keep the heaviest such weight.
    let pick: Omit<PR, 'scope'> | null = null;
    for (const [w, reps] of p.repsAtWeight) {
      const prev = best.reps.get(w);
      if (prev !== undefined && reps > prev && (!pick || w > k(pick.weightKg ?? 0))) {
        pick = { ...base, kind: 'reps', value: reps, previous: prev, weightKg: w / 100 };
      }
    }
    if (pick) out.push(pick);
  }
  return out;
}

function absorb(p: ExercisePerformance, best: Best, tracking: Tracking) {
  const assisted = tracking === 'assisted';
  if (p.topWeight !== null) {
    best.weight = best.weight === null ? p.topWeight : assisted ? Math.min(best.weight, p.topWeight) : Math.max(best.weight, p.topWeight);
  }
  if (p.bestE1RM !== null) best.e1rm = Math.max(best.e1rm ?? 0, p.bestE1RM);
  if (tracking === 'weight_reps' && p.sets.length) best.volume = Math.max(best.volume ?? 0, p.volume);
  if (tracking === 'duration' && p.maxDuration > 0) best.duration = Math.max(best.duration ?? 0, p.maxDuration);
  for (const [w, reps] of p.repsAtWeight) best.reps.set(w, Math.max(best.reps.get(w) ?? 0, reps));
}

/**
 * Records across one comparable history (same exercise and weight convention), oldest first.
 * Returns overall records plus same-session-type records (only where the overall one didn't already fire).
 */
export function detectRecords(history: ExercisePerformance[], tracking: Tracking) {
  const sorted = [...history].filter((p) => p.sets.length).sort((a, b) => a.date.localeCompare(b.date));
  const overall = emptyBest();
  const byType = new Map<SessionType, Best>();
  const prs: PR[] = [];
  const baselines: string[] = [];
  sorted.forEach((p, i) => {
    if (i === 0) baselines.push(p.sessionId);
    else {
      const found = improvements(p, overall, tracking);
      prs.push(...found.map((r) => ({ ...r, scope: 'overall' as const })));
      const tb = byType.get(p.type);
      if (tb) {
        const fired = new Set(found.map((r) => r.kind));
        prs.push(...improvements(p, tb, tracking).filter((r) => !fired.has(r.kind)).map((r) => ({ ...r, scope: p.type })));
      }
    }
    absorb(p, overall, tracking);
    if (!byType.has(p.type)) byType.set(p.type, emptyBest());
    absorb(p, byType.get(p.type)!, tracking);
  });
  return { prs, baselines, best: overall };
}

/** Records a performance would set if it happened after `prior` (used live during a workout). */
export function recordsAgainst(prior: ExercisePerformance[], current: ExercisePerformance, tracking: Tracking): PR[] {
  if (!prior.some((p) => p.sets.length)) return [];
  const { prs } = detectRecords([...prior, current], tracking);
  return prs.filter((r) => r.sessionId === current.sessionId && r.scope === 'overall');
}
