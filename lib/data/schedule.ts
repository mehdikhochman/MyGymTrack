import { store, uid } from '@/lib/db';
import { scheduleSchema, type ScheduleEntry } from '@/lib/db/types';
import { pruneOverrides, type Override } from '@/lib/domain/schedule';
import { getPrefs, updatePrefs } from './prefs';

export function newEntry(weekday: number, order: number, partial: Partial<ScheduleEntry> = {}): ScheduleEntry {
  return { id: uid(), weekday, kind: 'workout', order, active: true, ...partial };
}

export async function saveEntry(entry: ScheduleEntry) {
  await store().schedule.put(scheduleSchema.parse(entry));
}

export const deleteEntry = (id: string) => store().schedule.delete(id);

async function setOverrides(fn: (o: Override[]) => Override[]) {
  const prefs = await getPrefs();
  await updatePrefs({ overrides: pruneOverrides(fn(prefs.overrides ?? [])) });
}

/** Skip a planned item for one day only. */
export const skipPlanned = (date: string, entryId: string) =>
  setOverrides((o) => [...o.filter((x) => !(x.date === date && x.entryId === entryId && x.action === 'skip')), { date, entryId, action: 'skip' }]);

/** Undo a skip or a move made for that day. */
export const restorePlanned = (date: string, entryId: string) =>
  setOverrides((o) => o.filter((x) => !(x.entryId === entryId && (x.date === date || x.to === date))));

/** Move a planned item from one day to another (one time only). */
export const movePlanned = (date: string, entryId: string, to: string) =>
  setOverrides((o) => [...o.filter((x) => !(x.date === date && x.entryId === entryId)), { date, entryId, action: 'move', to }]);
