import { store, uid } from '@/lib/db';
import { bodyMetricSchema, MEASUREMENTS, type BodyMetric } from '@/lib/db/types';

/** True when the entry holds at least one value. */
export const hasValues = (b: Omit<BodyMetric, 'id' | 'date'>) =>
  typeof b.weightKg === 'number' || MEASUREMENTS.some((m) => typeof b[m] === 'number') || (b.custom?.length ?? 0) > 0;

export async function saveBodyMetric(input: Omit<BodyMetric, 'id'> & { id?: string }) {
  const entry: BodyMetric = { ...input, id: input.id ?? uid() };
  await store().bodyMetrics.put(bodyMetricSchema.parse(entry));
  return entry.id;
}

export const deleteBodyMetric = (id: string) => store().bodyMetrics.delete(id);
