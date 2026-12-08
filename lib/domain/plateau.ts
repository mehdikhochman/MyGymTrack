import type { SessionType, Tracking } from '@/lib/db/types';
import type { ExercisePerformance } from './calc';

// Possible plateau: the last 3 comparable sessions (same exercise, weight convention and session type)
// show no meaningful improvement on ANY metric (top weight, estimated 1RM, reps at a weight, duration)
// over the first of them. A training observation, not a diagnosis.

export const PLATEAU_WINDOW = 3;

export function detectPlateau(history: ExercisePerformance[], type: SessionType, tracking: Tracking) {
  const same = history.filter((p) => p.type === type && p.sets.length).sort((a, b) => a.date.localeCompare(b.date));
  if (same.length < PLATEAU_WINDOW) return null;
  const window = same.slice(-PLATEAU_WINDOW);
  const [first, ...rest] = window;
  const k = (n: number) => Math.round(n * 100);
  const assisted = tracking === 'assisted';

  const improved = rest.some((p) => {
    if (p.topWeight !== null && first.topWeight !== null && (assisted ? k(p.topWeight) < k(first.topWeight) : k(p.topWeight) > k(first.topWeight))) return true;
    if (p.bestE1RM !== null && first.bestE1RM !== null && p.bestE1RM > first.bestE1RM * 1.01) return true;
    if (p.maxDuration > first.maxDuration) return true;
    for (const [w, reps] of p.repsAtWeight) {
      const before = first.repsAtWeight.get(w);
      if (before !== undefined && reps > before) return true;
    }
    return false;
  });
  if (improved) return null;
  return { type, sessions: window.length, since: first.date, last: window[window.length - 1].date };
}
