import { startOfWeek } from './dates';

// Block periodisation: a few build weeks, then one easy (deload) week.
// Weeks are calendar weeks (Monday to Sunday) counted from the week the block started.

export type ProgramPhase = 'learn' | 'build' | 'deload' | 'done';

export type BlockShape = { learnWeeks: number; buildWeeks: number; deloadWeeks: number };

export function programWeek(startedAt: string, now: Date, shape: BlockShape) {
  const start = startOfWeek(new Date(startedAt)).getTime();
  const current = startOfWeek(now).getTime();
  // Round: daylight-saving changes make a week 167 or 169 hours long.
  const week = Math.max(1, Math.round((current - start) / (7 * 86_400_000)) + 1);
  const total = shape.buildWeeks + shape.deloadWeeks;
  const phase: ProgramPhase = week <= shape.learnWeeks ? 'learn' : week <= shape.buildWeeks ? 'build' : week <= total ? 'deload' : 'done';
  return { week, total, phase };
}

/** Easy-week volume: half the sets, rounded up, at least one. */
export const deloadSets = (sets: number) => Math.max(1, Math.ceil(sets / 2));
