import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { freshStore } from './helpers'; // first: installs fake IndexedDB before Dexie loads
import type { CardioLog } from '@/lib/db/types';
import { aggregatePace, cardioRecords, fastestAround, pace, speed, totals, weeklyDistance } from '@/lib/domain/cardio';
import { netChange, rollingAverage } from '@/lib/domain/body';
import { paceToUnit, speedToUnit } from '@/lib/domain/units';
import { saveCardio } from '@/lib/data/cardio';
import { hasValues, saveBodyMetric } from '@/lib/data/body';
import { scaledSize } from '@/lib/data/photos';

const log = (over: Partial<CardioLog>): CardioLog => ({
  id: Math.random().toString(36), activity: 'run', date: new Date(2026, 11, 8, 7).toISOString(), distanceKm: 5, durationSec: 1500,
  paceSecPerKm: null, speedKmh: null, ...over,
});

describe('pace and speed', () => {
  it('pace = duration / distance; speed = distance / hours', () => {
    expect(pace(5, 1500)).toBe(300); // 5:00 /km
    expect(speed(5, 1500)).toBe(12);
  });
  it('never returns NaN or Infinity', () => {
    expect(pace(0, 1500)).toBeNull();
    expect(speed(5, 0)).toBeNull();
  });
  it('converts to miles', () => {
    expect(paceToUnit(300, 'mi')).toBeCloseTo(482.8, 1); // 8:03 /mi
    expect(speedToUnit(16.09344, 'mi')).toBeCloseTo(10);
  });
  it('aggregates pace as total time over total distance, not a mean of paces', () => {
    const logs = [log({ distanceKm: 10, durationSec: 3000 }), log({ distanceKm: 2, durationSec: 840 })]; // 5:00 and 7:00 /km
    expect(aggregatePace(logs)).toBe(320); // 3840 s / 12 km, not 360
  });
});

describe('cardio totals and records', () => {
  const logs = [
    log({ date: new Date(2026, 11, 7, 7).toISOString(), distanceKm: 5, durationSec: 1500 }),
    log({ date: new Date(2026, 11, 9, 7).toISOString(), distanceKm: 10, durationSec: 3300 }),
    log({ date: new Date(2026, 11, 2, 7).toISOString(), distanceKm: 5.2, durationSec: 1480 }),
    log({ activity: 'ride', date: new Date(2026, 11, 8, 7).toISOString(), distanceKm: 40, durationSec: 5400 }),
  ];
  it('keeps running and cycling distance separate per week', () => {
    const runs = weeklyDistance(logs, 'run');
    expect(runs.get('2026-12-07')).toBe(15);
    expect(runs.get('2026-11-30')).toBe(5.2);
    expect(weeklyDistance(logs, 'ride').get('2026-12-07')).toBe(40);
  });
  it('totals distance, time and count', () => {
    expect(totals(logs.filter((l) => l.activity === 'run'))).toMatchObject({ count: 3, distanceKm: 20.2, durationSec: 6280 });
  });
  it('finds the longest activity and best week', () => {
    const r = cardioRecords(logs, 'run');
    expect(r.longest?.distanceKm).toBe(10);
    expect(r.bestWeek).toEqual({ week: '2026-12-07', km: 15 });
  });
  it('compares speed only between similar distances', () => {
    expect(fastestAround(logs, 'run', 5)?.distanceKm).toBe(5.2); // 4:45/km beats 5:00/km
    expect(fastestAround(logs, 'run', 21.1)).toBeNull(); // no inferred half-marathon split
  });
});

describe('body metric trends', () => {
  const pts = [
    { date: '2026-12-01T07:00:00.000Z', value: 80 },
    { date: '2026-12-03T07:00:00.000Z', value: 79 },
    { date: '2026-12-09T07:00:00.000Z', value: 78 },
  ];
  it('averages the values of the previous 7 days', () => {
    const avg = rollingAverage(pts);
    expect(avg.map((p) => p.value)).toEqual([80, 79.5, 78.5]);
  });
  it('reports the net change over the period', () => {
    expect(netChange(pts)).toBe(-2);
    expect(netChange(pts.slice(0, 1))).toBeNull();
  });
});

describe('storage of cardio, body and photos', () => {
  let close: () => Promise<void>;
  beforeEach(async () => { ({ close } = await freshStore()); });
  afterEach(async () => close());

  it('recomputes pace and speed when saving an activity', async () => {
    const { store } = await import('@/lib/db');
    const id = await saveCardio({ activity: 'run', date: new Date().toISOString(), distanceKm: 10, durationSec: 3000 });
    const saved = await store().cardio.get(id);
    expect(saved?.paceSecPerKm).toBe(300);
    expect(saved?.speedKmh).toBe(12);
  });

  it('rejects empty body entries and invalid values', async () => {
    expect(hasValues({ weightKg: null })).toBe(false);
    expect(hasValues({ waist: 80 })).toBe(true);
    await expect(saveBodyMetric({ date: new Date().toISOString(), weightKg: -5 })).rejects.toThrow();
  });

  it('scales photos down to at most 1600 px on the long side, never up', () => {
    expect(scaledSize(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(scaledSize(800, 600)).toEqual({ width: 800, height: 600 });
  });
});
