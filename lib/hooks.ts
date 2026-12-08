'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { store } from '@/lib/db';
import { loadTraining } from '@/lib/data/training';
import { activeSession } from '@/lib/data/workouts';

// Live data hooks: components re-render whenever the underlying IndexedDB data changes.
// They return undefined while loading.

export const useExercises = () => useLiveQuery(() => store().exercises.all(), []);
export const useTemplates = () => useLiveQuery(() => store().templates.all(), []);
export const useTraining = () => useLiveQuery(() => loadTraining(), []);
export const useActiveSession = () => useLiveQuery(async () => (await activeSession()) ?? null, []);
export const useSession = (id: string | null) =>
  useLiveQuery(async () => {
    if (!id) return null;
    const s = store();
    const [session, sets] = await Promise.all([s.sessions.get(id), s.sets.where('sessionId', id)]);
    return session ? { session, sets: sets.sort((a, b) => a.exerciseOrder - b.exerciseOrder || a.setNumber - b.setNumber) } : null;
  }, [id]);
export const useCardio = () => useLiveQuery(() => store().cardio.all(), []);
export const useBodyMetrics = () => useLiveQuery(() => store().bodyMetrics.all(), []);
export const useGoals = () => useLiveQuery(() => store().goals.all(), []);
export const useSchedule = () => useLiveQuery(() => store().schedule.all(), []);
export const usePhotos = () => useLiveQuery(() => store().photos.all(), []);
