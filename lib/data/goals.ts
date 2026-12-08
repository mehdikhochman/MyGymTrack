import { nowIso, store, uid } from '@/lib/db';
import { goalSchema, type Goal } from '@/lib/db/types';

export function newGoal(partial: Partial<Goal> = {}): Goal {
  return { id: uid(), type: 'weight', startValue: 0, targetValue: 0, createdAt: nowIso(), status: 'active', ...partial };
}

export async function saveGoal(goal: Goal) {
  await store().goals.put(goalSchema.parse(goal));
}

export async function setGoalStatus(id: string, status: Goal['status']) {
  const s = store();
  const g = await s.goals.get(id);
  if (!g) return;
  await s.goals.put({ ...g, status, completedAt: status === 'completed' ? g.completedAt ?? nowIso() : undefined });
}

export const deleteGoal = (id: string) => store().goals.delete(id);
