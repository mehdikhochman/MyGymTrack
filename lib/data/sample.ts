import { store, uid } from '@/lib/db';
import type { Repo } from '@/lib/db/store';
import type { BodyMetric, CardioLog, Goal, ScheduleEntry, Session, SessionType, SetLog } from '@/lib/db/types';
import { addDays, startOfWeek } from '@/lib/domain/dates';
import { pace, speed } from '@/lib/domain/cardio';
import { BUILT_IN_EXERCISES, builtInId } from './exercise-library';
import { LEG_DAY_ID } from './seed';
import type { Lang } from './names';

// Demo data: ~10 weeks of realistic training, every record flagged `demo: true`
// so it can be removed without touching the user's own records.

const WEEKS = 10;

// Deterministic pseudo-random numbers so the demo looks the same everywhere.
function rng(seed: number) {
  let x = seed;
  return () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
}

type Plan = { key: string; base: Record<SessionType, number>; stepEvery: number; step: number; reps: Record<SessionType, [number, number]> };

const PLANS: Plan[] = [
  { key: 'leg_press', base: { heavy: 160, medium: 140, light: 110 }, stepEvery: 2, step: 10, reps: { heavy: [6, 8], medium: [8, 12], light: [12, 15] } },
  { key: 'leg_extension', base: { heavy: 55, medium: 50, light: 40 }, stepEvery: 3, step: 5, reps: { heavy: [8, 10], medium: [10, 15], light: [15, 20] } },
  { key: 'romanian_deadlift', base: { heavy: 90, medium: 80, light: 60 }, stepEvery: 2, step: 5, reps: { heavy: [6, 8], medium: [8, 12], light: [12, 15] } },
  { key: 'seated_leg_curl', base: { heavy: 50, medium: 45, light: 35 }, stepEvery: 3, step: 5, reps: { heavy: [8, 10], medium: [10, 15], light: [15, 20] } },
  { key: 'standing_calf_raise', base: { heavy: 90, medium: 80, light: 60 }, stepEvery: 3, step: 10, reps: { heavy: [10, 12], medium: [12, 20], light: [15, 20] } },
];

const SCHEDULE: { weekday: number; type: SessionType }[] = [
  { weekday: 0, type: 'heavy' }, { weekday: 2, type: 'medium' }, { weekday: 5, type: 'light' },
];

export async function addSampleData(lang: Lang) {
  const s = store();
  const rand = rng(42);
  const now = new Date();
  const firstMonday = addDays(startOfWeek(now), -7 * WEEKS);
  const sessions: Session[] = [];
  const sets: SetLog[] = [];
  const byId = new Map(BUILT_IN_EXERCISES.map((e) => [e.id, e]));

  for (let w = 0; w < WEEKS; w++) {
    for (const { weekday, type } of SCHEDULE) {
      const day = addDays(firstMonday, w * 7 + weekday);
      if (day >= now) continue;
      if (w === 4 && type === 'light') continue; // a missed session, like real life
      const start = new Date(day);
      start.setHours(18, 10 + Math.floor(rand() * 30), 0, 0);
      const session: Session = {
        id: uid(), templateId: LEG_DAY_ID, name: lang === 'fr' ? 'Jambes' : 'Leg Day', type, startedAt: start.toISOString(),
        status: 'completed', exercises: [], demo: true,
      };
      let t = start.getTime();
      PLANS.forEach((plan, order) => {
        const ex = byId.get(builtInId(plan.key))!;
        const [lo, hi] = plan.reps[type];
        session.exercises.push({
          exerciseId: ex.id, name: ex.names?.[lang] ?? ex.name, primaryMuscle: ex.primaryMuscle, secondaryMuscles: ex.secondaryMuscles,
          equipment: ex.equipment, tracking: ex.tracking, convention: ex.defaultConvention, repMin: lo, repMax: hi, restSec: 120,
        });
        // Gradual progression; the heavy leg press stalls over the last 3 sessions (a visible plateau).
        let weight = plan.base[type] + Math.floor(w / plan.stepEvery) * plan.step;
        if (plan.key === 'leg_press' && type === 'heavy' && w >= WEEKS - 3) weight = plan.base.heavy + Math.floor((WEEKS - 4) / plan.stepEvery) * plan.step;
        const stalled = plan.key === 'leg_press' && type === 'heavy' && w >= WEEKS - 3;
        const rows: Pick<SetLog, 'weightKg' | 'reps' | 'kind'>[] = [];
        if (order === 0 || order === 2) rows.push({ weightKg: Math.round(weight * 0.5 / 5) * 5, reps: 10, kind: 'warmup' });
        for (let i = 0; i < 3; i++) {
          const reps = stalled ? lo : Math.max(lo, Math.min(hi, lo + (w % plan.stepEvery) * 2 + (i === 0 ? 1 : 0) - (i === 2 ? 1 : 0) + Math.floor(rand() * 2)));
          rows.push({ weightKg: weight, reps, kind: 'working' });
        }
        rows.forEach((r, i) => {
          t += (i === 0 ? 4 : 2.5) * 60_000;
          sets.push({
            id: uid(), sessionId: session.id, exerciseId: ex.id, exerciseOrder: order, setNumber: i + 1, weightKg: r.weightKg, reps: r.reps,
            rir: r.kind === 'working' ? (type === 'heavy' ? 1 : 2) : null, kind: r.kind, convention: ex.defaultConvention,
            completed: true, completedAt: new Date(t).toISOString(), demo: true,
          });
        });
      });
      session.endedAt = new Date(t + 3 * 60_000).toISOString();
      session.durationSec = Math.round((Date.parse(session.endedAt) - start.getTime()) / 1000);
      sessions.push(session);
    }
  }

  const cardio: CardioLog[] = [];
  for (let w = 0; w < WEEKS; w++) {
    const runDay = addDays(firstMonday, w * 7 + 5);
    runDay.setHours(9, 0, 0, 0);
    if (runDay < now) {
      const km = Math.round((5 + w * 0.4 + rand()) * 10) / 10;
      const sec = Math.round(km * (345 - w * 3 + rand() * 15));
      cardio.push({ id: uid(), activity: 'run', date: runDay.toISOString(), distanceKm: km, durationSec: sec, paceSecPerKm: pace(km, sec), speedKmh: speed(km, sec), elevationM: Math.round(30 + rand() * 60), effort: 6, demo: true });
    }
    const rideDay = addDays(firstMonday, w * 7 + 6);
    rideDay.setHours(10, 0, 0, 0);
    if (rideDay < now && w % 2 === 0) {
      const km = Math.round((22 + w * 1.5 + rand() * 4) * 10) / 10;
      const sec = Math.round((km / (25 + rand() * 3)) * 3600);
      cardio.push({ id: uid(), activity: 'ride', date: rideDay.toISOString(), distanceKm: km, durationSec: sec, paceSecPerKm: null, speedKmh: speed(km, sec), elevationM: Math.round(150 + rand() * 200), effort: 5, demo: true });
    }
  }

  const body: BodyMetric[] = [];
  for (let w = 0; w <= WEEKS; w++) {
    const day = addDays(firstMonday, w * 7);
    day.setHours(7, 30, 0, 0);
    if (day > now) continue;
    body.push({
      id: uid(), date: day.toISOString(), weightKg: Math.round((78.4 - w * 0.12 + (rand() - 0.5) * 0.4) * 10) / 10,
      waist: Math.round((86 - w * 0.25) * 10) / 10, thighLeft: Math.round((58 + w * 0.1) * 10) / 10, thighRight: Math.round((58.3 + w * 0.1) * 10) / 10,
      ...(w % 4 === 0 && { hips: 99 - w * 0.1, chest: 101, armLeft: 35.5, armRight: 35.8, calfLeft: 38, calfRight: 38.2 }),
      demo: true,
    });
  }

  const schedule: ScheduleEntry[] = [
    ...SCHEDULE.map((x, i) => ({ id: uid(), weekday: x.weekday, kind: 'workout' as const, templateId: LEG_DAY_ID, sessionType: x.type, time: '18:00', order: i, active: true, demo: true })),
    { id: uid(), weekday: 5, kind: 'cardio', activity: 'run', time: '09:00', order: 3, active: true, demo: true },
  ];

  const created = firstMonday.toISOString();
  const goals: Goal[] = [
    { id: uid(), type: 'weight', exerciseId: builtInId('leg_press'), startValue: 160, targetValue: 220, createdAt: created, status: 'active', demo: true },
    { id: uid(), type: 'weekly_workouts', startValue: 0, targetValue: 3, createdAt: created, status: 'active', demo: true },
    { id: uid(), type: 'run_distance', scope: 'weekly', startValue: 5, targetValue: 10, createdAt: created, status: 'active', demo: true },
  ];

  await s.transaction(async () => {
    await s.sessions.bulkPut(sessions);
    await s.sets.bulkPut(sets);
    await s.cardio.bulkPut(cardio);
    await s.bodyMetrics.bulkPut(body);
    await s.schedule.bulkPut(schedule);
    await s.goals.bulkPut(goals);
  });
}

async function purgeDemo<T extends { id: string; demo?: boolean }>(repo: Repo<T>) {
  const ids = (await repo.all()).filter((r) => r.demo).map((r) => r.id);
  if (ids.length) await repo.bulkDelete(ids);
}

/** Removes every demo record; the user's own records are never touched. */
export async function removeSampleData() {
  const s = store();
  await s.transaction(async () => {
    await purgeDemo(s.sessions);
    await purgeDemo(s.sets);
    await purgeDemo(s.cardio);
    await purgeDemo(s.bodyMetrics);
    await purgeDemo(s.photos);
    await purgeDemo(s.schedule);
    await purgeDemo(s.goals);
    await purgeDemo(s.templates);
    await purgeDemo(s.exercises);
  });
}

export async function hasSampleData() {
  const s = store();
  const [sessions, cardio] = await Promise.all([s.sessions.all(), s.cardio.all()]);
  return sessions.some((x) => x.demo) || cardio.some((x) => x.demo);
}
