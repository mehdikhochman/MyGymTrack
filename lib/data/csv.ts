import JSZip from 'jszip';
import { nowIso, store, uid } from '@/lib/db';
import type { DataStore } from '@/lib/db/store';
import {
  bodyMetricSchema, cardioSchema, CONVENTIONS, EQUIPMENT, MEASUREMENTS, MUSCLES, SESSION_TYPES, sessionSchema, setSchema, TRACKING,
  type BodyMetric, type CardioLog, type Convention, type Equipment, type Exercise, type Muscle, type Session, type SessionExercise,
  type SessionType, type SetLog, type Tracking,
} from '@/lib/db/types';
import { sessionTotals } from '@/lib/domain/calc';
import { pace, speed } from '@/lib/domain/cardio';
import { loadTraining } from './training';

// CSV export (one file per record type, zipped) and import of the same files.
// Values use canonical units, named in the column header (weight_kg, distance_km, waist_cm…).

type Cell = string | number | boolean | null | undefined;

// ---------- Writing ----------

/** Escapes one cell. Text starting with = + - @ (or a tab/CR) gets a leading apostrophe so spreadsheets never run it as a formula. */
export function csvCell(v: Cell): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(Math.round(v * 1000) / 1000) : '';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  let s = v;
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const BOM = '﻿';

/** A complete CSV document: UTF-8 byte-order mark (so spreadsheets detect the encoding), CRLF line endings. */
export function toCsv(header: string[], rows: Cell[][]): string {
  return BOM + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

const WORKOUT_COLS = ['session_id', 'started_at', 'ended_at', 'workout', 'session_type', 'duration_min', 'exercises', 'working_sets', 'total_reps', 'volume_kg', 'notes'];
const SET_COLS = [
  'session_id', 'started_at', 'workout', 'session_type', 'exercise_order', 'exercise_id', 'exercise', 'primary_muscle', 'equipment', 'tracking',
  'convention', 'set_number', 'set_type', 'weight_kg', 'reps', 'duration_sec', 'rir', 'completed', 'completed_at', 'notes',
];
const CARDIO_COLS = ['id', 'date', 'activity', 'distance_km', 'duration_sec', 'pace_sec_per_km', 'speed_kmh', 'elevation_m', 'effort', 'notes'];
const BODY_COLS = ['id', 'date', 'weight_kg', ...MEASUREMENTS.map((m) => `${m}_cm`), 'custom', 'notes'];

export type CsvFiles = Record<'workouts.csv' | 'sets.csv' | 'cardio.csv' | 'body_metrics.csv', string>;

export async function buildCsvFiles(s: DataStore = store()): Promise<CsvFiles> {
  const t = await loadTraining();
  const sessions = [...t.sessions].filter((x) => x.status === 'completed').reverse();
  const workouts: Cell[][] = [];
  const sets: Cell[][] = [];
  for (const session of sessions) {
    const list = t.setsBySession.get(session.id) ?? [];
    const tot = sessionTotals(session, list);
    workouts.push([
      session.id, session.startedAt, session.endedAt, session.name, session.type, tot.durationSec == null ? null : Math.round(tot.durationSec / 60),
      tot.exercisesDone, tot.workingSets, tot.totalReps, Math.round(tot.volume * 10) / 10, session.notes,
    ]);
    for (const set of list) {
      const ex = session.exercises[set.exerciseOrder];
      sets.push([
        session.id, session.startedAt, session.name, session.type, set.exerciseOrder, set.exerciseId, ex?.name, ex?.primaryMuscle, ex?.equipment, ex?.tracking,
        set.convention, set.setNumber, set.drop && set.kind === 'working' ? 'drop' : set.kind, set.weightKg, set.reps, set.durationSec, set.rir, set.completed, set.completedAt, set.notes,
      ]);
    }
  }
  const cardio = (await s.cardio.all()).sort((a, b) => a.date.localeCompare(b.date)).map((c) => [
    c.id, c.date, c.activity, c.distanceKm, c.durationSec, c.paceSecPerKm, c.speedKmh, c.elevationM, c.effort, c.notes,
  ]);
  const body = (await s.bodyMetrics.all()).sort((a, b) => a.date.localeCompare(b.date)).map((b) => [
    b.id, b.date, b.weightKg, ...MEASUREMENTS.map((m) => b[m]), (b.custom ?? []).map((c) => `${c.name}=${c.valueCm}`).join('; '), b.notes,
  ]);
  return {
    'workouts.csv': toCsv(WORKOUT_COLS, workouts),
    'sets.csv': toCsv(SET_COLS, sets),
    'cardio.csv': toCsv(CARDIO_COLS, cardio),
    'body_metrics.csv': toCsv(BODY_COLS, body),
  };
}

export async function buildCsvZip(s: DataStore = store()): Promise<Blob> {
  const zip = new JSZip();
  for (const [name, content] of Object.entries(await buildCsvFiles(s))) zip.file(name, content);
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/zip' });
}

export const csvZipName = (date = new Date()) => `progress-csv-${date.toISOString().slice(0, 10)}.zip`;

// ---------- Reading ----------

/** RFC 4180 parser: quoted fields, escaped quotes, line breaks inside quotes, BOM. Detects comma or semicolon separators. */
export function parseCsv(text: string): { rows: string[][]; delimiter: ',' | ';' } {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const firstLine = src.slice(0, src.search(/\r?\n|$/));
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delimiter) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((x) => x !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x !== '')) rows.push(row);
  return { rows, delimiter };
}

type Row = Record<string, string>;
type Table = { kind: 'workouts' | 'sets' | 'cardio' | 'body'; rows: Row[]; decimalComma: boolean };

function detect(header: string[]): Table['kind'] | null {
  const h = new Set(header);
  if (h.has('set_number') && h.has('exercise')) return 'sets';
  if (h.has('working_sets') && h.has('started_at')) return 'workouts';
  if (h.has('activity') && h.has('distance_km')) return 'cardio';
  if (h.has('date') && (h.has('weight_kg') || h.has('waist_cm'))) return 'body';
  return null;
}

export function readTable(text: string): Table | null {
  const { rows, delimiter } = parseCsv(text);
  if (!rows.length) return null;
  const header = rows[0].map((x) => x.trim().toLowerCase());
  const kind = detect(header);
  if (!kind) return null;
  const unescape = (v: string) => (/^'[=+\-@\t\r]/.test(v) ? v.slice(1) : v);
  return {
    kind,
    decimalComma: delimiter === ';',
    rows: rows.slice(1).map((r) => Object.fromEntries(header.map((k, i) => [k, unescape((r[i] ?? '').trim())]))),
  };
}

const num = (v: string | undefined, comma: boolean) => {
  if (v === undefined || v === '') return null;
  const n = Number(comma ? v.replace(',', '.') : v);
  return Number.isFinite(n) ? n : NaN;
};
const isoDate = (v: string | undefined) => {
  if (!v) return null;
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T12:00:00` : v.replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};
const pick = <T extends string>(list: readonly T[], v: string | undefined, fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);

// ---------- Import plan ----------

export type CsvImportPlan = {
  exercises: Exercise[];
  sessions: Session[];
  sets: SetLog[];
  cardio: CardioLog[];
  body: BodyMetric[];
  duplicates: number;
  invalid: string[]; // "file row N"
  unknownFiles: string[];
};

export const planIsEmpty = (p: CsvImportPlan) => !p.sessions.length && !p.cardio.length && !p.body.length;

/** Reads .csv files (or the .zip made by the export) into a list of new records. Nothing is written yet. */
export async function planCsvImport(files: { name: string; text?: string; blob?: Blob }[], s: DataStore = store()): Promise<CsvImportPlan> {
  const sources: { name: string; text: string }[] = [];
  for (const f of files) {
    if (/\.zip$/i.test(f.name) && f.blob) {
      const zip = await JSZip.loadAsync(await f.blob.arrayBuffer());
      for (const entry of Object.values(zip.files)) if (!entry.dir && /\.csv$/i.test(entry.name)) sources.push({ name: entry.name, text: await entry.async('string') });
    } else sources.push({ name: f.name, text: f.text ?? (await f.blob!.text()) });
  }

  const plan: CsvImportPlan = { exercises: [], sessions: [], sets: [], cardio: [], body: [], duplicates: 0, invalid: [], unknownFiles: [] };
  const tables: (Table & { name: string })[] = [];
  for (const src of sources) {
    const table = readTable(src.text);
    if (table) tables.push({ ...table, name: src.name });
    else plan.unknownFiles.push(src.name);
  }

  const [existingSessions, existingCardio, existingBody, exercises] = await Promise.all([s.sessions.all(), s.cardio.all(), s.bodyMetrics.all(), s.exercises.all()]);

  // Workouts: built from sets.csv, with end time and notes from workouts.csv when present.
  const workoutInfo = new Map<string, Row>();
  for (const t of tables.filter((x) => x.kind === 'workouts')) for (const r of t.rows) if (r.session_id) workoutInfo.set(r.session_id, r);
  const sessionIds = new Set(existingSessions.map((x) => x.id));
  const sessionKeys = new Set(existingSessions.map((x) => `${x.startedAt.slice(0, 16)}|${x.name.toLowerCase()}`));
  const exById = new Map(exercises.map((e) => [e.id, e]));
  const exByName = new Map(exercises.map((e) => [e.name.toLowerCase(), e]));
  for (const e of exercises) for (const n of Object.values(e.names ?? {})) exByName.set(n.toLowerCase(), e);

  const exerciseFor = (r: Row): Exercise => {
    const found = exById.get(r.exercise_id) ?? exByName.get((r.exercise ?? '').toLowerCase());
    if (found) return found;
    const now = nowIso();
    const ex: Exercise = {
      id: uid(), name: (r.exercise || 'Exercise').slice(0, 80), description: '',
      primaryMuscle: pick<Muscle>(MUSCLES, r.primary_muscle, 'chest'), secondaryMuscles: [],
      equipment: pick<Equipment>(EQUIPMENT, r.equipment, 'other'), category: 'compound',
      tracking: pick<Tracking>(TRACKING, r.tracking, 'weight_reps'), defaultConvention: pick<Convention>(CONVENTIONS, r.convention, 'total'),
      custom: true, archived: false, createdAt: now, updatedAt: now,
    };
    exById.set(ex.id, ex);
    exByName.set(ex.name.toLowerCase(), ex);
    plan.exercises.push(ex);
    return ex;
  };

  for (const t of tables.filter((x) => x.kind === 'sets')) {
    const groups = new Map<string, { rows: Row[]; line: number }>();
    t.rows.forEach((r, i) => {
      const key = r.session_id || `${r.started_at}|${r.workout}`;
      const g = groups.get(key);
      if (g) g.rows.push(r);
      else groups.set(key, { rows: [r], line: i + 2 });
    });
    for (const { rows, line } of groups.values()) {
      const first = rows[0];
      const startedAt = isoDate(first.started_at);
      if (!startedAt) { plan.invalid.push(`${t.name} row ${line}`); continue; }
      const name = (first.workout || 'Workout').slice(0, 80);
      const id = first.session_id || uid();
      const dupKey = `${startedAt.slice(0, 16)}|${name.toLowerCase()}`;
      if (sessionIds.has(id) || sessionKeys.has(dupKey)) { plan.duplicates++; continue; }

      const exercisesInSession: SessionExercise[] = [];
      const orderMap = new Map<string, number>();
      const sets: SetLog[] = [];
      let bad = false;
      for (const r of rows) {
        const orderKey = r.exercise_order !== '' && r.exercise_order !== undefined ? r.exercise_order : r.exercise;
        let order = orderMap.get(orderKey);
        const ex = exerciseFor(r);
        if (order === undefined) {
          order = exercisesInSession.length;
          orderMap.set(orderKey, order);
          exercisesInSession.push({
            exerciseId: ex.id, name: r.exercise || ex.name, primaryMuscle: ex.primaryMuscle, secondaryMuscles: ex.secondaryMuscles,
            equipment: ex.equipment, tracking: ex.tracking, convention: pick<Convention>(CONVENTIONS, r.convention, ex.defaultConvention), repMin: 8, repMax: 12, restSec: 120,
          });
        }
        const weight = num(r.weight_kg, t.decimalComma);
        const reps = num(r.reps, t.decimalComma);
        const candidate = {
          id: uid(), sessionId: id, exerciseId: ex.id, exerciseOrder: order,
          setNumber: Math.max(1, Math.round(num(r.set_number, false) ?? sets.filter((x) => x.exerciseOrder === order).length + 1)),
          weightKg: weight, reps: reps === null ? null : Math.round(reps), durationSec: num(r.duration_sec, t.decimalComma),
          rir: num(r.rir, false), kind: r.set_type === 'warmup' ? 'warmup' : 'working', ...(r.set_type === 'drop' ? { drop: true } : {}),
          convention: exercisesInSession[order].convention,
          completed: r.completed ? r.completed.toLowerCase() !== 'false' : true, completedAt: isoDate(r.completed_at) ?? startedAt,
          notes: r.notes || undefined,
        };
        const parsed = setSchema.safeParse(candidate);
        if (!parsed.success) { bad = true; break; }
        sets.push(parsed.data);
      }
      const info = workoutInfo.get(first.session_id ?? '');
      const lastSet = sets.map((x) => x.completedAt ?? '').sort().at(-1);
      const endedAt = isoDate(info?.ended_at) ?? (lastSet && lastSet > startedAt ? lastSet : startedAt);
      const session = sessionSchema.safeParse({
        id, name, type: pick<SessionType>(SESSION_TYPES, first.session_type, 'medium'), startedAt, endedAt, status: 'completed',
        durationSec: Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 1000), notes: info?.notes || undefined, exercises: exercisesInSession,
      });
      if (bad || !session.success) { plan.invalid.push(`${t.name} row ${line}`); continue; }
      sessionIds.add(id);
      sessionKeys.add(dupKey);
      plan.sessions.push(session.data);
      plan.sets.push(...sets);
    }
  }

  // Cardio: duplicates are the same id, or the same activity, minute, distance and duration.
  const cardioKey = (c: Pick<CardioLog, 'activity' | 'date' | 'distanceKm' | 'durationSec'>) => `${c.activity}|${c.date.slice(0, 16)}|${c.distanceKm.toFixed(2)}|${Math.round(c.durationSec)}`;
  const cardioIds = new Set(existingCardio.map((c) => c.id));
  const cardioKeys = new Set(existingCardio.map(cardioKey));
  for (const t of tables.filter((x) => x.kind === 'cardio')) {
    t.rows.forEach((r, i) => {
      const distanceKm = num(r.distance_km, t.decimalComma) ?? NaN;
      const durationSec = num(r.duration_sec, t.decimalComma) ?? NaN;
      const date = isoDate(r.date);
      const parsed = cardioSchema.safeParse({
        id: r.id || uid(), activity: r.activity, date, distanceKm, durationSec,
        paceSecPerKm: pace(distanceKm, durationSec), speedKmh: speed(distanceKm, durationSec),
        elevationM: num(r.elevation_m, t.decimalComma), effort: num(r.effort, false), notes: r.notes || undefined,
      });
      if (!parsed.success) { plan.invalid.push(`${t.name} row ${i + 2}`); return; }
      const c = parsed.data;
      if (cardioIds.has(c.id) || cardioKeys.has(cardioKey(c))) { plan.duplicates++; return; }
      cardioIds.add(c.id);
      cardioKeys.add(cardioKey(c));
      plan.cardio.push(c);
    });
  }

  // Body metrics: duplicates are the same id, or the same day with the same values.
  const bodyKey = (b: BodyMetric) => `${b.date.slice(0, 10)}|${b.weightKg ?? ''}|${MEASUREMENTS.map((m) => b[m] ?? '').join('|')}`;
  const bodyIds = new Set(existingBody.map((b) => b.id));
  const bodyKeys = new Set(existingBody.map(bodyKey));
  for (const t of tables.filter((x) => x.kind === 'body')) {
    t.rows.forEach((r, i) => {
      const custom = (r.custom ?? '').split(';').map((x) => x.trim()).filter(Boolean).map((x) => {
        const [n, v] = x.split('=');
        return { name: (n ?? '').trim().slice(0, 40), valueCm: num(v?.trim(), t.decimalComma) ?? NaN };
      });
      const parsed = bodyMetricSchema.safeParse({
        id: r.id || uid(), date: isoDate(r.date), weightKg: num(r.weight_kg, t.decimalComma),
        ...Object.fromEntries(MEASUREMENTS.map((m) => [m, num(r[`${m}_cm`], t.decimalComma)])),
        custom: custom.length ? custom : undefined, notes: r.notes || undefined,
      });
      if (!parsed.success) { plan.invalid.push(`${t.name} row ${i + 2}`); return; }
      const b = parsed.data;
      if (bodyIds.has(b.id) || bodyKeys.has(bodyKey(b))) { plan.duplicates++; return; }
      bodyIds.add(b.id);
      bodyKeys.add(bodyKey(b));
      plan.body.push(b);
    });
  }
  return plan;
}

/** Writes an import plan in one transaction. Records that appeared meanwhile (same id) are skipped. */
export async function applyCsvImport(plan: CsvImportPlan, s: DataStore = store()) {
  await s.transaction(async () => {
    const fresh = async <T extends { id: string }>(list: T[], get: (id: string) => Promise<unknown>) => {
      const out: T[] = [];
      for (const r of list) if (!(await get(r.id))) out.push(r);
      return out;
    };
    await s.exercises.bulkPut(await fresh(plan.exercises, (id) => s.exercises.get(id)));
    const sessions = await fresh(plan.sessions, (id) => s.sessions.get(id));
    const keep = new Set(sessions.map((x) => x.id));
    await s.sessions.bulkPut(sessions);
    await s.sets.bulkPut(plan.sets.filter((x) => keep.has(x.sessionId)));
    await s.cardio.bulkPut(await fresh(plan.cardio, (id) => s.cardio.get(id)));
    await s.bodyMetrics.bulkPut(await fresh(plan.body, (id) => s.bodyMetrics.get(id)));
  });
}
