import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ex, freshStore, session, set } from './helpers';
import { BUILT_IN_EXERCISES } from '@/lib/data/exercise-library';
import { legDayTemplate } from '@/lib/data/seed';
import { addDropSet, addSet, completeSet, dropWeight, finishWorkout, startWorkout, updateSet } from '@/lib/data/workouts';
import { applyCsvImport, buildCsvFiles, planCsvImport } from '@/lib/data/csv';
import { clearAllData } from '@/lib/data/backup';
import { ensureBuiltIns } from '@/lib/data/seed';
import { refreshPlanNotes, templateId, LEGS_PROGRAM, startProgram } from '@/lib/data/programs';
import { muscleSets } from '@/lib/domain/muscles';
import { performanceOf } from '@/lib/domain/calc';
import { suggestNext } from '@/lib/domain/overload';

let ctx: Awaited<ReturnType<typeof freshStore>>;
beforeEach(async () => {
  ctx = await freshStore();
  await ctx.s.exercises.bulkPut(BUILT_IN_EXERCISES);
});
afterEach(() => ctx.close());

const rows = async (id: string, order = 0) =>
  (await ctx.s.sets.where('sessionId', id)).filter((x) => x.exerciseOrder === order).sort((a, b) => a.setNumber - b.setNumber);

describe('drop sets', () => {
  it('drops 30% and rounds down to a weight that can be loaded', () => {
    expect(dropWeight(100, 2.5)).toBe(70);
    expect(dropWeight(55, 2.5)).toBe(37.5); // 38.5 → 37.5
    expect(dropWeight(45, 5)).toBe(30); // 31.5 → 30
    expect(dropWeight(10, 0)).toBe(7); // no increment set: 0.5 kg steps
    expect(dropWeight(0, 2.5)).toBe(0);
  });

  it('adds a lighter, unfinished drop set after the last set, from the last completed set', async () => {
    const id = await startWorkout({ template: legDayTemplate('Leg Day', ''), type: 'heavy', lang: 'en', restDefaultSec: 120 });
    const [a, b] = await rows(id);
    await updateSet(a.id, { weightKg: 100, reps: 10 });
    await completeSet(a.id, true);
    await updateSet(b.id, { weightKg: 120, reps: 8 }); // not done yet: the drop starts from the completed set
    await addDropSet(id, 0, 2.5);
    const after = await rows(id);
    const d = after[after.length - 1];
    expect(after).toHaveLength(4);
    expect(d).toMatchObject({ setNumber: 4, drop: true, kind: 'working', weightKg: 70, reps: null, completed: false });
  });

  it('a new set copies the last normal set, not the drop set', async () => {
    const id = await startWorkout({ template: legDayTemplate('Leg Day', ''), type: 'heavy', lang: 'en', restDefaultSec: 120 });
    for (const r of await rows(id)) await updateSet(r.id, { weightKg: 100, reps: 10 });
    await addDropSet(id, 0, 2.5);
    await addSet(id, 0);
    const after = await rows(id);
    expect(after[after.length - 1]).toMatchObject({ weightKg: 100, reps: 10 });
    expect(after[after.length - 1].drop).toBeUndefined();
  });

  it('counts as one working set for the muscle, but not for suggestions or rep records', () => {
    const e = ex();
    const sets = [set({ setNumber: 1, weightKg: 100, reps: 12 }), set({ setNumber: 2, weightKg: 100, reps: 12 }), set({ setNumber: 3, weightKg: 70, reps: 15, drop: true })];
    expect(muscleSets(sets.map((s) => ({ ex: e, set: s })), 0).quads.direct).toBe(3);
    // Top of the 8–12 range at 100 kg → add weight; the 70 kg drop set doesn't pull the suggestion down.
    expect(suggestNext(sets, { repMin: 8, repMax: 12 }, 2.5, 'weight_reps')).toMatchObject({ kind: 'add_weight', weightKg: 102.5 });
    const perf = performanceOf(session({ exercises: [e] }), e, sets);
    expect(perf.sets).toHaveLength(3);
    expect(perf.volume).toBe(100 * 12 * 2 + 70 * 15);
    expect([...perf.repsAtWeight.keys()]).toEqual([10000]);
  });

  it('comes back as a drop set next time, after the normal sets; the easy week leaves it out', async () => {
    const tpl = legDayTemplate('Leg Day', '');
    const id = await startWorkout({ template: tpl, type: 'heavy', lang: 'en', restDefaultSec: 120 });
    for (const r of await rows(id)) { await updateSet(r.id, { weightKg: 100, reps: 10 }); await completeSet(r.id, true); }
    await addDropSet(id, 0, 2.5);
    const d = (await rows(id)).at(-1)!;
    await updateSet(d.id, { reps: 12 });
    await completeSet(d.id, true);
    await finishWorkout(id);

    const next = await startWorkout({ template: tpl, type: 'heavy', lang: 'en', restDefaultSec: 120 });
    const again = await rows(next);
    expect(again.map((r) => [r.weightKg, r.reps, !!r.drop])).toEqual([[100, 10, false], [100, 10, false], [100, 10, false], [70, 12, true]]);
    await finishWorkout(next);

    const easy = await startWorkout({ template: tpl, type: 'heavy', lang: 'en', restDefaultSec: 120, deload: true });
    expect((await rows(easy)).some((r) => r.drop)).toBe(false);
  });

  it('survives a CSV export and import', async () => {
    await ensureBuiltIns();
    const s = session({ id: 'sx' });
    await ctx.s.sessions.put(s);
    await ctx.s.sets.bulkPut([set({ sessionId: 'sx', setNumber: 1 }), set({ sessionId: 'sx', setNumber: 2, weightKg: 70, reps: 14, drop: true })]);
    const files = await buildCsvFiles();
    expect(files['sets.csv']).toContain(',drop,');
    await clearAllData();
    await ensureBuiltIns();
    await applyCsvImport(await planCsvImport(Object.entries(files).map(([name, text]) => ({ name, text }))));
    const back = (await ctx.s.sets.all()).sort((a, b) => a.setNumber - b.setNumber);
    expect(back.map((x) => [x.weightKg, !!x.drop, x.kind])).toEqual([[100, false, 'working'], [70, true, 'working']]);
  });

  it('updates the old plan note, but leaves notes the user changed', async () => {
    await startProgram(LEGS_PROGRAM, 'en', { schedule: false, increments: false });
    const id = templateId(LEGS_PROGRAM, 1, 'fri');
    const tpl = (await ctx.s.templates.get(id))!;
    const old = 'Last set to failure, then a drop set: −30% weight, max reps (add it as an extra set).';
    await ctx.s.templates.put({ ...tpl, exercises: tpl.exercises.map((e, i) => (i === 2 ? { ...e, notes: old } : i === 3 ? { ...e, notes: 'mine' } : e)) });
    await refreshPlanNotes();
    const after = (await ctx.s.templates.get(id))!;
    expect(after.exercises[2].notes).toContain('Add drop set');
    expect(after.exercises[3].notes).toBe('mine');
  });
});
