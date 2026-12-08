// Body metric trends. A rolling average smooths day-to-day fluctuation (water, food, time of day).

export type DatedValue = { date: string; value: number };

/** Mean of the values in the `days` days up to and including each point (time-based, not count-based). */
export function rollingAverage(points: DatedValue[], days = 7): DatedValue[] {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const span = days * 86_400_000;
  return sorted.map((p, i) => {
    const t = Date.parse(p.date);
    let sum = 0, n = 0;
    for (let j = i; j >= 0 && t - Date.parse(sorted[j].date) < span; j--) { sum += sorted[j].value; n++; }
    return { date: p.date, value: sum / n };
  });
}

/** Difference between the last and first value (null with fewer than two points). */
export function netChange(points: DatedValue[]) {
  if (points.length < 2) return null;
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  return sorted[sorted.length - 1].value - sorted[0].value;
}
