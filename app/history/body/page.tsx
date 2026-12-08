'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Plus, Ruler } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Button, Card, EmptyState, PageHeader, Section, Select } from '@/components/ui';
import { LineChart } from '@/components/charts';
import { RangePicker } from '@/components/progress/widgets';
import { BodyForm } from '@/components/body/BodyForm';
import { MEASUREMENTS, type BodyMetric } from '@/lib/db/types';
import { netChange, rollingAverage, type DatedValue } from '@/lib/domain/body';
import { rangeStart, type RangeKey } from '@/lib/domain/dates';
import { useBodyMetrics } from '@/lib/hooks';

type MetricKey = 'weightKg' | (typeof MEASUREMENTS)[number] | `custom:${string}`;

function valueOf(b: BodyMetric, key: MetricKey): number | null {
  if (key.startsWith('custom:')) return b.custom?.find((c) => c.name === key.slice(7))?.valueCm ?? null;
  const v = b[key as keyof BodyMetric];
  return typeof v === 'number' ? v : null;
}

function BodyPage() {
  const { t, tp, f } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const entries = useBodyMetrics();
  const [editing, setEditing] = useState<BodyMetric | 'new' | null>(params.get('new') ? 'new' : null);
  const [metric, setMetric] = useState<MetricKey>('weightKg');
  const [range, setRange] = useState<RangeKey>('90d');
  const [now] = useState(() => new Date());

  const sorted = useMemo(() => [...(entries ?? [])].sort((a, b) => b.date.localeCompare(a.date)), [entries]);
  const available = useMemo(() => {
    const keys: MetricKey[] = ['weightKg', ...MEASUREMENTS].filter((k) => sorted.some((b) => valueOf(b, k as MetricKey) !== null)) as MetricKey[];
    const customs = [...new Set(sorted.flatMap((b) => b.custom?.map((c) => c.name) ?? []))].map((n) => `custom:${n}` as MetricKey);
    return [...keys, ...customs];
  }, [sorted]);
  const active = available.includes(metric) ? metric : available[0];

  const series = useMemo(() => {
    if (!active) return null;
    const from = rangeStart(range, now);
    const points: DatedValue[] = sorted.flatMap((b) => {
      const v = valueOf(b, active);
      return v === null || (from && Date.parse(b.date) < from.getTime()) ? [] : [{ date: b.date, value: v }];
    });
    return { points, avg: rollingAverage(points), change: netChange(points) };
  }, [sorted, active, range, now]);

  const isWeight = active === 'weightKg';
  const fmt = (v: number) => (isWeight ? f.weight(v) : f.length(v));
  const fmtAxis = (v: number) => f.num(isWeight ? f.weightValue(v) : f.lengthValue(v), 1);
  const labelOf = (k: MetricKey) => (k.startsWith('custom:') ? k.slice(7) : t(`measurements.${k as (typeof MEASUREMENTS)[number] | 'weightKg'}`));
  const close = () => { setEditing(null); if (params.get('new')) router.replace('/history/body'); };
  const back = <Link href="/history" className="mb-1 inline-flex min-h-11 items-center gap-1 text-sm text-muted"><ArrowLeft className="size-4" />{t('common.back')}</Link>;

  return (
    <div className="space-y-6">
      <PageHeader back={back} title={t('body.title')}
        action={<Button variant="primary" size="sm" onClick={() => setEditing('new')}><Plus className="size-4" />{t('body.log')}</Button>} />

      {entries && sorted.length === 0 && (
        <EmptyState icon={<Ruler className="size-10" />} title={t('body.empty')} text={t('body.emptyHint')}
          action={<Button variant="primary" onClick={() => setEditing('new')}><Plus className="size-4" />{t('body.log')}</Button>} />
      )}

      {active && series && (
        <Section title={t('body.trend')}>
          <Card className="space-y-3">
            <Select aria-label={t('body.metric')} value={active} onChange={(e) => setMetric(e.target.value as MetricKey)}>
              {available.map((k) => <option key={k} value={k}>{labelOf(k)}</option>)}
            </Select>
            <RangePicker value={range} onChange={setRange} />
            <div className="grid grid-cols-3 gap-3">
              <div className="flex min-w-0 flex-col"><p className="flex-1 text-xs leading-tight text-muted">{t('body.latest')}</p><p className="num truncate text-lg font-bold">{series.points[0] ? fmt(series.points[0].value) : '—'}</p></div>
              <div className="flex min-w-0 flex-col"><p className="flex-1 text-xs leading-tight text-muted">{t('body.rolling')}</p><p className="num truncate text-lg font-bold">{series.avg.at(-1) ? fmt(series.avg.at(-1)!.value) : '—'}</p></div>
              <div className="flex min-w-0 flex-col"><p className="flex-1 text-xs leading-tight text-muted">{t('body.change')}</p>
                <p className="num truncate text-lg font-bold">{series.change === null ? '—' : `${series.change > 0 ? '+' : series.change < 0 ? '−' : ''}${fmt(Math.abs(series.change))}`}</p></div>
            </div>
            {series.avg.length > 1 && (
              <LineChart title={`${labelOf(active)} — ${t('body.rolling')}`} format={fmtAxis}
                data={series.avg.map((a) => {
                  const raw = series.points.find((p) => p.date === a.date)!.value;
                  return { label: `${f.dateYear(a.date)} · ${t('body.rolling')}`, short: f.date(a.date), value: a.value, raw, note: t('body.logged', { value: fmt(raw) }) };
                })} />
            )}
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted" aria-hidden="true">
              <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-chart" />{t('body.rolling')}</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full border-[1.5px] border-faint" />{t('body.entry')}</span>
            </div>
            <p className="text-xs text-muted">{t('body.neutral')}</p>
          </Card>
        </Section>
      )}

      {sorted.length > 0 && (
        <Section title={tp('body.entries', sorted.length)}>
          <Card className="divide-y divide-border p-0">
            {sorted.map((b) => {
              const parts = [
                typeof b.weightKg === 'number' ? f.weight(b.weightKg) : null,
                ...MEASUREMENTS.filter((m) => typeof b[m] === 'number').map((m) => `${t(`measurements.${m}`)} ${f.length(b[m] as number)}`),
                ...(b.custom ?? []).map((c) => `${c.name} ${f.length(c.valueCm)}`),
              ].filter(Boolean);
              return (
                <button key={b.id} type="button" onClick={() => setEditing(b)} className="block w-full space-y-0.5 px-4 py-3 text-left hover:bg-surface-2">
                  <span className="flex items-center gap-2 text-sm font-medium">{f.dateYear(b.date)}{b.demo && <Badge tone="info">{t('common.demo')}</Badge>}</span>
                  <span className="num line-clamp-2 block text-xs text-muted">{parts.join(' · ')}</span>
                </button>
              );
            })}
          </Card>
        </Section>
      )}

      {editing && <BodyForm key={editing === 'new' ? 'new' : editing.id} entry={editing === 'new' ? null : editing} onClose={close} />}
    </div>
  );
}

export default function Page() {
  return <Suspense><BodyPage /></Suspense>;
}
