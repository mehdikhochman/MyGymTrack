import Dexie, { type Table } from 'dexie';
import type {
  BodyMetric, CardioLog, Exercise, Goal, Preferences, ProgressPhoto, ScheduleEntry, Session, SetLog, WorkoutTemplate,
} from './types';

// IndexedDB schema, versioned. Never edit a published version: add a new one with an upgrade function.
export const SCHEMA_VERSION = 2;
export const DB_NAME = 'progress';

export class ProgressDB extends Dexie {
  exercises!: Table<Exercise, string>;
  templates!: Table<WorkoutTemplate, string>;
  sessions!: Table<Session, string>;
  sets!: Table<SetLog, string>;
  cardio!: Table<CardioLog, string>;
  bodyMetrics!: Table<BodyMetric, string>;
  photos!: Table<ProgressPhoto, string>;
  schedule!: Table<ScheduleEntry, string>;
  goals!: Table<Goal, string>;
  prefs!: Table<Preferences, string>;

  constructor(name = DB_NAME) {
    super(name);
    // v1: initial tables.
    this.version(1).stores({
      exercises: 'id, primaryMuscle',
      templates: 'id',
      sessions: 'id, status, startedAt, templateId',
      sets: 'id, sessionId, exerciseId',
      cardio: 'id, activity, date',
      bodyMetrics: 'id, date',
      photos: 'id, date',
      schedule: 'id, weekday',
      goals: 'id, status',
      prefs: 'id',
    });
    // v2: index sets by completion time (recovery reminders, PRs) and backfill fields added after v1.
    this.version(2)
      .stores({ sets: 'id, sessionId, exerciseId, completedAt' })
      .upgrade(async (tx) => {
        await tx.table('sets').toCollection().modify((s: Partial<SetLog>) => {
          if (!s.kind) s.kind = 'working';
          if (!s.convention) s.convention = 'total';
        });
        await tx.table('templates').toCollection().modify((t: Partial<WorkoutTemplate>) => {
          if (t.archived === undefined) t.archived = false;
        });
      });
  }
}
