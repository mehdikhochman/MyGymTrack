// Dates: records keep UTC ISO timestamps; days and weeks are computed in the device's local timezone.
// Weeks start on Monday.

/** "2026-12-08" for the local calendar day of a timestamp. */
export function dayKey(d: Date | string) {
  const date = typeof d === 'string' ? new Date(d) : d;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Local midnight of a day key. */
export const fromDayKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function addDays(d: Date, n: number) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Monday 00:00 (local) of the week containing d. */
export function startOfWeek(d: Date) {
  const day = startOfDay(d);
  const dow = (day.getDay() + 6) % 7; // Monday = 0
  return addDays(day, -dow);
}

export const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);

/** 0 = Monday … 6 = Sunday. */
export const weekday = (d: Date) => (d.getDay() + 6) % 7;

export const weekKey = (d: Date | string) => dayKey(startOfWeek(typeof d === 'string' ? new Date(d) : d));

export type RangeKey = '7d' | '30d' | '90d' | '6m' | '1y' | 'all';
export const RANGES: RangeKey[] = ['7d', '30d', '90d', '6m', '1y', 'all'];

/** Start of a "last N" range ending now (null = all time). */
export function rangeStart(range: RangeKey, now = new Date()): Date | null {
  const today = startOfDay(now);
  switch (range) {
    case '7d': return addDays(today, -6);
    case '30d': return addDays(today, -29);
    case '90d': return addDays(today, -89);
    case '6m': { const d = new Date(today); d.setMonth(d.getMonth() - 6); return d; }
    case '1y': { const d = new Date(today); d.setFullYear(d.getFullYear() - 1); return d; }
    case 'all': return null;
  }
}

export const inRange = (iso: string, from: Date | null, to?: Date) => {
  const t = new Date(iso).getTime();
  return (!from || t >= from.getTime()) && (!to || t < to.getTime());
};

export const hoursBetween = (a: string | Date, b: string | Date) =>
  (new Date(b).getTime() - new Date(a).getTime()) / 3_600_000;

/** Value for an <input type="datetime-local"> from an ISO timestamp, in local time. */
export function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const fromLocalInput = (value: string) => new Date(value).toISOString();
