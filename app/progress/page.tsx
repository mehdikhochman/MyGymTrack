'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Bike, ChevronRight, Flame, Footprints, Trophy, TrendingUp } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Button, Card, EmptyState, PageHeader, Section, Stat } from '@/components/ui';
import { BarChart } from '@/components/charts';
import { RangePicker, Heatmap, MuscleVolume, SummaryCard } from '@/components/progress/widgets';
import { GoalCard, useGoalViews } from '@/components/progress/goals';
import { formatMetric, formatPR, metricLabelKey } from '@/components/progress/format';
import { prLabelKey } from '@/components/workout/labels';
import { addDays, dayKey, rangeStart, startOfWeek, type RangeKey } from '@/lib/domain/dates';
import { weeklyStreak } from '@/lib/domain/streak';
import { perWeek, periodBounds, periodTotals } from '@/lib/domain/summary';
import { aggregatePace, speed } from '@/lib/domain/cardio';
import { allRecords, exerciseTrends } from '@/lib/data/progress';
import { byComparable } from '@/lib/data/training';
import { sessionExerciseName } from '@/lib/data/names';
import { useCardio, useExercises, useTraining } from '@/lib/hooks';

export default function ProgressPage() {
  const { t, tp, f, lang, prefs } = useApp();
  const training = useTraining();
  const cardio = useCardio();
  const exercises = useExercises();
  const { views } = useGoalViews();
  const [range, setRange] = useState<RangeKey>('90d');
  const [showAll, setShowAll] = useState(false);
  const [now] = useState(() => new Date());
  const from = useMemo(() => rangeStart(range, now), [range, now]);

  const data = useMemo(() => {
    if (!training || !cardio) return null;
    const histories = [...byComparable(training).values()];
    const workoutDates = training.sessions.filter((s) => s.status === 'completed').map((s) => s.startedAt);
    const activity = [...workoutDates, ...cardio.map((c) => c.date)];
    // Workouts per week across the range (at least 8 weeks so short ranges still show a trend).
    const first = workoutDates.at(-1);
    const startWeek = startOfWeek(from ?? (first ? new Date(first) : now));
    const weeks = Math.min(104, Math.max(8, Math.ceil((startOfWeek(now).getTime() - startWeek.getTime()) / (7 * 86_400_000)) + 1));
    const counts = perWeek(workoutDates);
    const weekly = Array.from({ length: weeks }, (_, i) => {
      const monday = addDays(startOfWeek(now), (i - weeks + 1) * 7);
      return { label: f.dateYear(monday), short: f.date(monday), value: counts.get(dayKey(monday)) ?? 0 };
    });
    const week = periodBounds('week', now);
    const cardioWeek = periodTotals([], new Map(), cardio, week.from, week.to);
    return {
      cardioWeek,
      runPace: aggregatePace(cardio.filter((c) => c.activity === 'run' && (!from || Date.parse(c.date) >= from.getTime()))),
      trends: exerciseTrends(histories, from),
      records: allRecords(histories, from),
      streak: weeklyStreak(activity, prefs.weeklyTarget, now),
      weekly, activity, hasData: workoutDates.length > 0 || cardio.length > 0,
    };
  }, [training, cardio, from, now, prefs.weeklyTarget, f]);

  if (!data || !training) return <div className="h-40" aria-busy="true" />;
  const nameOf = (h: { ex: Parameters<typeof sessionExerciseName>[0]; exerciseId: string }) =>
    sessionExerciseName(h.ex, exercises?.find((e) => e.id === h.exerciseId), lang);
  const activeGoals = (views ?? []).filter((v) => v.goal.status === 'active');

  if (!data.hasData) {
    return (
      <div className="space-y-6">
        <PageHeader title={t('progress.title')} />
        <EmptyState icon={<TrendingUp className="size-10" />} title={t('progress.emptyTitle')} text={t('progress.emptyText')}
          action={<Link href="/train"><Button variant="primary">{t('home.startWorkout')}</Button></Link>} />
      </div>
    );
  }

  const trends = showAll ? data.trends : data.trends.slice(0, 6);
  return (
    <div className="space-y-7">
      <PageHeader title={t('progress.title')} />

      <SummaryCard training={training} cardio={cardio ?? []} />

      <div className="sticky top-0 z-20 -mx-4 bg-bg/90 px-4 py-2 backdrop-blur lg:static lg:mx-0 lg:bg-transparent lg:p-0">
        <RangePicker value={range} onChange={setRange} />
      </div>

      <Section title={t('progress.perWeekChart')}>
        <Card>
          <BarChart title={t('progress.perWeekChart')} data={data.weekly} format={(v) => f.int(v)} reference={prefs.weeklyTarget} />
        </Card>
      </Section>

      <Section title={t('progress.strength')}>
        {trends.length === 0 ? <p className="px-1 text-sm text-muted">{t('progress.noExercises')}</p> : (
          <Card className="divide-y divide-border p-0">
            {trends.map(({ history, metric, last, change, perfs }) => (
              <Link key={history.key} href={`/progress/exercise?key=${encodeURIComponent(history.key)}`} className="flex min-h-16 items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{nameOf(history)}</p>
                  <p className="truncate text-xs text-muted">
                    {t(metricLabelKey(metric, history.ex.tracking))} · {tp('progress.sessions', perfs.length)}
                    {history.ex.convention !== 'total' && ` · ${history.ex.convention === 'custom' && history.ex.conventionLabel ? history.ex.conventionLabel : t(`convention.${history.ex.convention}`)}`}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="num font-semibold">{last !== null ? formatMetric(metric, last, f, t('units.reps')) : '—'}</p>
                  {change === null ? <p className="text-xs text-faint">{t('progress.baselineOnly')}</p> : (
                    <p className={change > 0.5 ? 'num text-xs font-medium text-accent-text' : 'num text-xs text-muted'}>
                      {change > 0 ? '+' : ''}{f.num(change)} %
                    </p>
                  )}
                </div>
                <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden="true" />
              </Link>
            ))}
          </Card>
        )}
        {data.trends.length > 6 && (
          <Button variant="ghost" className="w-full" onClick={() => setShowAll((v) => !v)}>{showAll ? t('common.close') : `${t('progress.viewAll')} (${data.trends.length})`}</Button>
        )}
        <p className="px-1 text-xs text-muted">{t('progress.strengthHint')}</p>
      </Section>

      <Section title={t('progress.records')}>
        {data.records.length === 0 ? <p className="px-1 text-sm text-muted">{t('progress.noRecords')}</p> : (
          <Card className="divide-y divide-border p-0">
            {data.records.slice(0, 8).map(({ pr, history }) => {
              const v = formatPR(pr, f, t('units.reps'));
              return (
                <Link key={`${history.key}-${pr.sessionId}-${pr.kind}`} href={`/progress/exercise?key=${encodeURIComponent(history.key)}`} className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
                  <Trophy className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{nameOf(history)}</p>
                    <p className="truncate text-xs text-muted">{t(prLabelKey(pr.kind))} · {f.date(pr.date)}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="num text-sm font-semibold">{v.value}</p>
                    <p className="num text-xs text-muted">{t('exerciseProgress.from', { value: v.previous })}</p>
                  </div>
                </Link>
              );
            })}
          </Card>
        )}
      </Section>

      {(cardio?.length ?? 0) > 0 && (
        <Section title={t('cardio.title')}>
          <div className="grid grid-cols-2 gap-3">
            {(['run', 'ride'] as const).map((a) => {
              const w = data.cardioWeek[a];
              const Icon = a === 'run' ? Footprints : Bike;
              return (
                <Link key={a} href={`/history/cardio?activity=${a}`} className="block">
                  <Card className="h-full space-y-1 hover:bg-surface-2/50">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-muted"><Icon className="size-4" aria-hidden="true" />{t(`cardio.${a}`)} · {t('progress.thisWeek')}</p>
                    <p className="num text-xl font-bold">{f.distance(w.distanceKm)}</p>
                    <p className="num truncate text-xs text-muted">
                      {tp('cardio.activities', w.count)}{w.count > 0 && ` · ${a === 'run' ? f.pace(aggregatePace([w])) : f.speed(speed(w.distanceKm, w.durationSec))}`}
                    </p>
                  </Card>
                </Link>
              );
            })}
          </div>
          {data.runPace !== null && <p className="num px-1 text-xs text-muted">{t('cardio.avgPace')} ({t('cardio.run')}): {f.pace(data.runPace)} — {t('cardio.aggregateHint')}</p>}
        </Section>
      )}

      <Section title={t('progress.muscles')} action={<Link href="/profile/targets" className="text-sm font-medium text-accent-text">{t('progress.editTargets')}</Link>}>
        <MuscleVolume training={training} rangeFrom={from} />
        <p className="px-1 text-xs text-muted">{t('progress.musclesHint')}</p>
      </Section>

      <Section title={t('progress.consistency')}>
        <Card className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Stat label={t('progress.currentStreak')} value={<span className="inline-flex items-center gap-1"><Flame className="size-5 text-accent-text" aria-hidden="true" />{data.streak.current}</span>} sub={tp('home.streakWeeks', data.streak.current)} />
            <Stat label={t('progress.longestStreak')} value={data.streak.longest} sub={tp('home.streakWeeks', data.streak.longest)} />
            <Stat label={t('progress.thisWeek')} value={`${data.streak.thisWeek}/${data.streak.target}`} sub={data.streak.metThisWeek ? <Badge tone="accent">✓</Badge> : undefined} />
          </div>
          <Heatmap dates={data.activity} />
        </Card>
      </Section>

      <Section title={t('progress.goals')} action={<Link href="/profile/goals" className="text-sm font-medium text-accent-text">{t('progress.manageGoals')}</Link>}>
        {activeGoals.length === 0 ? (
          <Card className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted">{t('goals.emptyHint')}</p>
            <Link href="/profile/goals?new=1"><Button size="sm">{t('goals.new')}</Button></Link>
          </Card>
        ) : (
          <div className="space-y-3">{activeGoals.map((v) => <GoalCard key={v.goal.id} view={v} exercises={exercises} />)}</div>
        )}
      </Section>
    </div>
  );
}
