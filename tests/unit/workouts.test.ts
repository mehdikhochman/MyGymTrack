import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { freshStore } from './helpers';
import { BUILT_IN_EXERCISES } from '@/lib/data/exercise-library';
import { legDayTemplate } from '@/lib/data/seed';
import {
  activeSession, addSet, completeSet, finishWorkout, moveExercise, removeSet, startWorkout, updateSessionExercise, updateSet,
} from '@/lib/data/workouts';
import { loadTraining, byComparable } from '@/lib/data/training';

let ctx: Awaited<ReturnType<typeof freshStore>>;
beforeEach(async () => {
  ctx = await freshStore();
  await ctx.s.exercises.bulkPut(BUILT_IN_EXERCISES);
});
afterEach(() => ctx.close());

const tpl = () => legDayTemplate('Leg Day', '');

async function doWorkout(type: 'heavy' | 'light', values: [number, number][]) {
  const id = await startWorkout({ template: tpl(), type, lang: 'en', restDefaultSec: 120 });
  const sets = (await ctx.s.sets.where('sessionId', id)).filter((x) => x.exerciseOrder === 0).sort((a, b) => a.setNumber - b.setNumber);
  for (const [i, [w, r]] of values.entries()) {
    await updateSet(sets[i].id, { weightKg: w, reps: r });
    await completeSet(sets[i].id, true);
  }
  await finishWorkout(id);
  return id;
}

describe('workout flow', () => {
  it('starts from a template with unfinished, empty set rows', async () => {
    const id = await startWorkout({ template: tpl(), type: 'heavy', lang: 'en', restDefaultSec: 120 });
    const session = await ctx.s.sessions.get(id);
    const sets = await ctx.s.sets.where('sessionId', id);
    expect(session?.status).toBe('in_progress');
    expect(session?.exercises.map((e) => e.name)).toEqual(['Leg Press', 'Leg Extension', 'Romanian Deadlift', 'Seated Leg Curl', 'Standing Calf Raise']);
    expect(sets).toHaveLength(15);
    expect(sets.every((s) => !s.completed && s.weightKg === null)).toBe(true);
    expect((await activeSession())?.id).toBe(id);
  });

  it('keeps only one active workout', async () => {
    const a = await startWorkout({ template: tpl(), type: 'heavy', lang: 'en', restDefaultSec: 120 });
    const b = await startWorkout({ template: tpl(), type: 'light', lang: 'en', restDefaultSec: 120 });
    expect(b).toBe(a);
  });

  it('finishing keeps completed sets only and records the duration', async () => {
    const id = await doWorkout('heavy', [[100, 8], [100, 8]]);
    const session = await ctx.s.sessions.get(id);
    const sets = await ctx.s.sets.where('sessionId', id);
    expect(session?.status).toBe('completed');
    expect(session?.durationSec).toBeGreaterThanOrEqual(0);
    expect(sets).toHaveLength(2);
    expect(sets.every((s) => s.completed)).toBe(true);
  });

  it('prefills from the previous session of the same type, not marked as completed', async () => {
    await doWorkout('heavy', [[120, 6], [120, 6], [120, 5]]);
    await doWorkout('light', [[80, 15], [80, 15], [80, 14]]);
    const id = await startWorkout({ template: tpl(), type: 'heavy', lang: 'en', restDefaultSec: 120 });
    const sets = (await ctx.s.sets.where('sessionId', id)).filter((x) => x.exerciseOrder === 0).sort((a, b) => a.setNumber - b.setNumber);
    expect(sets.map((s) => [s.weightKg, s.reps])).toEqual([[120, 6], [120, 6], [120, 5]]);
    expect(sets.some((s) => s.completed)).toBe(false);
  });

  it('falls back to the latest session of another type', async () => {
    await doWorkout('light', [[80, 15], [80, 15], [80, 15]]);
    const id = await startWorkout({ template: tpl(), type: 'heavy', lang: 'en', restDefaultSec: 120 });
    const first = (await ctx.s.sets.where('sessionId', id)).find((x) => x.exerciseOrder === 0 && x.setNumber === 1);
    expect(first?.weightKg).toBe(80);
  });

  it('undoing a completed set keeps it as an unfinished row', async () => {
    const id = await startWorkout({ template: tpl(), type: 'heavy', lang: 'en', restDefaultSec: 120 });
    const [s1] = await ctx.s.sets.where('sessionId', id);
    await updateSet(s1.id, { weightKg: 100, reps: 10 });
    await completeSet(s1.id, true);
    await completeSet(s1.id, false);
    const after = await ctx.s.sets.get(s1.id);
    expect(after?.completed).toBe(false);
    expect(after?.weightKg).toBe(100);
  });

  it('adds, removes and renumbers sets; moves exercises with their sets', async () => {
    const id = await startWorkout({ template: tpl(), type: 'heavy', lang: 'en', restDefaultSec: 120 });
    await addSet(id, 0);
    let sets = (await ctx.s.sets.where('sessionId', id)).filter((x) => x.exerciseOrder === 0);
    expect(sets).toHaveLength(4);
    await removeSet(sets.find((x) => x.setNumber === 2)!.id);
    sets = (await ctx.s.sets.where('sessionId', id)).filter((x) => x.exerciseOrder === 0);
    expect(sets.map((x) => x.setNumber).sort()).toEqual([1, 2, 3]);
    await moveExercise(id, 0, 1);
    const session = await ctx.s.sessions.get(id);
    expect(session?.exercises[1].name).toBe('Leg Press');
    expect((await ctx.s.sets.where('sessionId', id)).filter((x) => x.exerciseOrder === 1)).toHaveLength(3);
  });

  it('keeps different weight conventions in separate comparable histories', async () => {
    const id = await startWorkout({ template: tpl(), type: 'heavy', lang: 'en', restDefaultSec: 120 });
    await updateSessionExercise(id, 0, { convention: 'total' });
    const [s1] = (await ctx.s.sets.where('sessionId', id)).filter((x) => x.exerciseOrder === 0);
    expect(s1.convention).toBe('total');
    await updateSet(s1.id, { weightKg: 180, reps: 8 });
    await completeSet(s1.id, true);
    await finishWorkout(id);
    await doWorkout('heavy', [[100, 8]]);
    const keys = [...byComparable(await loadTraining()).keys()].filter((k) => k.startsWith('ex_leg_press'));
    expect(keys.sort()).toEqual(['ex_leg_press|plates_only|', 'ex_leg_press|total|']);
  });
});
