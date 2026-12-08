import type { ProgressDB } from './schema';
import type {
  BodyMetric, CardioLog, Exercise, Goal, Preferences, ProgressPhoto, ScheduleEntry, Session, SetLog, WorkoutTemplate,
} from './types';

// Storage abstraction: the app talks to these repositories, never to IndexedDB directly,
// so a cloud implementation (e.g. Supabase) can replace or sit behind the local one in V2.
export interface Repo<T extends { id: string }> {
  all(): Promise<T[]>;
  get(id: string): Promise<T | undefined>;
  where(index: string, value: string | number): Promise<T[]>;
  put(record: T): Promise<void>;
  bulkPut(records: T[]): Promise<void>;
  delete(id: string): Promise<void>;
  bulkDelete(ids: string[]): Promise<void>;
  clear(): Promise<void>;
  count(): Promise<number>;
}

export interface DataStore {
  exercises: Repo<Exercise>;
  templates: Repo<WorkoutTemplate>;
  sessions: Repo<Session>;
  sets: Repo<SetLog>;
  cardio: Repo<CardioLog>;
  bodyMetrics: Repo<BodyMetric>;
  photos: Repo<ProgressPhoto>;
  schedule: Repo<ScheduleEntry>;
  goals: Repo<Goal>;
  prefs: Repo<Preferences>;
  /** Runs `fn` atomically: every write inside succeeds or none does. */
  transaction<R>(fn: () => Promise<R>): Promise<R>;
}

export const TABLES = ['exercises', 'templates', 'sessions', 'sets', 'cardio', 'bodyMetrics', 'photos', 'schedule', 'goals', 'prefs'] as const;
export type TableName = (typeof TABLES)[number];

export function createDexieStore(db: ProgressDB): DataStore {
  const repo = <T extends { id: string }>(name: TableName): Repo<T> => {
    const table = db.table<T, string>(name);
    return {
      all: () => table.toArray(),
      get: (id) => table.get(id),
      where: (index, value) => table.where(index).equals(value).toArray(),
      put: async (r) => { await table.put(r); },
      bulkPut: async (rs) => { await table.bulkPut(rs); },
      delete: (id) => table.delete(id),
      bulkDelete: (ids) => table.bulkDelete(ids),
      clear: () => table.clear(),
      count: () => table.count(),
    };
  };
  return {
    exercises: repo('exercises'),
    templates: repo('templates'),
    sessions: repo('sessions'),
    sets: repo('sets'),
    cardio: repo('cardio'),
    bodyMetrics: repo('bodyMetrics'),
    photos: repo('photos'),
    schedule: repo('schedule'),
    goals: repo('goals'),
    prefs: repo('prefs'),
    transaction: (fn) => db.transaction('rw', [...TABLES], fn),
  };
}
