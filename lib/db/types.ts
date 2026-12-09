import { z } from 'zod';

// Every persisted record type, as Zod schemas (also used to validate imports).
// Canonical units: kilograms, kilometres, centimetres, seconds. Timestamps: ISO 8601 strings in UTC.

export const MUSCLES = ['quads', 'hamstrings', 'glutes', 'calves', 'chest', 'back', 'shoulders', 'biceps', 'triceps', 'core'] as const;
export const EQUIPMENT = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell', 'band', 'smith', 'other'] as const;
export const CATEGORIES = ['compound', 'isolation'] as const;
export const TRACKING = ['weight_reps', 'bodyweight', 'assisted', 'reps_only', 'duration'] as const;
export const CONVENTIONS = [
  'total', 'plates_only', 'bar_included', 'per_side', 'per_dumbbell', 'machine_stack', 'bodyweight', 'assisted', 'custom',
] as const;
export const SESSION_TYPES = ['heavy', 'medium', 'light'] as const;
export const SET_KINDS = ['warmup', 'working'] as const;
export const ACTIVITIES = ['run', 'ride'] as const;
export const PHOTO_CATEGORIES = ['front', 'side', 'back', 'other'] as const;
export const GOAL_TYPES = [
  'weight', 'reps', 'e1rm', 'weekly_workouts', 'consistency', 'run_distance', 'ride_distance', 'pace', 'bodyweight', 'measurement',
] as const;
export const MEASUREMENTS = ['waist', 'hips', 'chest', 'thighLeft', 'thighRight', 'armLeft', 'armRight', 'calfLeft', 'calfRight'] as const;

export type Muscle = (typeof MUSCLES)[number];
export type Equipment = (typeof EQUIPMENT)[number];
export type Category = (typeof CATEGORIES)[number];
export type Tracking = (typeof TRACKING)[number];
export type Convention = (typeof CONVENTIONS)[number];
export type SessionType = (typeof SESSION_TYPES)[number];
export type SetKind = (typeof SET_KINDS)[number];
export type Activity = (typeof ACTIVITIES)[number];
export type PhotoCategory = (typeof PHOTO_CATEGORIES)[number];
export type GoalType = (typeof GOAL_TYPES)[number];
export type Measurement = (typeof MEASUREMENTS)[number];

const id = z.string().min(1).max(64);
const iso = z.string().min(10).max(40);
const text = (max: number) => z.string().max(max);
const demo = z.boolean().optional();

export const exerciseSchema = z.object({
  id,
  name: text(80).min(1),
  // Built-in exercises carry both names; `name` is used once the user renames one.
  names: z.object({ en: text(80), fr: text(80) }).optional(),
  renamed: z.boolean().optional(),
  description: text(1000).optional(),
  primaryMuscle: z.enum(MUSCLES),
  secondaryMuscles: z.array(z.enum(MUSCLES)).max(6),
  equipment: z.enum(EQUIPMENT),
  category: z.enum(CATEGORIES),
  tracking: z.enum(TRACKING),
  defaultConvention: z.enum(CONVENTIONS),
  custom: z.boolean(),
  archived: z.boolean(),
  createdAt: iso,
  updatedAt: iso,
  demo,
});
export type Exercise = z.infer<typeof exerciseSchema>;

export const templateExerciseSchema = z.object({
  exerciseId: id,
  sets: z.number().int().min(1).max(20),
  repMin: z.number().int().min(1).max(100),
  repMax: z.number().int().min(1).max(100),
  restSec: z.number().int().min(0).max(1800),
  notes: text(300).optional(),
});
export type TemplateExercise = z.infer<typeof templateExerciseSchema>;

export const templateSchema = z.object({
  id,
  name: text(80).min(1),
  description: text(500).optional(),
  exercises: z.array(templateExerciseSchema).max(40),
  defaultRestSec: z.number().int().min(0).max(1800),
  // Usual session type, preselected when starting this workout.
  sessionType: z.enum(SESSION_TYPES).optional(),
  // Set when the workout comes from a ready-made plan.
  programId: z.string().max(64).optional(),
  archived: z.boolean(),
  createdAt: iso,
  updatedAt: iso,
  demo,
});
export type WorkoutTemplate = z.infer<typeof templateSchema>;

// Snapshot of an exercise inside a session, so history stays accurate when the exercise or template changes.
export const sessionExerciseSchema = z.object({
  exerciseId: id,
  name: text(80),
  primaryMuscle: z.enum(MUSCLES),
  secondaryMuscles: z.array(z.enum(MUSCLES)).max(6),
  equipment: z.enum(EQUIPMENT),
  tracking: z.enum(TRACKING),
  convention: z.enum(CONVENTIONS),
  conventionLabel: text(40).optional(),
  repMin: z.number().int().min(1).max(100),
  repMax: z.number().int().min(1).max(100),
  restSec: z.number().int().min(0).max(1800),
  notes: text(300).optional(),
  skipped: z.boolean().optional(),
});
export type SessionExercise = z.infer<typeof sessionExerciseSchema>;

export const sessionSchema = z.object({
  id,
  templateId: id.optional(),
  name: text(80),
  type: z.enum(SESSION_TYPES),
  startedAt: iso,
  endedAt: iso.optional(),
  status: z.enum(['in_progress', 'completed']),
  durationSec: z.number().min(0).optional(),
  notes: text(2000).optional(),
  exercises: z.array(sessionExerciseSchema).max(40),
  demo,
});
export type Session = z.infer<typeof sessionSchema>;

export const setSchema = z.object({
  id,
  sessionId: id,
  exerciseId: id,
  exerciseOrder: z.number().int().min(0),
  setNumber: z.number().int().min(1),
  weightKg: z.number().min(0).max(2000).nullable(),
  reps: z.number().int().min(0).max(1000).nullable(),
  durationSec: z.number().min(0).max(86_400).nullable().optional(),
  rir: z.number().int().min(0).max(10).nullable().optional(),
  kind: z.enum(SET_KINDS),
  /** A drop set: done straight after the previous set at a lighter weight. Counts as one working set. */
  drop: z.boolean().optional(),
  convention: z.enum(CONVENTIONS),
  completed: z.boolean(),
  completedAt: iso.optional(),
  notes: text(300).optional(),
  demo,
});
export type SetLog = z.infer<typeof setSchema>;

export const cardioSchema = z.object({
  id,
  activity: z.enum(ACTIVITIES),
  date: iso,
  distanceKm: z.number().min(0).max(1000),
  durationSec: z.number().min(0).max(7 * 86_400),
  paceSecPerKm: z.number().min(0).nullable(),
  speedKmh: z.number().min(0).nullable(),
  elevationM: z.number().min(0).max(20_000).nullable().optional(),
  effort: z.number().int().min(1).max(10).nullable().optional(),
  notes: text(1000).optional(),
  demo,
});
export type CardioLog = z.infer<typeof cardioSchema>;

const cm = z.number().min(0).max(500).nullable().optional();
export const bodyMetricSchema = z.object({
  id,
  date: iso,
  weightKg: z.number().min(0).max(700).nullable().optional(),
  waist: cm, hips: cm, chest: cm,
  thighLeft: cm, thighRight: cm, armLeft: cm, armRight: cm, calfLeft: cm, calfRight: cm,
  custom: z.array(z.object({ name: text(40).min(1), valueCm: z.number().min(0).max(500) })).max(20).optional(),
  notes: text(1000).optional(),
  demo,
});
export type BodyMetric = z.infer<typeof bodyMetricSchema>;

export const photoSchema = z.object({
  id,
  date: iso,
  blob: z.instanceof(Blob),
  mime: text(40),
  width: z.number().int().min(1),
  height: z.number().int().min(1),
  category: z.enum(PHOTO_CATEGORIES),
  notes: text(500).optional(),
  demo,
});
export type ProgressPhoto = z.infer<typeof photoSchema>;

export const scheduleSchema = z.object({
  id,
  weekday: z.number().int().min(0).max(6), // 0 = Monday
  kind: z.enum(['workout', 'cardio', 'rest']),
  templateId: id.optional(),
  sessionType: z.enum(SESSION_TYPES).optional(),
  activity: z.enum(ACTIVITIES).optional(),
  time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  order: z.number().int().min(0),
  active: z.boolean(),
  demo,
});
export type ScheduleEntry = z.infer<typeof scheduleSchema>;

export const goalSchema = z.object({
  id,
  type: z.enum(GOAL_TYPES),
  exerciseId: id.optional(),
  // Strength goals: which weight convention to compare (defaults to the exercise's default), and for rep goals the weight.
  convention: z.enum(CONVENTIONS).optional(),
  weightKg: z.number().min(0).max(2000).optional(),
  measurement: z.enum(MEASUREMENTS).optional(),
  // Distance goals: per week or in a single activity. Pace goals: over at least this distance.
  scope: z.enum(['weekly', 'single']).optional(),
  minDistanceKm: z.number().min(0).optional(),
  startValue: z.number(),
  targetValue: z.number(),
  targetDate: iso.optional(),
  createdAt: iso,
  status: z.enum(['active', 'completed', 'archived']),
  completedAt: iso.optional(),
  demo,
});
export type Goal = z.infer<typeof goalSchema>;

export const preferencesSchema = z.object({
  id: z.literal('prefs'),
  language: z.enum(['en', 'fr']),
  theme: z.enum(['system', 'light', 'dark']),
  weightUnit: z.enum(['kg', 'lb']),
  distanceUnit: z.enum(['km', 'mi']),
  lengthUnit: z.enum(['cm', 'in']),
  restDefaultSec: z.number().int().min(0).max(1800),
  restAutoStart: z.boolean(),
  sound: z.boolean(),
  vibration: z.boolean(),
  defaultSessionType: z.enum(SESSION_TYPES),
  weeklyTarget: z.number().int().min(1).max(14),
  muscleTargets: z.record(z.string(), z.object({ min: z.number().int().min(0).max(60), max: z.number().int().min(0).max(60) })),
  secondaryWeight: z.union([z.literal(0), z.literal(0.5)]),
  suggestions: z.boolean(),
  increments: z.record(z.string(), z.number().min(0).max(50)),
  recoveryReminders: z.boolean(),
  backupReminderDays: z.number().int().min(0).max(365),
  lastBackupAt: iso.optional(),
  onboarded: z.boolean(),
  dismissed: z.array(z.string()).max(500),
  // One-off changes to the weekly schedule: skip a planned item on a day, or move it to another day.
  // Ready-made plan being followed: which block (exercise set) and when it started (weeks count from that Monday).
  program: z.object({ id: z.string().max(64), block: z.number().int().min(1).max(2), startedAt: iso }).optional(),
  overrides: z.array(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), entryId: id, action: z.enum(['skip', 'move']), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() })).max(500).optional(),
});
export type Preferences = z.infer<typeof preferencesSchema>;
