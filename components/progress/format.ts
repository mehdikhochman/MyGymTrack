import type { TKey } from '@/lib/i18n';
import type { Format } from '@/lib/i18n/format';
import type { Tracking } from '@/lib/db/types';
import type { Metric } from '@/lib/data/progress';
import type { PR } from '@/lib/domain/records';

export function metricLabelKey(metric: Metric, tracking: Tracking): TKey {
  if (metric === 'weight' && tracking === 'assisted') return 'metric.assistance';
  return `metric.${metric}`;
}

export function formatMetric(metric: Metric, value: number, f: Format, repsWord: string) {
  switch (metric) {
    case 'e1rm': case 'weight': return f.weight(value);
    case 'volume': return f.bigWeight(value);
    case 'reps': return `${f.int(value)} ${repsWord}`;
    case 'duration': return f.duration(value);
  }
}

/** Short axis label: numbers only. */
export function axisMetric(metric: Metric, value: number, f: Format) {
  if (metric === 'duration') return f.duration(value);
  if (metric === 'reps') return f.int(value);
  return f.int(f.weightValue(value));
}

export function formatPR(pr: PR, f: Format, repsWord: string) {
  switch (pr.kind) {
    case 'weight': case 'e1rm': return { value: f.weight(pr.value), previous: f.weight(pr.previous) };
    case 'volume': return { value: f.bigWeight(pr.value), previous: f.bigWeight(pr.previous) };
    case 'duration': return { value: f.duration(pr.value), previous: f.duration(pr.previous) };
    case 'reps': {
      const at = pr.weightKg ? ` × ${f.weight(pr.weightKg)}` : '';
      return { value: `${f.int(pr.value)} ${repsWord}${at}`, previous: `${f.int(pr.previous)}` };
    }
  }
}
