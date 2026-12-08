import { store, uid } from '@/lib/db';
import { cardioSchema, type CardioLog } from '@/lib/db/types';
import { pace, speed } from '@/lib/domain/cardio';

/** Saves an activity; pace and speed are always recomputed from distance and duration. */
export async function saveCardio(input: Omit<CardioLog, 'id' | 'paceSecPerKm' | 'speedKmh'> & { id?: string }) {
  const log: CardioLog = {
    ...input,
    id: input.id ?? uid(),
    paceSecPerKm: pace(input.distanceKm, input.durationSec),
    speedKmh: speed(input.distanceKm, input.durationSec),
  };
  await store().cardio.put(cardioSchema.parse(log));
  return log.id;
}

export const deleteCardio = (id: string) => store().cardio.delete(id);
