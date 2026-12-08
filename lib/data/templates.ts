import { nowIso, store, uid } from '@/lib/db';
import type { Session, SetLog, WorkoutTemplate } from '@/lib/db/types';

export function emptyTemplate(name = '', restSec = 120): WorkoutTemplate {
  const now = nowIso();
  return { id: uid(), name, description: '', exercises: [], defaultRestSec: restSec, archived: false, createdAt: now, updatedAt: now };
}

export async function saveTemplate(t: WorkoutTemplate) {
  await store().templates.put({ ...t, updatedAt: nowIso() });
}

export async function duplicateTemplate(t: WorkoutTemplate, copySuffix: string) {
  const now = nowIso();
  const copy: WorkoutTemplate = { ...t, id: uid(), name: `${t.name} ${copySuffix}`.slice(0, 80), archived: false, createdAt: now, updatedAt: now, demo: undefined };
  await store().templates.put(copy);
  return copy.id;
}

export async function setTemplateArchived(id: string, archived: boolean) {
  const s = store();
  const t = await s.templates.get(id);
  if (t) await s.templates.put({ ...t, archived, updatedAt: nowIso() });
}

/** A new reusable workout from a past session: same exercises, working-set counts and rep ranges. */
export async function templateFromSession(session: Session, sets: SetLog[], name: string, restSec: number) {
  const t = emptyTemplate(name, restSec);
  t.exercises = session.exercises.map((ex, order) => ({
    exerciseId: ex.exerciseId,
    sets: Math.max(1, sets.filter((s) => s.exerciseOrder === order && s.kind === 'working').length),
    repMin: ex.repMin, repMax: ex.repMax, restSec: ex.restSec, notes: ex.notes,
  }));
  await store().templates.put(t);
  return t.id;
}
