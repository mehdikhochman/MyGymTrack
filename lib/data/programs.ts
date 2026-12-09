import { nowIso, store } from '@/lib/db';
import type { Equipment, Preferences, ScheduleEntry, SessionType, WorkoutTemplate } from '@/lib/db/types';
import { programWeek, type BlockShape } from '@/lib/domain/program';
import { builtInId } from './exercise-library';
import { getPrefs, updatePrefs } from './prefs';
import type { Lang } from './names';

// Ready-made plans. Content is data (both languages); adding a plan creates ordinary, fully editable
// workouts and schedule entries with stable ids, so adding it twice never duplicates anything.

type Text = { en: string; fr: string };
type Item = { ex: string; sets: number; repMin: number; repMax: number; restSec: number; notes?: Text };
type Day = { key: 'mon' | 'wed' | 'fri'; weekday: number; type: SessionType; name: Text; items: Item[] };

export type Program = {
  id: string;
  name: Text;
  summary: Text;
  shape: BlockShape;
  /** Block 1 and block 2 (same structure, a few exercises swapped). */
  blocks: Record<1 | 2, Day[]>;
  run: { weekday: number; notes: Text };
  /** Weight steps the plan suggests, per equipment (kg). */
  increments: Partial<Record<Equipment, number>>;
};

const it = (ex: string, sets: number, repMin: number, repMax: number, restSec: number, en?: string, fr?: string): Item =>
  ({ ex, sets, repMin, repMax, restSec, notes: en ? { en, fr: fr ?? en } : undefined });

const SQUAT = it('back_squat', 4, 4, 6, 180,
  'Warm up first (log as warm-up sets): bar ×10, 50% ×5, 70% ×3, 85% ×1. Sets 1–3: stop 1–2 reps before failure. Set 4 is the back-off: about 80% of your heavy weight for 8–10 reps, 1 rep left.',
  'Échauffement d’abord (en séries d’échauffement) : barre ×10, 50 % ×5, 70 % ×3, 85 % ×1. Séries 1–3 : arrêtez 1–2 reps avant l’échec. Série 4 = série allégée : environ 80 % de la charge lourde, 8–10 reps, 1 rep en réserve.');

const MON_1: Item[] = [
  it('box_jump', 3, 3, 3, 90, 'Max height, step down, full reset each rep.', 'Hauteur max, redescendez en marchant, reset complet à chaque rep.'),
  SQUAT,
  it('smith_romanian_deadlift', 3, 6, 8, 150, 'Lower slowly (3 s) to a strong hamstring stretch, back flat.', 'Descendez lentement (3 s) jusqu’à un fort étirement des ischios, dos plat.'),
  it('lying_leg_curl', 3, 8, 10, 90, '0–1 reps left on the last set.', '0–1 rep en réserve sur la dernière série.'),
  it('leg_extension', 2, 10, 12, 90, 'Pause 1 s at the top.', 'Pause 1 s en haut.'),
  it('smith_calf_raise', 4, 8, 10, 90, 'Pause 2 s at the bottom in the stretch, no bouncing.', 'Pause 2 s en bas en étirement, sans rebond.'),
];
const WED_1: Item[] = [
  it('bulgarian_split_squat', 3, 8, 10, 120, 'Reps per leg. Dumbbells or Smith; front knee travels forward, lower slowly.', 'Reps par jambe. Haltères ou Smith ; le genou avant avance, descente lente.'),
  it('seated_leg_curl', 3, 10, 12, 90, 'Lean your chest forward for a bigger stretch.', 'Penchez le buste en avant pour plus d’étirement.'),
  it('leg_extension', 3, 10, 12, 90, '0–1 reps left on every set.', '0–1 rep en réserve sur chaque série.'),
  it('hip_thrust', 3, 8, 12, 120, 'Optional. Pause 1 s at the top.', 'Facultatif. Pause 1 s en haut.'),
  it('seated_calf_raise', 3, 12, 15, 75, 'Pause 2 s at the bottom.', 'Pause 2 s en bas.'),
];
const FRI_1: Item[] = [
  it('broad_jump', 3, 5, 5, 90, 'Jump as far as you can, land softly.', 'Sautez le plus loin possible, réception souple.'),
  it('smith_squat', 3, 12, 15, 120, 'Last set to failure.', 'Dernière série jusqu’à l’échec.'),
  it('seated_leg_curl', 3, 12, 15, 90, 'Last set to failure, then a drop set: −30% weight, max reps (tap “Add drop set”).', 'Dernière série à l’échec, puis dégressive : −30 % de charge, reps max (touchez « Série dégressive »).'),
  it('leg_extension', 3, 15, 20, 75, 'Last set to failure, then a drop set: −30% weight, max reps (tap “Add drop set”).', 'Dernière série à l’échec, puis dégressive : −30 % de charge, reps max (touchez « Série dégressive »).'),
  it('walking_lunge', 2, 12, 12, 90, 'Reps per leg. Long steps.', 'Reps par jambe. Grands pas.'),
  it('smith_calf_raise', 3, 15, 20, 60, 'Last set to failure, pause 2 s at the bottom.', 'Dernière série à l’échec, pause 2 s en bas.'),
];

// Block 2 swaps: lying leg curl → Nordic curl, Bulgarian split squat → leg press, hip thrust → 45° back extension, Smith squat → hack squat.
const swap = (items: Item[], from: string, to: Item) => items.map((x) => (x.ex === from ? to : x));
const MON_2 = swap(MON_1, 'lying_leg_curl', it('nordic_curl', 3, 5, 8, 120,
  'Lower as slowly as you can; catch yourself with your hands at the bottom. Use a band to help if needed.',
  'Descendez le plus lentement possible ; rattrapez-vous avec les mains en bas. Aidez-vous d’un élastique si besoin.'));
const WED_2 = swap(swap(WED_1, 'bulgarian_split_squat', it('leg_press', 3, 8, 10, 120, 'Lower slowly, full range you can control.', 'Descente lente, amplitude complète maîtrisée.')),
  'hip_thrust', it('back_extension', 3, 8, 12, 120, '45° bench. Pause 1 s at the top; hold a weight once 12 reps is easy.', 'Banc à 45°. Pause 1 s en haut ; tenez un poids quand 12 reps devient facile.'));
const FRI_2 = swap(FRI_1, 'smith_squat', it('hack_squat', 3, 12, 15, 120, 'Last set to failure.', 'Dernière série jusqu’à l’échec.'));

const days = (mon: Item[], wed: Item[], fri: Item[]): Day[] => [
  { key: 'mon', weekday: 0, type: 'heavy', name: { en: 'Heavy legs (Monday)', fr: 'Jambes lourd (lundi)' }, items: mon },
  { key: 'wed', weekday: 2, type: 'medium', name: { en: 'Moderate legs (Wednesday)', fr: 'Jambes modéré (mercredi)' }, items: wed },
  { key: 'fri', weekday: 4, type: 'light', name: { en: 'Light legs (Friday)', fr: 'Jambes léger (vendredi)' }, items: fri },
];

export const LEGS_PROGRAM: Program = {
  id: 'legs_size_athletic',
  name: { en: 'Legs: size + athletic', fr: 'Jambes : volume + athlétique' },
  summary: {
    en: '6 weeks, then 1 easy week. Monday heavy, Wednesday moderate, Friday light, Saturday run.',
    fr: '6 semaines, puis 1 semaine légère. Lundi lourd, mercredi modéré, vendredi léger, samedi course.',
  },
  shape: { learnWeeks: 2, buildWeeks: 6, deloadWeeks: 1 },
  blocks: { 1: days(MON_1, WED_1, FRI_1), 2: days(MON_2, WED_2, FRI_2) },
  run: { weekday: 5, notes: { en: 'Easy/moderate run, 20–40 min. You should be able to talk.', fr: 'Course facile/modérée, 20–40 min. Vous devez pouvoir parler.' } },
  increments: { machine: 2.5, cable: 2.5 },
};

export const PROGRAMS = [LEGS_PROGRAM];
export const programById = (id: string | undefined) => PROGRAMS.find((p) => p.id === id);

export const templateId = (p: Program, block: 1 | 2, day: Day['key']) => `tpl_${p.id}_${block}_${day}`;
const scheduleId = (p: Program, key: string) => `sch_${p.id}_${key}`;

function buildTemplate(p: Program, block: 1 | 2, day: Day, lang: Lang): WorkoutTemplate {
  const now = nowIso();
  return {
    id: templateId(p, block, day.key),
    name: `${day.name[lang]}${block === 2 ? ' · B' : ''}`,
    description: p.name[lang],
    exercises: day.items.map((x) => ({
      exerciseId: builtInId(x.ex), sets: x.sets, repMin: x.repMin, repMax: x.repMax, restSec: x.restSec, notes: x.notes?.[lang],
    })),
    defaultRestSec: 120,
    sessionType: day.type,
    programId: p.id,
    archived: false,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Creates (or brings back) the block's workouts and points the plan's schedule entries at them.
 * Existing workouts with the same id keep the user's edits; archived ones are restored.
 */
async function applyBlock(p: Program, block: 1 | 2, lang: Lang, setSchedule: boolean) {
  const s = store();
  const other = block === 1 ? 2 : 1;
  await s.transaction(async () => {
    for (const day of p.blocks[block]) {
      const existing = await s.templates.get(templateId(p, block, day.key));
      await s.templates.put(existing ? { ...existing, archived: false, updatedAt: nowIso() } : buildTemplate(p, block, day, lang));
      // The other block's workout is archived (its history stays).
      const prev = await s.templates.get(templateId(p, other, day.key));
      if (prev && !prev.archived) await s.templates.put({ ...prev, archived: true, updatedAt: nowIso() });
    }
    const planEntries = (await s.schedule.all()).filter((e) => e.id.startsWith(`sch_${p.id}_`));
    if (!setSchedule && !planEntries.length) return;
    if (setSchedule) {
      // Other schedule entries are paused, not deleted: they can be switched back on in the schedule.
      for (const e of await s.schedule.all()) if (!e.id.startsWith(`sch_${p.id}_`) && e.active) await s.schedule.put({ ...e, active: false });
    }
    const entries: ScheduleEntry[] = [
      ...p.blocks[block].map((day, i) => ({
        id: scheduleId(p, day.key), weekday: day.weekday, kind: 'workout' as const, templateId: templateId(p, block, day.key),
        sessionType: day.type, order: i, active: true,
      })),
      { id: scheduleId(p, 'run'), weekday: p.run.weekday, kind: 'cardio', activity: 'run', order: 3, active: true },
    ];
    await s.schedule.bulkPut(entries);
  });
}

export type AddProgramOptions = { schedule: boolean; increments: boolean; now?: Date };

export async function startProgram(p: Program, lang: Lang, opts: AddProgramOptions) {
  await applyBlock(p, 1, lang, opts.schedule);
  const prefs = await getPrefs();
  await updatePrefs({
    program: { id: p.id, block: 1, startedAt: (opts.now ?? new Date()).toISOString() },
    ...(opts.schedule && { weeklyTarget: p.blocks[1].length + 1 }),
    ...(opts.increments && { increments: { ...prefs.increments, ...(p.increments as Record<string, number>) } }),
  });
}

/** After the easy week: a new block, either with the swapped exercises or the same ones again. */
export async function nextBlock(p: Program, lang: Lang, swapExercises: boolean, now = new Date()) {
  const prefs = await getPrefs();
  const current = (prefs.program?.id === p.id ? prefs.program.block : 1) as 1 | 2;
  const block = (swapExercises ? (current === 1 ? 2 : 1) : current) as 1 | 2;
  await applyBlock(p, block, lang, false);
  await updatePrefs({ program: { id: p.id, block, startedAt: now.toISOString() } });
}

/** Stops following the plan. Its workouts and schedule entries stay (they are ordinary, editable records). */
export async function stopProgram() {
  await updatePrefs({ program: undefined });
}

/** The plan in progress, with the current week and phase. */
export function activeProgram(prefs: Preferences, now = new Date()) {
  const p = programById(prefs.program?.id);
  if (!p || !prefs.program) return null;
  return { program: p, block: prefs.program.block as 1 | 2, ...programWeek(prefs.program.startedAt, now, p.shape) };
}

/** Plan notes that changed in an update: old text → new text, both languages. */
const NOTE_UPDATES: Record<string, string> = {
  'Last set to failure, then a drop set: −30% weight, max reps (add it as an extra set).': 'Last set to failure, then a drop set: −30% weight, max reps (tap “Add drop set”).',
  'Dernière série à l’échec, puis dégressive : −30 % de charge, reps max (ajoutez-la comme série en plus).': 'Dernière série à l’échec, puis dégressive : −30 % de charge, reps max (touchez « Série dégressive »).',
};

/** Updates plan workouts whose notes still read exactly as the app wrote them; notes the user edited are left alone. */
export async function refreshPlanNotes() {
  const s = store();
  const changed: WorkoutTemplate[] = [];
  for (const tpl of await s.templates.all()) {
    if (!tpl.programId || !tpl.exercises.some((e) => e.notes && NOTE_UPDATES[e.notes])) continue;
    changed.push({ ...tpl, exercises: tpl.exercises.map((e) => (e.notes && NOTE_UPDATES[e.notes] ? { ...e, notes: NOTE_UPDATES[e.notes] } : e)) });
  }
  if (changed.length) await s.templates.bulkPut(changed);
}
