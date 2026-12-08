import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { ProgressDB, SCHEMA_VERSION } from '@/lib/db/schema';

describe('database migrations', () => {
  it('upgrades a version 1 database to the current schema without losing data', async () => {
    const name = `migrate-${Date.now()}`;
    // Create a v1 database with records missing fields added later.
    const v1 = new Dexie(name);
    v1.version(1).stores({
      exercises: 'id, primaryMuscle', templates: 'id', sessions: 'id, status, startedAt, templateId', sets: 'id, sessionId, exerciseId',
      cardio: 'id, activity, date', bodyMetrics: 'id, date', photos: 'id, date', schedule: 'id, weekday', goals: 'id, status', prefs: 'id',
    });
    await v1.open();
    await v1.table('sets').put({ id: 'a', sessionId: 's', exerciseId: 'e', exerciseOrder: 0, setNumber: 1, weightKg: 50, reps: 5, completed: true });
    await v1.table('templates').put({ id: 't', name: 'Old', exercises: [], defaultRestSec: 90, createdAt: 'x', updatedAt: 'x' });
    v1.close();

    const db = new ProgressDB(name);
    await db.open();
    expect(db.verno).toBe(SCHEMA_VERSION);
    const set = await db.sets.get('a');
    expect(set?.kind).toBe('working');
    expect(set?.convention).toBe('total');
    expect(set?.weightKg).toBe(50);
    expect((await db.templates.get('t'))?.archived).toBe(false);
    // The index added in v2 is usable.
    expect(await db.sets.where('completedAt').above('').count()).toBe(0);
    db.close();
    await Dexie.delete(name);
  });
});
