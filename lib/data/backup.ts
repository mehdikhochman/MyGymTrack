import { z } from 'zod';
import { nowIso, store } from '@/lib/db';
import { SCHEMA_VERSION } from '@/lib/db/schema';
import { TABLES, type DataStore, type Repo } from '@/lib/db/store';
import {
  bodyMetricSchema, cardioSchema, exerciseSchema, goalSchema, photoSchema, preferencesSchema, scheduleSchema, sessionSchema, setSchema, templateSchema,
  type ProgressPhoto,
} from '@/lib/db/types';
import { defaultPreferences } from '@/lib/db/defaults';
import { getPrefs } from './prefs';

// JSON backup: one versioned file with every record, photos included (base64).
// Restoring validates everything first, then writes in a single transaction (all or nothing).

export const BACKUP_FORMAT = 'progress-backup';
export const BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 512 * 1024 * 1024;

export const DATA_TABLES = ['exercises', 'templates', 'sessions', 'sets', 'cardio', 'bodyMetrics', 'photos', 'schedule', 'goals'] as const;
export type DataTable = (typeof DATA_TABLES)[number];
export type Counts = Record<DataTable, number>;

const photoFileSchema = photoSchema.omit({ blob: true }).extend({ data: z.string().max(60_000_000) });
type PhotoFile = z.infer<typeof photoFileSchema>;

const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.number().int().min(1),
  schemaVersion: z.number().int().min(1),
  exportedAt: z.string(),
  app: z.string().optional(),
  data: z.object({
    exercises: z.array(exerciseSchema).max(5000),
    templates: z.array(templateSchema).max(2000),
    sessions: z.array(sessionSchema).max(50_000),
    sets: z.array(setSchema).max(2_000_000),
    cardio: z.array(cardioSchema).max(50_000),
    bodyMetrics: z.array(bodyMetricSchema).max(50_000),
    photos: z.array(photoFileSchema).max(5000),
    schedule: z.array(scheduleSchema).max(500),
    goals: z.array(goalSchema).max(2000),
    prefs: preferencesSchema.partial().nullable(),
  }),
});
type BackupFile = z.infer<typeof backupSchema>;

/** A validated backup, ready to restore (photos already decoded to Blobs). */
export type ParsedBackup = {
  exportedAt: string;
  version: number;
  counts: Counts;
  data: Omit<BackupFile['data'], 'photos'> & { photos: ProgressPhoto[] };
};

export class BackupError extends Error {
  constructor(public code: 'not_json' | 'not_backup' | 'newer_version' | 'invalid' | 'too_large', public details: string[] = []) {
    super(code);
  }
}

// ---------- Blob <-> base64 (works in browsers and Node) ----------

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function base64ToBlob(data: string, type: string): Blob {
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

// ---------- Export ----------

export async function buildBackup(s: DataStore = store()): Promise<BackupFile> {
  const [exercises, templates, sessions, sets, cardio, bodyMetrics, photos, schedule, goals, prefs] = await Promise.all([
    s.exercises.all(), s.templates.all(), s.sessions.all(), s.sets.all(), s.cardio.all(), s.bodyMetrics.all(), s.photos.all(),
    s.schedule.all(), s.goals.all(), s.prefs.get('prefs'),
  ]);
  const photoFiles: PhotoFile[] = [];
  for (const { blob, ...meta } of photos) photoFiles.push({ ...meta, data: await blobToBase64(blob) });
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: nowIso(),
    app: process.env.NEXT_PUBLIC_APP_VERSION,
    data: { exercises, templates, sessions, sets, cardio, bodyMetrics, photos: photoFiles, schedule, goals, prefs: prefs ?? null },
  };
}

/** Serialises everything to JSON and records the backup date. */
export async function exportBackup(): Promise<string> {
  const json = JSON.stringify(await buildBackup());
  const prefs = await getPrefs();
  await store().prefs.put({ ...prefs, lastBackupAt: nowIso() });
  return json;
}

export const backupFileName = (date = new Date()) => `progress-backup-${date.toISOString().slice(0, 10)}.json`;

// ---------- Validation ----------

/** Upgrades older backup formats to the current one. Version 1 is the first. */
function migrate(raw: Record<string, unknown>): Record<string, unknown> {
  return raw;
}

export function parseBackup(text: string): ParsedBackup {
  if (text.length > MAX_BACKUP_BYTES) throw new BackupError('too_large');
  let raw: unknown;
  try {
    raw = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch {
    throw new BackupError('not_json');
  }
  if (!raw || typeof raw !== 'object' || (raw as { format?: unknown }).format !== BACKUP_FORMAT) throw new BackupError('not_backup');
  const version = (raw as { version?: unknown }).version;
  if (typeof version === 'number' && version > BACKUP_VERSION) throw new BackupError('newer_version');

  const result = backupSchema.safeParse(migrate(raw as Record<string, unknown>));
  if (!result.success) {
    const details = result.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new BackupError('invalid', details);
  }
  const b = result.data;

  // Cross-record checks: unique ids per table, sets point to a session in the file.
  const details: string[] = [];
  for (const table of DATA_TABLES) {
    const ids = new Set<string>();
    for (const r of b.data[table] as { id: string }[]) {
      if (ids.has(r.id)) { details.push(`${table}: duplicate id ${r.id}`); break; }
      ids.add(r.id);
    }
  }
  const sessionIds = new Set(b.data.sessions.map((x) => x.id));
  const orphan = b.data.sets.find((x) => !sessionIds.has(x.sessionId));
  if (orphan) details.push(`sets: set ${orphan.id} belongs to a missing session`);
  if (details.length) throw new BackupError('invalid', details);

  let photos: ProgressPhoto[];
  try {
    photos = b.data.photos.map(({ data, ...meta }) => ({ ...meta, blob: base64ToBlob(data, meta.mime) }));
  } catch {
    throw new BackupError('invalid', ['photos: unreadable image data']);
  }
  const counts = Object.fromEntries(DATA_TABLES.map((tb) => [tb, b.data[tb].length])) as Counts;
  return { exportedAt: b.exportedAt, version: b.version, counts, data: { ...b.data, photos } };
}

// ---------- Restore ----------

export type RestoreMode = 'merge' | 'replace';
export type RestorePreview = { counts: Counts; added: Counts; existing: Counts };

/** What a restore would do: in merge mode, records whose id already exists are kept as they are. */
export async function previewRestore(backup: ParsedBackup, s: DataStore = store()): Promise<RestorePreview> {
  const added = {} as Counts;
  const existing = {} as Counts;
  for (const table of DATA_TABLES) {
    const have = new Set((await (s[table] as Repo<{ id: string }>).all()).map((r) => r.id));
    const records = backup.data[table] as { id: string }[];
    existing[table] = records.filter((r) => have.has(r.id)).length;
    added[table] = records.length - existing[table];
  }
  return { counts: backup.counts, added, existing };
}

/**
 * Restores a validated backup in one transaction.
 * - merge: adds records that are not on this device yet (same id = same record, so nothing is duplicated); settings are kept.
 * - replace: deletes everything on this device, then writes the backup, settings included.
 */
export async function restoreBackup(backup: ParsedBackup, mode: RestoreMode, s: DataStore = store()) {
  const current = await getPrefs();
  await s.transaction(async () => {
    if (mode === 'replace') {
      for (const table of TABLES) await s[table].clear();
    }
    for (const table of DATA_TABLES) {
      const repo = s[table] as Repo<{ id: string }>;
      const records = backup.data[table] as { id: string }[];
      if (mode === 'replace') { await repo.bulkPut(records); continue; }
      const have = new Set((await repo.all()).map((r) => r.id));
      const fresh = records.filter((r) => !have.has(r.id));
      if (fresh.length) await repo.bulkPut(fresh);
    }
    if (mode === 'replace') {
      const base = defaultPreferences(backup.data.prefs?.language ?? current.language);
      const prefs = preferencesSchema.parse({ ...base, ...(backup.data.prefs ?? {}), id: 'prefs', onboarded: true });
      await s.prefs.put(prefs);
    }
  });
}

// ---------- Device data management ----------

/** Deletes every record and setting on this device. The app starts again from onboarding. */
export async function clearAllData(s: DataStore = store()) {
  await s.transaction(async () => {
    for (const table of TABLES) await s[table].clear();
  });
}

/** Resets settings to their defaults; keeps language, onboarding state, backup date, the plan in progress and training data. */
export async function resetPreferences(s: DataStore = store()) {
  const cur = await getPrefs();
  await s.prefs.put({ ...defaultPreferences(cur.language), onboarded: cur.onboarded, lastBackupAt: cur.lastBackupAt, program: cur.program });
}

export async function recordCounts(s: DataStore = store()): Promise<Counts & { photoBytes: number }> {
  const counts = {} as Counts;
  for (const table of DATA_TABLES) counts[table] = await (s[table] as Repo<{ id: string }>).count();
  const photoBytes = (await s.photos.all()).reduce((n, p) => n + p.blob.size, 0);
  return { ...counts, photoBytes };
}
