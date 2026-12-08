'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Bike, Footprints, Plus, Trophy } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Button, Card, EmptyState, PageHeader, Section, Segmented } from '@/components/ui';
import { BarChart, LineChart } from '@/components/charts';
import { CardioForm } from '@/components/cardio/CardioForm';
import type { Activity, CardioLog } from '@/lib/db/types';
import { aggregatePace, cardioRecords, fastestAround, speed, totals, weeklyDistance } from '@/lib/domain/cardio';
import { dayKey, fromDayKey } from '@/lib/domain/dates';
import { lastWeeks, periodBounds } from '@/lib/domain/summary';
import { formatDuration, paceToUnit } from '@/lib/domain/units';
import { useCardio } from '@/lib/hooks';

// Reference distances for "fastest" records, in km. Only activities within ±10 % of them are compared.
const REFERENCES: Record<Activity, number[]> = { run: [5, 10, 21.0975, 42.195], ride: [20, 40, 100] };

function CardioPage() {
  const { t, tp, f } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const logs = useCardio();
  const [activity, setActivity] = useState<Activity>(params.get('activity') === 'ride' ? 'ride' : 'run');
  const [editing, setEditing] = useState<CardioLog | 'new' | null>(params.get('new') ? 'new' : null);
  const [now] = useState(() => new Date());

  const data = useMemo(() => {
    if (!logs) return null;
    const list = logs.filter((l) => l.activity === activity).sort((a, b) => b.date.localeCompare(a.date));
    const inPeriod = (p: 'week' | 'month') => {
      const { from, to } = periodBounds(p, now);
      return list.filter((l) => { const x = Date.parse(l.date); return x >= from.getTime() && x < to.getTime(); });
    };
    const weekly = weeklyDistance(list, activity);
    const weeks = lastWeeks(12, now).map((monday) => ({
      label: f.dateYear(monday), short: f.date(monday), value: f.distanceValue(weekly.get(dayKey(monday)) ?? 0),
    }));
    const trend = [...list].reverse().slice(-40).map((l) => ({
      label: `${f.dateYear(l.date)} · ${f.distance(l.distanceKm)}`, short: f.date(l.date),
      value: activity === 'run' ? paceToUnit(l.paceSecPerKm ?? 0, f.distanceUnit) : f.distanceValue(l.speedKmh ?? 0),
    })).filter((p) => p.value > 0);
    const rec = cardioRecords(list, activity);
    const fastest = REFERENCES[activity].map((km) => ({ km, log: fastestAround(list, activity, km) })).filter((x) => x.log);
    return { list, week: inPeriod('week'), month: inPeriod('month'), weeks, trend, rec, fastest };
  }, [logs, activity, now, f]);

  const close = () => { setEditing(null); if (params.get('new')) router.replace('/history/cardio'); };
  const back = <Link href="/history" className="mb-1 inline-flex min-h-11 items-center gap-1 text-sm text-muted"><ArrowLeft className="size-4" />{t('common.back')}</Link>;
  const Icon = activity === 'run' ? Footprints : Bike;

  const summary = (label: string, items: CardioLog[]) => {
    const tot = totals(items);
    return (
      <Card className="min-w-0 space-y-1">
        <p className="text-xs font-medium text-muted">{label}</p>
        <p className="num text-xl font-bold">{f.distance(tot.distanceKm)}</p>
        <p className="num truncate text-xs text-muted">{tp('cardio.activities', tot.count)} · {formatDuration(tot.durationSec)}</p>
        <p className="num text-xs text-muted">
          {activity === 'run' ? `${t('cardio.avgPace')} ${f.pace(aggregatePace(items))}` : `${t('cardio.avgSpeed')} ${f.speed(speed(tot.distanceKm, tot.durationSec))}`}
        </p>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader back={back} title={t('cardio.title')}
        action={<Button variant="primary" size="sm" onClick={() => setEditing('new')}><Plus className="size-4" />{t('cardio.log')}</Button>} />
      <Segmented label={t('cardio.activity')} value={activity} onChange={setActivity} options={[{ value: 'run', label: t('cardio.run') }, { value: 'ride', label: t('cardio.ride') }]} />

      {data && data.list.length === 0 && (
        <EmptyState icon={<Icon className="size-10" />} title={t('cardio.empty')} text={t('cardio.emptyHint')}
          action={<Button variant="primary" onClick={() => setEditing('new')}><Plus className="size-4" />{t('cardio.log')}</Button>} />
      )}

      {data && data.list.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3">
            {summary(t('cardio.thisWeek'), data.week)}
            {summary(t('cardio.thisMonth'), data.month)}
          </div>
          <p className="-mt-3 px-1 text-xs text-muted">{t('cardio.aggregateHint')}</p>

          <Section title={t('cardio.weeklyDistance')}>
            <Card><BarChart title={t('cardio.weeklyDistance')} data={data.weeks} format={(v) => f.num(v)} /></Card>
          </Section>

          {data.trend.length > 1 && (
            <Section title={activity === 'run' ? t('cardio.paceTrend') : t('cardio.speedTrend')}>
              <Card>
                <LineChart title={activity === 'run' ? t('cardio.paceTrend') : t('cardio.speedTrend')} data={data.trend}
                  format={(v) => (activity === 'run' ? formatDuration(v) : f.num(v))} />
              </Card>
            </Section>
          )}

          <Section title={t('cardio.records')}>
            <Card className="divide-y divide-border p-0">
              {data.rec.longest && (
                <RecordRow label={t('cardio.longest')} value={f.distance(data.rec.longest.distanceKm)} date={f.dateYear(data.rec.longest.date)} />
              )}
              {data.rec.bestWeek && (
                <RecordRow label={t('cardio.bestWeek')} value={f.distance(data.rec.bestWeek.km)} date={f.dateYear(fromDayKey(data.rec.bestWeek.week))} />
              )}
              {data.fastest.map(({ km, log }) => (
                <RecordRow key={km} label={t('cardio.fastestAround', { distance: f.distance(km) })}
                  value={activity === 'run' ? f.pace(log!.paceSecPerKm) : f.speed(log!.speedKmh)}
                  date={`${f.dateYear(log!.date)} · ${f.distance(log!.distanceKm)} · ${formatDuration(log!.durationSec)}`} />
              ))}
            </Card>
            <p className="px-1 text-xs text-muted">{t('cardio.fastestHint')}</p>
          </Section>

          <Section title={t('cardio.all')}>
            <Card className="divide-y divide-border p-0">
              {data.list.map((l) => (
                <button key={l.id} type="button" onClick={() => setEditing(l)} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2">
                  <Icon className="size-5 shrink-0 text-muted" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="num font-semibold">{f.distance(l.distanceKm)}</span>
                      <span className="num text-sm text-muted">{formatDuration(l.durationSec)}</span>
                      {l.demo && <Badge tone="info">{t('common.demo')}</Badge>}
                    </div>
                    <p className="num truncate text-xs text-muted">
                      {f.dateYear(l.date)} · {activity === 'run' ? f.pace(l.paceSecPerKm) : f.speed(l.speedKmh)}
                      {l.elevationM ? ` · ${t('cardio.elevationShort')} ${f.int(l.elevationM)} m` : ''}
                    </p>
                  </div>
                </button>
              ))}
            </Card>
          </Section>
        </>
      )}

      {editing && <CardioForm key={editing === 'new' ? 'new' : editing.id} log={editing === 'new' ? null : editing} activity={activity} onClose={close} />}
    </div>
  );
}

function RecordRow({ label, value, date }: { label: string; value: string; date: string }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      <Trophy className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{label}</p>
        <p className="num truncate text-xs text-muted">{date}</p>
      </div>
      <p className="num shrink-0 text-sm font-semibold">{value}</p>
    </div>
  );
}

export default function Page() {
  return <Suspense><CardioPage /></Suspense>;
}
