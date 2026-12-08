'use client';

import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Card, cn, Segmented } from '@/components/ui';
import { MUSCLES, type CardioLog, type Muscle } from '@/lib/db/types';
import { addDays, dayKey, RANGES, type RangeKey } from '@/lib/domain/dates';
import { muscleSets, targetStatus, type TargetStatus } from '@/lib/domain/muscles';
import { activityByDay, change, lastWeeks, periodBounds, periodTotals, previousToDate, type Period } from '@/lib/domain/summary';
import { setEntries, type Training } from '@/lib/data/training';

const RANGE_LABEL = { '7d': 'progress.range7d', '30d': 'progress.range30d', '90d': 'progress.range90d', '6m': 'progress.range6m', '1y': 'progress.range1y', all: 'progress.rangeAll' } as const;

export function RangePicker({ value, onChange }: { value: RangeKey; onChange: (r: RangeKey) => void }) {
  const { t } = useApp();
  return <Segmented fit size="sm" label={t('progress.range')} value={value} onChange={onChange} options={RANGES.map((r) => ({ value: r, label: t(RANGE_LABEL[r]) }))} />;
}

/** Change versus the previous period. Neutral wording and colour for decreases: they are information, not failure. */
export function Delta({ pct, label }: { pct: number | null; label: string }) {
  const { t, f } = useApp();
  if (pct === null) return <span className="text-xs text-faint">{t('progress.noPrevious')}</span>;
  const rounded = Math.round(pct);
  const Icon = rounded > 0 ? ArrowUpRight : rounded < 0 ? ArrowDownRight : Minus;
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-xs font-medium', rounded > 0 ? 'text-accent-text' : 'text-muted')}>
      <Icon className="size-3.5" aria-hidden="true" />
      {rounded === 0 ? t('progress.noChange') : `${rounded > 0 ? '+' : ''}${f.int(rounded)} %`}
      <span className="sr-only"> {label}</span>
    </span>
  );
}

export function SummaryCard({ training, cardio }: { training: Training; cardio: CardioLog[] }) {
  const { t, f } = useApp();
  const [period, setPeriod] = useState<Period>('week');
  const [now] = useState(() => new Date());
  const { cur, prev } = useMemo(() => {
    const c = periodBounds(period, now), p = previousToDate(period, now);
    return {
      cur: periodTotals(training.sessions, training.setsBySession, cardio, c.from, c.to),
      prev: periodTotals(training.sessions, training.setsBySession, cardio, p.from, p.to),
    };
  }, [period, now, training, cardio]);
  const vs = period === 'week' ? t('progress.vsLastWeek') : t('progress.vsLastMonth');
  const items = [
    { label: t('progress.workouts'), value: f.int(cur.workouts), pct: change(cur.workouts, prev.workouts) },
    { label: t('progress.workingSets'), value: f.int(cur.workingSets), pct: change(cur.workingSets, prev.workingSets) },
    { label: t('progress.volume'), value: f.bigWeight(cur.volume), pct: change(cur.volume, prev.volume) },
    { label: t('progress.activeDays'), value: f.int(cur.activeDays), pct: change(cur.activeDays, prev.activeDays) },
  ];
  return (
    <Card className="space-y-4">
      <Segmented size="sm" label={t('progress.range')} value={period} onChange={setPeriod}
        options={[{ value: 'week', label: t('progress.thisWeek') }, { value: 'month', label: t('progress.thisMonth') }]} />
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        {items.map((it) => (
          <div key={it.label} className="min-w-0">
            <dt className="truncate text-xs font-medium text-muted">{it.label}</dt>
            <dd className="num truncate text-xl font-bold">{it.value}</dd>
            <dd><Delta pct={it.pct} label={vs} /></dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-faint">{vs}</p>
    </Card>
  );
}

const STATUS_TONE: Record<TargetStatus, string> = { below: 'text-muted', within: 'text-accent-text', above: 'text-warn' };

export function MuscleVolume({ training, rangeFrom }: { training: Training; rangeFrom: Date | null }) {
  const { t, f, prefs } = useApp();
  const [now] = useState(() => new Date());
  const data = useMemo(() => {
    const week = periodBounds('week', now);
    const sets = muscleSets(setEntries(training, week.from, week.to), prefs.secondaryWeight);
    // Average per week over the selected range (complete weeks only, at most the data span).
    const from = rangeFrom ?? (training.sessions.at(-1) ? new Date(training.sessions.at(-1)!.startedAt) : week.from);
    const weeks = Math.max(1, Math.round((week.from.getTime() - from.getTime()) / (7 * 86_400_000)));
    const past = muscleSets(setEntries(training, addDays(week.from, -7 * weeks), week.from), prefs.secondaryWeight);
    return MUSCLES.map((m) => ({ m, ...sets[m], avg: past[m].total / weeks, target: prefs.muscleTargets[m] ?? { min: 0, max: 0 } }));
  }, [training, rangeFrom, prefs.secondaryWeight, prefs.muscleTargets, now]);

  return (
    <Card className="space-y-4">
      <ul className="space-y-3">
        {data.map(({ m, direct, secondary, total, avg, target }) => {
          const status = targetStatus(total, target);
          const scale = Math.max(target.max * 1.25, total, 1);
          return (
            <li key={m} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">{t(`muscles.${m as Muscle}`)}</span>
                <span className="num text-right">
                  <span className="font-semibold">{f.num(total)}</span>
                  <span className="text-muted"> / {target.min}–{target.max}</span>
                  <span className={cn('ml-2 text-xs font-medium', STATUS_TONE[status])}>{t(`progress.${status}`)}</span>
                </span>
              </div>
              <div className="relative h-2 rounded-full bg-surface-2" aria-hidden="true">
                <div className="absolute inset-y-0 rounded-full bg-accent-soft ring-1 ring-accent/40" style={{ left: `${(target.min / scale) * 100}%`, width: `${((target.max - target.min) / scale) * 100}%` }} />
                <div className={cn('absolute inset-y-0 left-0 rounded-full', status === 'above' ? 'bg-warn' : 'bg-chart')} style={{ width: `${Math.min(100, (total / scale) * 100)}%` }} />
              </div>
              <p className="text-xs text-muted">
                {f.int(direct)} {t('progress.direct')}{secondary > 0 && ` · ${t('progress.secondary', { count: f.int(secondary) })}`}
                {' · '}{t('progress.avgPerWeek', { value: f.num(avg) })}
              </p>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Calendar heatmap: one column per week (Monday on top), one hue from light to dark by activity count. */
export function Heatmap({ dates, weeks = 16 }: { dates: string[]; weeks?: number }) {
  const { t, f } = useApp();
  const [now] = useState(() => new Date());
  const byDay = useMemo(() => activityByDay(dates), [dates]);
  const cols = lastWeeks(weeks, now);
  const today = dayKey(now);
  const level = (n: number) => (n <= 0 ? 'bg-surface-2' : n === 1 ? 'bg-chart/45' : n === 2 ? 'bg-chart/75' : 'bg-chart');
  return (
    <div className="space-y-2">
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }} role="img" aria-label={t('progress.heatmapLabel', { weeks })}>
        {cols.map((monday) => (
          <div key={dayKey(monday)} className="grid gap-[3px]">
            {Array.from({ length: 7 }, (_, d) => {
              const day = addDays(monday, d);
              const k = dayKey(day);
              const n = byDay.get(k) ?? 0;
              const future = k > today;
              return (
                <div key={k} title={`${f.date(day)} · ${n}`}
                  className={cn('aspect-square rounded-[3px]', future ? 'bg-transparent' : level(n), k === today && 'ring-1 ring-ink/50')} />
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-end gap-1.5 text-[11px] text-muted" aria-hidden="true">
        {t('progress.less')}
        {[0, 1, 2, 3].map((n) => <span key={n} className={cn('size-2.5 rounded-[3px]', level(n))} />)}
        {t('progress.more')}
      </div>
    </div>
  );
}
