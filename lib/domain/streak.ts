import { addDays, dayKey, startOfWeek } from './dates';

// Consistency streak = consecutive weeks (Monday-Sunday) meeting the weekly training target.
// Rest days never break it, and the current week only counts once met (it is never marked as failed).

export function weeklyStreak(activityDates: string[], target: number, now = new Date()) {
  const perWeek = new Map<string, number>();
  for (const iso of activityDates) {
    const wk = dayKey(startOfWeek(new Date(iso)));
    perWeek.set(wk, (perWeek.get(wk) ?? 0) + 1);
  }
  const thisWeekStart = startOfWeek(now);
  const thisWeek = perWeek.get(dayKey(thisWeekStart)) ?? 0;
  const met = (wk: Date) => (perWeek.get(dayKey(wk)) ?? 0) >= target;

  let current = met(thisWeekStart) ? 1 : 0;
  for (let w = addDays(thisWeekStart, -7); met(w); w = addDays(w, -7)) current++;

  // Longest run over all weeks with data, the unfinished current week included only if met.
  const weeks = [...perWeek.keys()].sort();
  let longest = 0, run = 0;
  let prev: string | null = null;
  for (const wk of weeks) {
    const isMet = (perWeek.get(wk) ?? 0) >= target;
    const consecutive = prev !== null && dayKey(addDays(new Date(`${prev}T00:00:00`), 7)) === wk;
    run = isMet ? (consecutive ? run + 1 : 1) : 0;
    if (!isMet) prev = null; else prev = wk;
    longest = Math.max(longest, run);
  }
  return { current, longest: Math.max(longest, current), thisWeek, target, metThisWeek: thisWeek >= target };
}
