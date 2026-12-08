import { freshStore, session, set } from './helpers';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defaultPreferences } from '@/lib/db/defaults';
import type { CardioLog } from '@/lib/db/types';
import {
  BACKUP_VERSION, BackupError, base64ToBlob, blobToBase64, buildBackup, clearAllData, parseBackup, previewRestore, recordCounts, resetPreferences, restoreBackup,
} from '@/lib/data/backup';
import { applyCsvImport, buildCsvFiles, csvCell, parseCsv, planCsvImport, readTable, toCsv } from '@/lib/data/csv';
import { addSampleData, removeSampleData } from '@/lib/data/sample';
import { ensureBuiltIns } from '@/lib/data/seed';

let ctx: Awaited<ReturnType<typeof freshStore>>;
beforeEach(async () => { ctx = await freshStore(); });
afterEach(async () => { await ctx.close(); });

const run = (over: Partial<CardioLog> = {}): CardioLog => ({
  id: `c${Math.random()}`, activity: 'run', date: '2026-11-02T09:00:00.000Z', distanceKm: 5, durationSec: 1500, paceSecPerKm: 300, speedKmh: 12, ...over,
});

async function seed() {
  const { s } = ctx;
  await s.prefs.put({ ...defaultPreferences('en'), onboarded: true, weightUnit: 'lb' });
  await s.sessions.put(session({ id: 'w1', notes: 'Felt "strong", good day' }));
  await s.sets.bulkPut([set({ id: 'a', sessionId: 'w1' }), set({ id: 'b', sessionId: 'w1', setNumber: 2, reps: 8 })]);
  await s.cardio.put(run({ id: 'r1' }));
  await s.bodyMetrics.put({ id: 'b1', date: '2026-11-01T07:00:00.000Z', weightKg: 80, waist: 85 });
  await s.photos.put({ id: 'p1', date: '2026-11-01T07:00:00.000Z', blob: new Blob([new Uint8Array([1, 2, 3, 250])], { type: 'image/jpeg' }), mime: 'image/jpeg', width: 10, height: 10, category: 'front' });
}

describe('JSON backup', () => {
  it('encodes binary data losslessly', async () => {
    const bytes = new Uint8Array(70_000).map((_, i) => i % 256);
    const back = base64ToBlob(await blobToBase64(new Blob([bytes])), 'image/jpeg');
    expect(new Uint8Array(await back.arrayBuffer())).toEqual(bytes);
  });

  it('round-trips everything, photos included, with replace', async () => {
    await seed();
    const json = JSON.stringify(await buildBackup());
    const parsed = parseBackup(json);
    expect(parsed.counts).toMatchObject({ sessions: 1, sets: 2, cardio: 1, bodyMetrics: 1, photos: 1 });

    await clearAllData();
    expect((await recordCounts()).sessions).toBe(0);
    await restoreBackup(parsed, 'replace');
    const counts = await recordCounts();
    expect(counts).toMatchObject({ sessions: 1, sets: 2, cardio: 1, bodyMetrics: 1, photos: 1, photoBytes: 4 });
    expect((await ctx.s.sessions.get('w1'))?.notes).toBe('Felt "strong", good day');
    expect((await ctx.s.prefs.get('prefs'))?.weightUnit).toBe('lb');
    const photo = await ctx.s.photos.get('p1');
    expect(new Uint8Array(await photo!.blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 250]));
  });

  it('merge adds only missing records and never duplicates', async () => {
    await seed();
    const parsed = parseBackup(JSON.stringify(await buildBackup()));
    await ctx.s.cardio.delete('r1');
    await ctx.s.cardio.put(run({ id: 'r2', date: '2026-11-05T09:00:00.000Z' }));
    await ctx.s.prefs.put({ ...defaultPreferences('fr'), onboarded: true });

    const preview = await previewRestore(parsed);
    expect(preview.added.cardio).toBe(1);
    expect(preview.existing.sessions).toBe(1);

    await restoreBackup(parsed, 'merge');
    await restoreBackup(parsed, 'merge'); // twice: still no duplicates
    expect(await ctx.s.cardio.count()).toBe(2);
    expect(await ctx.s.sets.count()).toBe(2);
    expect((await ctx.s.prefs.get('prefs'))?.language).toBe('fr'); // settings are kept in merge mode
  });

  it('rejects files that are not valid backups', async () => {
    await seed();
    const good = await buildBackup();
    const code = (text: string) => { try { parseBackup(text); return 'ok'; } catch (e) { return (e as BackupError).code; } };
    expect(code('not json')).toBe('not_json');
    expect(code('{"hello":1}')).toBe('not_backup');
    expect(code(JSON.stringify({ ...good, version: BACKUP_VERSION + 1 }))).toBe('newer_version');
    expect(code(JSON.stringify({ ...good, data: { ...good.data, sets: [{ ...good.data.sets[0], reps: -4 }] } }))).toBe('invalid');
    expect(code(JSON.stringify({ ...good, data: { ...good.data, sets: [{ ...good.data.sets[0], sessionId: 'nope' }] } }))).toBe('invalid');
    expect(code(JSON.stringify({ ...good, data: { ...good.data, cardio: [good.data.cardio[0], good.data.cardio[0]] } }))).toBe('invalid');
    expect(code(JSON.stringify(good))).toBe('ok');
  });

  it('a failed restore leaves existing data untouched', async () => {
    await seed();
    const parsed = parseBackup(JSON.stringify(await buildBackup()));
    // Corrupt one record after validation so the write fails inside the transaction.
    (parsed.data.sets as unknown[]).push({ id: undefined });
    await expect(restoreBackup(parsed, 'replace')).rejects.toBeTruthy();
    expect(await ctx.s.sessions.count()).toBe(1);
    expect(await ctx.s.cardio.count()).toBe(1);
  });

  it('reset preferences keeps data, language and onboarding', async () => {
    await seed();
    await ctx.s.prefs.put({ ...defaultPreferences('fr'), onboarded: true, weeklyTarget: 6, lastBackupAt: '2026-11-01T00:00:00.000Z' });
    await resetPreferences();
    const p = await ctx.s.prefs.get('prefs');
    expect(p).toMatchObject({ language: 'fr', onboarded: true, weeklyTarget: 3, lastBackupAt: '2026-11-01T00:00:00.000Z' });
    expect(await ctx.s.sessions.count()).toBe(1);
  });
});

describe('CSV', () => {
  it('escapes cells and neutralises formulas', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line\nbreak')).toBe('"line\nbreak"');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+33 6')).toBe("'+33 6");
    expect(csvCell(-12.5)).toBe('-12.5'); // real numbers are not touched
    expect(csvCell(null)).toBe('');
    expect(toCsv(['a'], [['é']]).startsWith('﻿a\r\n')).toBe(true);
  });

  it('parses quotes, line breaks, BOM and semicolon files', () => {
    expect(parseCsv('﻿a,b\r\n"x, y","say ""hi""\nthere"\r\n').rows).toEqual([['a', 'b'], ['x, y', 'say "hi"\nthere']]);
    const semi = readTable('date;weight_kg\n2026-11-01;80,5\n');
    expect(semi?.kind).toBe('body');
    expect(semi?.decimalComma).toBe(true);
    expect(readTable("activity,distance_km,date\n'=1+1,5,2026-11-01")?.rows[0].activity).toBe('=1+1');
  });

  it('exports and re-imports workouts, cardio and body metrics without duplicates', async () => {
    await ensureBuiltIns();
    await seed();
    const files = await buildCsvFiles();
    expect(files['sets.csv'].split('\r\n').filter(Boolean)).toHaveLength(3);
    expect(files['workouts.csv']).toContain('"Felt ""strong"", good day"');

    // Same device: everything is a duplicate.
    const again = await planCsvImport(Object.entries(files).map(([name, text]) => ({ name, text })));
    expect(again.sessions.length + again.cardio.length + again.body.length).toBe(0);
    expect(again.duplicates).toBe(3);

    // Empty device: everything comes back.
    await clearAllData();
    await ensureBuiltIns();
    const plan = await planCsvImport(Object.entries(files).map(([name, text]) => ({ name, text })));
    expect(plan).toMatchObject({ invalid: [], unknownFiles: [] });
    expect(plan.sessions).toHaveLength(1);
    expect(plan.sets).toHaveLength(2);
    expect(plan.sessions[0].notes).toBe('Felt "strong", good day');
    await applyCsvImport(plan);
    await applyCsvImport(plan); // applying twice is harmless
    expect(await ctx.s.sessions.count()).toBe(1);
    expect(await ctx.s.sets.count()).toBe(2);
    expect(await ctx.s.cardio.count()).toBe(1);
    expect((await ctx.s.bodyMetrics.all())[0]).toMatchObject({ weightKg: 80, waist: 85 });
  });

  it('imports hand-made files, creating unknown exercises and reporting bad rows', async () => {
    await ensureBuiltIns();
    const sets = 'started_at,workout,exercise,set_number,weight_kg,reps\n2026-10-01 18:00,Pull,Leg Press,1,100,10\n2026-10-01 18:00,Pull,Zercher Lunge,1,40,8\n2026-10-03,Push,Leg Press,1,abc,10\n';
    const cardio = 'date;activity;distance_km;duration_sec\n2026-10-02;run;5,2;1600\n2026-10-02;swim;1;600\n';
    const plan = await planCsvImport([{ name: 'sets.csv', text: sets }, { name: 'cardio.csv', text: cardio }, { name: 'notes.csv', text: 'foo,bar\n1,2' }]);
    expect(plan.sessions).toHaveLength(1);
    expect(plan.sessions[0].exercises.map((e) => e.name)).toEqual(['Leg Press', 'Zercher Lunge']);
    expect(plan.exercises.map((e) => e.name)).toEqual(['Zercher Lunge']); // Leg Press matched the built-in
    expect(plan.cardio[0]).toMatchObject({ distanceKm: 5.2, paceSecPerKm: 1600 / 5.2 });
    expect(plan.invalid).toEqual(['sets.csv row 4', 'cardio.csv row 3']);
    expect(plan.unknownFiles).toEqual(['notes.csv']);
  });
});

describe('sample data', () => {
  it('spans about ten weeks and is removed without touching user records', async () => {
    await ensureBuiltIns();
    await ctx.s.cardio.put(run({ id: 'mine' }));
    await addSampleData('en');
    const sessions = await ctx.s.sessions.all();
    const days = (Math.max(...sessions.map((x) => Date.parse(x.startedAt))) - Math.min(...sessions.map((x) => Date.parse(x.startedAt)))) / 86_400_000;
    expect(days).toBeGreaterThan(7 * 8);
    expect(days).toBeLessThan(7 * 12);
    await removeSampleData();
    expect(await ctx.s.sessions.count()).toBe(0);
    expect((await ctx.s.cardio.all()).map((c) => c.id)).toEqual(['mine']);
  });
});
