import type { SessionType } from '@/lib/db/types';
import type { ExercisePerformance } from './calc';

/**
 * Previous performance to show and prefill: the latest completed session of the same type;
 * otherwise the most recent one of any type, clearly labelled as a fallback.
 */
export function previousPerformance(perfs: ExercisePerformance[], type: SessionType) {
  for (let i = perfs.length - 1; i >= 0; i--) if (perfs[i].type === type) return { source: 'same' as const, perf: perfs[i] };
  const last = perfs[perfs.length - 1];
  return last ? { source: 'fallback' as const, perf: last } : null;
}
