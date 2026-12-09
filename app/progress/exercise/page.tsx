'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Lightbulb, Trophy } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Button, Card, EmptyState, PageHeader, Section, Segmented, Select } from '@/components/ui';
import { LineChart, type ChartPoint } from '@/components/charts';
import { RangePicker } from '@/components/progress/widgets';
import { axisMetric, formatMetric, formatPR, metricLabelKey } from '@/components/progress/format';
import { prLabelKey } from '@/components/workout/labels';
import { SESSION_TYPES, type SessionType } from '@/lib/db/types';
import { rangeStart, type RangeKey } from '@/lib/domain/dates';
import { detectRecords } from '@/lib/domain/records';
import { detectPlateau } from '@/lib/domain/plateau';
import { headlineMetric, metricsFor, metricValue, type Metric } from '@/lib/data/progress';
import { byComparable } from '@/lib/data/training';
import { sessionExerciseName } from '@/lib/data/names';
import { useExercises, useTraining } from '@/lib/hooks';

function ExerciseProgress() {
  const { t, tp, f, lang } = useApp();
  const params = useSearchParams();
  const keyParam = params.get('key');
  const idParam = params.get('id');
  const training = useTraining();
  const exercises = useExercises();
  const [type, setType] = useState<SessionType | 'all'>('all');
  const [range, setRange] = useState<RangeKey>('all');
  const [metricChoice, setMetric] = useState<Metric | null>(null);
  const [atWeight, setAtWeight] = useState<number | 'any'>('any');
  const [now] = useState(() => new Date());
  const [moreRecords, setMoreRecords] = useState(false);
  const [moreSessions, setMoreSessions] = useState(false);

  const histories = useMemo(() => (training ? byComparable(training) : null), [training]);
  const history = useMemo(() => {
    if (!histories) return null;
    if (keyParam) return histories.get(keyParam) ?? null;
    if (idParam) {
      const all = [...histories.values()].filter((h) => h.exerciseId === idParam);
      return all.sort((a, b) => (b.perfs.at(-1)?.date ?? '').localeCompare(a.perfs.at(-1)?.date ?? ''))[0] ?? null;
    }
    return null;
  }, [histories, keyParam, idParam]);

  const records = useMemo(() => (history ? detectRecords(history.perfs, history.ex.tracking) : null), [history]);

  if (!training || !exercises) return <div className="h-40" aria-busy="true" />;
  const back = <Link href="/progress" className="mb-1 inline-flex min-h-11 items-center gap-1 text-sm text-muted"><ArrowLeft className="size-4" />{t('common.back')}</Link>;
  if (!history || !records) {
    return (
      <div className="space-y-6">
        <PageHeader back={back} title={t('exerciseProgress.title')} />
        <EmptyState title={t('exerciseProgress.notFound')} />
      </div>
    );
  }

  const ex = history.ex;
  const live = exercises.find((e) => e.id === history.exerciseId);
  const name = sessionExerciseName(ex, live, lang);
  const conv = ex.convention === 'custom' && ex.conventionLabel ? ex.conventionLabel : t(`convention.${ex.convention}`);
  const others = [...(histories?.values() ?? [])].filter((h) => h.exerciseId === history.exerciseId && h.key !== history.key);
  const metrics = metricsFor(ex.tracking);
  const metric = metricChoice && metrics.includes(metricChoice) ? metricChoice : headlineMetric(history);
  const from = rangeStart(range, now);
  const perfs = history.perfs.filter((p) => p.sets.length && (type === 'all' || p.type === type) && (!from || Date.parse(p.date) >= from.getTime()));
  const weights = [...new Set(history.perfs.flatMap((p) => [...p.repsAtWeight.keys()]))].filter((w) => w > 0).sort((a, b) => b - a);
  const weightKey = metric === 'reps' && atWeight !== 'any' ? atWeight : undefined;
  const reps = t('units.reps');

  const points: ChartPoint[] = perfs.flatMap((p) => {
    const v = metricValue(p, metric, weightKey);
    return v === null ? [] : [{ label: `${f.dateYear(p.date)} · ${t(`sessionType.${p.type}`)}`, short: f.date(p.date), value: v }];
  });
  const prsBySession = new Map<string, string[]>();
  for (const pr of records.prs) if (pr.scope === 'overall') prsBySession.set(pr.sessionId, [...(prsBySession.get(pr.sessionId) ?? []), t(prLabelKey(pr.kind))]);
  const best = records.best;
  const plateauType = type === 'all' ? history.perfs.at(-1)?.type : type;
  const plateau = plateauType ? detectPlateau(history.perfs, plateauType, ex.tracking) : null;
  const bestRows = [...best.reps.entries()].filter(([w]) => w > 0).sort((a, b) => b[0] - a[0]).slice(0, 8);

  return (
    <div className="space-y-6">
      <PageHeader back={back} title={name} subtitle={`${t(`muscles.${ex.primaryMuscle}`)} · ${conv}`} />

      {plateau && (
        <Card className="flex items-start gap-3">
          <Lightbulb className="mt-0.5 size-5 shrink-0 text-accent-text" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{t('insights.plateauTitle')}</p>
            <p className="text-sm text-muted">{t('insights.plateau', { exercise: name, sessions: plateau.sessions, type: t(`sessionType.${plateau.type}`).toLowerCase() })}</p>
          </div>
        </Card>
      )}

      {others.length > 0 && (
        <Card className="space-y-2">
          <p className="text-sm font-medium">{t('exerciseProgress.otherConventions')}</p>
          <div className="flex flex-wrap gap-2">
            {others.map((h) => (
              <Link key={h.key} href={`/progress/exercise?key=${encodeURIComponent(h.key)}`} className="rounded-full border border-border px-3 py-1.5 text-sm hover:bg-surface-2">
                {h.ex.convention === 'custom' && h.ex.conventionLabel ? h.ex.conventionLabel : t(`convention.${h.ex.convention}`)} · {tp('progress.sessions', h.perfs.length)}
              </Link>
            ))}
          </div>
          <p className="text-xs text-muted">{t('exerciseProgress.conventionNote')}</p>
        </Card>
      )}

      <div className="space-y-2">
        <Segmented size="sm" label={t('exerciseProgress.type')} value={type} onChange={setType}
          options={[{ value: 'all' as const, label: t('progress.allTypes') }, ...SESSION_TYPES.map((s) => ({ value: s, label: t(`sessionType.${s}`) }))]} />
        <RangePicker value={range} onChange={setRange} />
      </div>

      <Section title={t('exerciseProgress.chart')}>
        <Card className="space-y-3">
          {metrics.length > 1 && (
            <Select aria-label={t('exerciseProgress.chart')} value={metric} onChange={(e) => setMetric(e.target.value as Metric)}>
              {metrics.map((m) => <option key={m} value={m}>{t(metricLabelKey(m, ex.tracking))}</option>)}
            </Select>
          )}
          {metric === 'reps' && weights.length > 0 && ex.tracking !== 'reps_only' && (
            <Select aria-label={t('exerciseProgress.weightCol')} value={String(atWeight)} onChange={(e) => setAtWeight(e.target.value === 'any' ? 'any' : Number(e.target.value))}>
              <option value="any">{t('metric.anyWeight')}</option>
              {weights.map((w) => <option key={w} value={w}>{t('metric.repsAt', { weight: f.weight(w / 100) })}</option>)}
            </Select>
          )}
          {points.length === 0 ? <p className="py-10 text-center text-sm text-muted">{t('exerciseProgress.noData')}</p> : (
            <LineChart title={`${name} — ${t(metricLabelKey(metric, ex.tracking))}`} data={points}
              format={(v) => axisMetric(metric, v, f)} />
          )}
          {metric === 'e1rm' && <p className="text-xs text-muted">{t('metric.e1rmHint')}</p>}
        </Card>
      </Section>

      <Section title={t('exerciseProgress.bests')}>
        <Card className="grid grid-cols-2 gap-4">
          {metrics.filter((m) => m !== 'reps' || ex.tracking === 'reps_only' || ex.tracking === 'bodyweight').map((m) => {
            const v = m === 'weight' ? best.weight : m === 'e1rm' ? best.e1rm : m === 'volume' ? best.volume : m === 'duration' ? best.duration
              : Math.max(0, ...history.perfs.map((p) => p.maxReps));
            return (
              <div key={m} className="min-w-0">
                <p className="truncate text-xs font-medium text-muted">{t(metricLabelKey(m, ex.tracking))}</p>
                <p className="num truncate text-xl font-bold">{v ? formatMetric(m, v, f, reps) : '—'}</p>
              </div>
            );
          })}
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-muted">{t('progress.workouts')}</p>
            <p className="num text-xl font-bold">{history.perfs.length}</p>
          </div>
        </Card>
        {bestRows.length > 0 && ex.tracking !== 'reps_only' && (
          <Card className="p-0">
            <table className="w-full text-sm">
              <caption className="px-4 pt-3 text-left text-sm font-medium">{t('exerciseProgress.bestReps')}</caption>
              <thead><tr className="text-xs text-muted"><th scope="col" className="px-4 py-2 text-left font-medium">{t('exerciseProgress.weightCol')}</th><th scope="col" className="px-4 py-2 text-right font-medium">{t('exerciseProgress.repsCol')}</th></tr></thead>
              <tbody className="divide-y divide-border">
                {bestRows.map(([w, r]) => <tr key={w}><td className="num px-4 py-2">{f.weight(w / 100)}</td><td className="num px-4 py-2 text-right font-semibold">{r}</td></tr>)}
              </tbody>
            </table>
          </Card>
        )}
      </Section>

      <Section title={t('exerciseProgress.allRecords')}>
        {records.prs.filter((p) => p.scope === 'overall').length === 0 ? <p className="px-1 text-sm text-muted">{t('progress.noRecords')}</p> : (
          <Card className="divide-y divide-border p-0">
            {records.prs.filter((p) => p.scope === 'overall').reverse().slice(0, moreRecords ? undefined : 8).map((pr) => {
              const v = formatPR(pr, f, reps);
              return (
                <div key={`${pr.sessionId}-${pr.kind}`} className="flex items-center gap-3 px-4 py-2.5">
                  <Trophy className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{t(prLabelKey(pr.kind))}</p>
                    <p className="text-xs text-muted">{f.dateYear(pr.date)}</p>
                  </div>
                  <div className="text-right">
                    <p className="num text-sm font-semibold">{v.value}</p>
                    <p className="num text-xs text-muted">{t('exerciseProgress.from', { value: v.previous })}</p>
                  </div>
                </div>
              );
            })}
          </Card>
        )}
        {!moreRecords && records.prs.filter((p) => p.scope === 'overall').length > 8 && (
          <Button variant="ghost" className="w-full" onClick={() => setMoreRecords(true)}>{t('progress.showMore')}</Button>
        )}
      </Section>

      <Section title={t('exerciseProgress.history')}>
        <Card className="divide-y divide-border p-0">
          {[...perfs].reverse().slice(0, moreSessions ? undefined : 12).map((p) => (
            <Link key={p.sessionId} href={`/history/session?id=${p.sessionId}`} className="block space-y-1 px-4 py-3 hover:bg-surface-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">{f.dateYear(p.date)}</span>
                <Badge>{t(`sessionType.${p.type}`)}</Badge>
                {records.baselines.includes(p.sessionId) && <Badge tone="info">{t('progress.baselineOnly')}</Badge>}
                {prsBySession.get(p.sessionId)?.map((l) => <Badge key={l} tone="accent"><Trophy className="size-3" />{l}</Badge>)}
              </div>
              <p className="num text-sm text-muted">
                {p.sets.map((s) => (s.drop ? `${t('setKind.dropShort')} ` : '') + (ex.tracking === 'duration' ? f.duration(s.durationSec ?? 0) : s.weightKg ? `${f.weightValue(s.weightKg)}×${s.reps ?? 0}` : `${s.reps ?? 0}`)).join(' · ')}
              </p>
            </Link>
          ))}
          {perfs.length === 0 && <p className="px-4 py-6 text-center text-sm text-muted">{t('exerciseProgress.noData')}</p>}
        </Card>
        {!moreSessions && perfs.length > 12 && <Button variant="ghost" className="w-full" onClick={() => setMoreSessions(true)}>{t('progress.showMore')}</Button>}
      </Section>
    </div>
  );
}

export default function Page() {
  return <Suspense><ExerciseProgress /></Suspense>;
}
