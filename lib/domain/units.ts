// Unit conversion. Values are stored canonically (kg, km, cm, seconds) and converted only for display/input,
// so switching units never changes stored history or creates false records.

export type WeightUnit = 'kg' | 'lb';
export type DistanceUnit = 'km' | 'mi';
export type LengthUnit = 'cm' | 'in';

export const KG_PER_LB = 0.45359237; // exact, by definition
export const KM_PER_MI = 1.609344; // exact
export const CM_PER_IN = 2.54; // exact

export const kgToUnit = (kg: number, unit: WeightUnit) => (unit === 'kg' ? kg : kg / KG_PER_LB);
export const unitToKg = (value: number, unit: WeightUnit) => (unit === 'kg' ? value : value * KG_PER_LB);
export const kmToUnit = (km: number, unit: DistanceUnit) => (unit === 'km' ? km : km / KM_PER_MI);
export const unitToKm = (value: number, unit: DistanceUnit) => (unit === 'km' ? value : value * KM_PER_MI);
export const cmToUnit = (cm: number, unit: LengthUnit) => (unit === 'cm' ? cm : cm / CM_PER_IN);
export const unitToCm = (value: number, unit: LengthUnit) => (unit === 'cm' ? value : value * CM_PER_IN);

/** Rounds for display only (never stored). */
export const roundTo = (n: number, decimals: number) => {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
};

/** Weight shown to the user: kg with up to 2 decimals (1.25 plates), lb with 1. */
export const displayWeight = (kg: number, unit: WeightUnit) => roundTo(kgToUnit(kg, unit), unit === 'kg' ? 2 : 1);

/** Canonical comparison key for weights: two weights are "the same" if equal to 0.01 kg. */
export const weightKey = (kg: number) => Math.round(kg * 100);
export const sameWeight = (a: number, b: number) => weightKey(a) === weightKey(b);
export const heavier = (a: number, b: number) => weightKey(a) > weightKey(b);

/** Pace: seconds per km stored; displayed per km or per mile. */
export const paceToUnit = (secPerKm: number, unit: DistanceUnit) => (unit === 'km' ? secPerKm : secPerKm * KM_PER_MI);
export const unitToPace = (secPerUnit: number, unit: DistanceUnit) => (unit === 'km' ? secPerUnit : secPerUnit / KM_PER_MI);
export const speedToUnit = (kmh: number, unit: DistanceUnit) => (unit === 'km' ? kmh : kmh / KM_PER_MI);

/** "4:05" from 245 seconds; "1:02:03" past an hour. */
export function formatDuration(totalSec: number) {
  const s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

/** Parses "45", "45:30", "1:05:00" (minutes, mm:ss, h:mm:ss) into seconds; null when invalid. */
export function parseDuration(input: string): number | null {
  const parts = input.trim().split(':').map((p) => p.trim());
  if (!parts.length || parts.some((p) => p === '' || !/^\d+(\.\d+)?$/.test(p))) return null;
  const nums = parts.map(Number);
  if (nums.length === 1) return Math.round(nums[0] * 60);
  if (nums.length === 2) return nums[1] < 60 ? Math.round(nums[0] * 60 + nums[1]) : null;
  if (nums.length === 3) return nums[1] < 60 && nums[2] < 60 ? Math.round(nums[0] * 3600 + nums[1] * 60 + nums[2]) : null;
  return null;
}

/** Parses a decimal typed with "." or "," ; null when empty or invalid. */
export function parseDecimal(input: string): number | null {
  const v = input.trim().replace(',', '.');
  if (v === '' || !/^-?\d*\.?\d*$/.test(v) || v === '.' || v === '-') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
