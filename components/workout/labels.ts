import type { PRKind } from '@/lib/domain/records';
import type { TKey } from '@/lib/i18n';

export function prLabelKey(kind: PRKind): TKey {
  return kind === 'weight' ? 'workout.prWeight' : kind === 'reps' ? 'workout.prReps' : kind === 'e1rm' ? 'workout.prE1rm' : kind === 'duration' ? 'workout.prDuration' : 'workout.prVolume';
}
