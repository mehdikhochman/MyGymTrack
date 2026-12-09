import { ex, freshStore, set } from './helpers';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defaultPreferences } from '@/lib/db/defaults';
import { deloadSets, programWeek } from '@/lib/domain/program';
import { muscleSets } from '@/lib/domain/muscles';
import { BUILT_IN_EXERCISES } from '@/lib/data/exercise-library';
import { activeProgram, LEGS_PROGRAM as P, nextBlock, startProgram, stopProgram, templateId } from '@/lib/data/programs';
import { getPrefs } from '@/lib/data/prefs';
import { ensureBuiltIns } from '@/lib/data/seed';
import { completeSet, finishWorkout, startWorkout, updateSet } from '@/lib/data/workouts';

let ctx: Awaited<ReturnType<typeof freshStore>>;
beforeEach(async () => {
  ctx = await freshStore();
  await ensureBuiltIns();
  await ctx.s.prefs.put({ ...defaultPreferences('en'), onboarded: true });
});
afterEach(async () => { await ctx.close(); });

const shape = P.shape;

describe('block weeks', () => {
  it('counts calendar weeks from the start week and names the phase', () => {
    const start = '2026-12-09T10:00:00'; // a Wednesday
    const at = (d: string) => programWeek(start, new Date(d), shape);
    expect(at('2026-12-07T08:00:00')).toMatchObject({ week: 1, phase: 'learn', total: 7 }); // same week (Monday)
    expect(at('2026-12-14T08:00:00')).toMatchObject({ week: 2, phase: 'learn' });
    expect(at('2026-12-21T08:00:00')).toMatchObject({ week: 3, phase: 'build' });
    expect(at('2027-01-17T20:00:00')).toMatchObject({ week: 6, phase: 'build' });
    expect(at('2027-01-18T08:00:00')).toMatchObject({ week: 7, phase: 'deload' });
    expect(at('2027-01-25T08:00:00')).toMatchObject({ week: 8, phase: 'done' });
    expect([4, 3, 2, 1].map(deloadSets)).toEqual([2, 2, 1, 1]);
  });
});

describe('weekly volume of the plan', () => {
  it('matches the plan: about 18-20 quad sets, 12 hamstrings, 10 calves (jumps not counted)', () => {
    const entries = P.blocks[1].flatMap((day) => day.items.flatMap((x) => {
      const e = BUILT_IN_EXERCISES.find((b) => b.id === `ex_${x.ex}`)!;
      const snap = ex({ exerciseId: e.id, primaryMuscle: e.primaryMuscle, secondaryMuscles: e.secondaryMuscles, tracking: e.tracking });
      return Array.from({ length: x.sets }, () => ({ ex: snap, set: set({ exerciseId: e.id }) }));
    }));
    const m = muscleSets(entries, 0);
    expect(m.quads.direct).toBe(20);
    expect(m.hamstrings.direct).toBe(12);
    expect(m.calves.direct).toBe(10);
    expect(m.glutes.direct).toBe(3); // optional hip thrust
  });
});

describe('legs plan', () => {
  it('only uses exercises from the library', () => {
    const ids = new Set(BUILT_IN_EXERCISES.map((e) => e.id));
    for (const block of [P.blocks[1], P.blocks[2]]) for (const day of block) for (const x of day.items) expect(ids.has(`ex_${x.ex}`), x.ex).toBe(true);
  });

  it('adds three workouts and the week, pausing other schedule entries; adding twice changes nothing', async () => {
    await ctx.s.schedule.put({ id: 'mine', weekday: 1, kind: 'workout', order: 0, active: true });
    await startProgram(P, 'en', { schedule: true, increments: true });
    await startProgram(P, 'en', { schedule: true, increments: true });

    const templates = await ctx.s.templates.all();
    expect(templates.map((t) => t.name).sort()).toEqual(['Heavy legs (Monday)', 'Light legs (Friday)', 'Moderate legs (Wednesday)']);
    const mon = templates.find((t) => t.id === templateId(P, 1, 'mon'))!;
    expect(mon).toMatchObject({ sessionType: 'heavy', programId: P.id });
    expect(mon.exercises.map((e) => [e.exerciseId, e.sets, e.repMin, e.repMax])).toEqual([
      ['ex_box_jump', 3, 3, 3], ['ex_back_squat', 4, 4, 6], ['ex_smith_romanian_deadlift', 3, 6, 8],
      ['ex_lying_leg_curl', 3, 8, 10], ['ex_leg_extension', 2, 10, 12], ['ex_smith_calf_raise', 4, 8, 10],
    ]);

    const schedule = await ctx.s.schedule.all();
    expect(schedule.find((e) => e.id === 'mine')?.active).toBe(false);
    expect(schedule.filter((e) => e.active).map((e) => [e.weekday, e.kind, e.sessionType ?? e.activity]).sort()).toEqual([
      [0, 'workout', 'heavy'], [2, 'workout', 'medium'], [4, 'workout', 'light'], [5, 'cardio', 'run'],
    ]);
    const prefs = await getPrefs();
    expect(prefs).toMatchObject({ weeklyTarget: 4, program: { id: P.id, block: 1 } });
    expect(prefs.increments).toMatchObject({ machine: 2.5, barbell: 2.5, smith: 2.5 });
  });

  it('keeps edits when the plan is added again, and leaves settings alone when asked', async () => {
    await startProgram(P, 'fr', { schedule: false, increments: false });
    const id = templateId(P, 1, 'wed');
    await ctx.s.templates.put({ ...(await ctx.s.templates.get(id))!, name: 'Mercredi perso' });
    await startProgram(P, 'fr', { schedule: false, increments: false });
    expect((await ctx.s.templates.get(id))?.name).toBe('Mercredi perso');
    expect(await ctx.s.schedule.count()).toBe(0);
    expect((await getPrefs()).increments.machine).toBe(5);
  });

  it('next block swaps four exercises, archives the old workouts and restarts the weeks', async () => {
    await startProgram(P, 'en', { schedule: true, increments: false, now: new Date('2026-10-01T10:00:00') });
    await nextBlock(P, 'en', true, new Date('2026-11-23T10:00:00'));
    const tpl = async (block: 1 | 2, day: 'mon' | 'wed' | 'fri') => ctx.s.templates.get(templateId(P, block, day));
    expect((await tpl(1, 'mon'))?.archived).toBe(true);
    expect((await tpl(2, 'mon'))?.exercises.map((e) => e.exerciseId)).toContain('ex_nordic_curl');
    expect((await tpl(2, 'wed'))?.exercises.map((e) => e.exerciseId)).toEqual(expect.arrayContaining(['ex_leg_press', 'ex_back_extension']));
    expect((await tpl(2, 'fri'))?.exercises.map((e) => e.exerciseId)).toContain('ex_hack_squat');
    expect((await ctx.s.schedule.get(`sch_${P.id}_mon`))?.templateId).toBe(templateId(P, 2, 'mon'));
    const active = activeProgram(await getPrefs(), new Date('2026-11-25T10:00:00'));
    expect(active).toMatchObject({ block: 2, week: 1, phase: 'learn' });

    await stopProgram();
    expect(activeProgram(await getPrefs())).toBeNull();
    expect(await ctx.s.templates.count()).toBe(6); // workouts stay
  });

  it('easy week: half the sets, same weights as last time', async () => {
    await startProgram(P, 'en', { schedule: false, increments: false });
    const mon = (await ctx.s.templates.get(templateId(P, 1, 'mon')))!;
    const first = await startWorkout({ template: mon, type: 'heavy', lang: 'en', restDefaultSec: 120 });
    for (const set of await ctx.s.sets.where('sessionId', first)) {
      if (set.exerciseOrder !== 1) continue; // back squat
      await updateSet(set.id, { weightKg: set.setNumber === 4 ? 80 : 100, reps: set.setNumber === 4 ? 9 : 5 });
      await completeSet(set.id, true);
    }
    await finishWorkout(first);

    const easy = await startWorkout({ template: mon, type: 'heavy', lang: 'en', restDefaultSec: 120, deload: true });
    const squat = (await ctx.s.sets.where('sessionId', easy)).filter((s) => s.exerciseOrder === 1).sort((a, b) => a.setNumber - b.setNumber);
    expect(squat.map((s) => s.weightKg)).toEqual([100, 100]);
    const calves = (await ctx.s.sets.where('sessionId', easy)).filter((s) => s.exerciseOrder === 5);
    expect(calves).toHaveLength(2);
  });
});
