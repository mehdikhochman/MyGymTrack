'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import { BedDouble, CalendarDays, Check, Dumbbell, Flame, HardDriveDownload, HeartPulse, Lightbulb, Play, Trash2, Trophy, X } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Button, Card, PageHeader, ProgressBar, Section, Sheet } from '@/components/ui';
import { StartSheet } from '@/components/workout/StartSheet';
import { clearRest } from '@/components/workout/rest';
import { prLabelKey } from '@/components/workout/labels';
import { EntryIcon, entryLabel } from '@/components/schedule/labels';
import { GoalCard, useGoalViews } from '@/components/progress/goals';
import { formatPR } from '@/components/progress/format';
import type { ScheduleEntry, WorkoutTemplate } from '@/lib/db/types';
import { sessionTotals } from '@/lib/domain/calc';
import { addDays, dayKey, fromDayKey } from '@/lib/domain/dates';
import type { Insight } from '@/lib/domain/insights';
import { isRestDay, planFor, type PlanItem } from '@/lib/domain/schedule';
import { deleteSession } from '@/lib/data/workouts';
import { homeInsights } from '@/lib/data/insights';
import { sessionExerciseName } from '@/lib/data/names';
import { addDismissed } from '@/lib/data/prefs';
import { ProgramSheet, ProgramStatus } from '@/components/programs/ProgramSheet';
import { activeProgram, type Program } from '@/lib/data/programs';
import { hasSampleData, removeSampleData } from '@/lib/data/sample';
import { movePlanned, restorePlanned, skipPlanned } from '@/lib/data/schedule';
import { useActiveSession, useCardio, useExercises, useSchedule, useTemplates, useTraining } from '@/lib/hooks';

export default function Home() {
  const { t, tp, f, prefs, lang } = useApp();
  const router = useRouter();
  const active = useActiveSession();
  const training = useTraining();
  const cardio = useCardio();
  const templates = useTemplates();
  const schedule = useSchedule();
  const exercises = useExercises();
  const demo = useLiveQuery(() => hasSampleData(), []);
  const { views } = useGoalViews();
  const [choosing, setChoosing] = useState(false);
  const [viewingPlan, setViewingPlan] = useState<Program | null>(null);
  const [starting, setStarting] = useState<{ template?: WorkoutTemplate; type?: ScheduleEntry['sessionType'] } | null>(null);
  const [now] = useState(() => new Date());
  const today = dayKey(now);

  const model = useMemo(() => {
    if (!training || !cardio) return null;
    const nameOf = (h: { ex: Parameters<typeof sessionExerciseName>[0]; exerciseId: string }) => sessionExerciseName(h.ex, exercises?.find((e) => e.id === h.exerciseId), lang);
    return { ...homeInsights(training, cardio, prefs, nameOf, now), nameOf };
  }, [training, cardio, prefs, exercises, lang, now]);
  const plan = useMemo(() => (schedule && training && cardio ? planFor(today, schedule, prefs.overrides ?? [], training.sessions, cardio) : null), [schedule, training, cardio, prefs.overrides, today]);

  const last = training?.sessions.find((s) => s.status === 'completed');
  const hour = now.getHours();
  const greeting = hour < 12 ? t('home.greetingMorning') : hour < 18 ? t('home.greetingAfternoon') : t('home.greetingEvening');
  const insight = model?.insights.find((i) => !prefs.dismissed.includes(i.id));
  const recoveryKey = `recovery:${today}`;
  const backupDue = !!last && !demo && prefs.backupReminderDays > 0 && !prefs.dismissed.includes(`backup:${today}`)
    && (!prefs.lastBackupAt ? (training?.sessions.length ?? 0) >= 5 : Date.parse(prefs.lastBackupAt) < now.getTime() - prefs.backupReminderDays * 86_400_000);
  const backupDays = prefs.lastBackupAt ? Math.floor((now.getTime() - Date.parse(prefs.lastBackupAt)) / 86_400_000) : null;
  const activeGoals = (views ?? []).filter((v) => v.goal.status === 'active').slice(0, 2);

  return (
    <div className="space-y-6">
      <PageHeader title={greeting} subtitle={f.dateLong(now)} />

      {demo && (
        <Card className="flex flex-wrap items-center justify-between gap-2 border-info/30 bg-info-soft">
          <p className="text-sm font-medium text-info">{t('home.demoBanner')}</p>
          <Button size="sm" variant="ghost" className="text-info" onClick={async () => { if (confirm(`${t('home.removeDemo')}?`)) await removeSampleData(); }}>{t('home.removeDemo')}</Button>
        </Card>
      )}

      {backupDue && (
        <Card className="flex items-start gap-3 border-warn/30 bg-warn-soft">
          <HardDriveDownload className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-sm text-ink">{backupDays !== null ? t('home.backupReminder', { days: backupDays }) : t('home.backupNever')}</p>
            <Link href="/profile/data" className="inline-flex min-h-9 items-center text-sm font-semibold text-warn">{t('home.backupNow')}</Link>
          </div>
          <Button size="icon" variant="ghost" aria-label={t('common.dismiss')} onClick={() => void addDismissed(`backup:${today}`)}><X className="size-4" /></Button>
        </Card>
      )}

      {active && (
        <Card className="space-y-3 border-accent-text/40">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-accent-text">{t('home.workoutInProgress')}</p>
            <p className="text-lg font-semibold">{active.name || t('train.emptyWorkout')} <Badge>{t(`sessionType.${active.type}`)}</Badge></p>
            <p className="text-sm text-muted">{t('home.startedAgo', { time: `${f.date(active.startedAt)} ${f.time(active.startedAt)}` })}</p>
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Button variant="primary" size="lg" onClick={() => router.push('/train/active')}><Play className="size-5" />{t('home.resumeWorkout')}</Button>
            <Button variant="danger" size="lg" aria-label={t('workout.discard')} onClick={async () => {
              if (!confirm(t('workout.discardConfirm'))) return;
              clearRest();
              await deleteSession(active.id);
            }}><Trash2 className="size-5" /></Button>
          </div>
        </Card>
      )}

      <Section title={t('home.todayPlan')} action={<Link href="/profile/schedule" className="text-sm font-medium text-accent-text">{t('home.editSchedule')}</Link>}>
        {plan && schedule && (
          schedule.length === 0 ? (
            <Card className="flex items-start gap-3">
              <CalendarDays className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{t('home.planWeek')}</p>
                <p className="text-sm text-muted">{t('home.planWeekHint')}</p>
              </div>
            </Card>
          ) : isRestDay(plan) ? (
            <Card className="flex items-start gap-3">
              <BedDouble className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden="true" />
              <div><p className="font-medium">{t('home.restDay')}</p><p className="text-sm text-muted">{t('home.restDayHint')}</p></div>
            </Card>
          ) : plan.length === 0 ? (
            <Card><p className="font-medium">{t('home.nothingPlanned')}</p><p className="text-sm text-muted">{t('home.nothingPlannedHint')}</p></Card>
          ) : (
            <Card className="divide-y divide-border p-0">
              {plan.filter((i) => i.entry.kind !== 'rest').map((item) => (
                <PlanRow key={item.entry.id} item={item} templates={templates} disabled={!!active}
                  onStart={(template) => setStarting({ template, type: item.entry.sessionType })} />
              ))}
            </Card>
          )
        )}
        {!active && (
          <div className="grid gap-2 min-[360px]:grid-cols-2">
            <Button variant={plan?.some((i) => i.status === 'planned' && i.entry.kind === 'workout') ? 'secondary' : 'primary'} size="lg" onClick={() => setChoosing(true)}>
              <Play className="size-5" />{t('home.startWorkout')}
            </Button>
            <Button variant="outline" size="lg" onClick={() => router.push('/history/cardio?new=1')}>{t('home.logCardio')}</Button>
          </div>
        )}
      </Section>

      {model && (
        <Section title={t('home.thisWeek')}>
          <Card className="space-y-3">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="num text-2xl font-bold">{t('home.weekProgress', { done: model.streak.thisWeek, target: model.streak.target })}</p>
                {model.streak.metThisWeek && <p className="text-sm font-medium text-accent-text">✓ {t('insights.target_met', { streak: model.streak.current })}</p>}
              </div>
              <div className="text-right">
                <p className="flex items-center justify-end gap-1 text-xs text-muted"><Flame className="size-4 text-accent-text" aria-hidden="true" />{t('home.streak')}</p>
                <p className="num font-semibold">{tp('home.streakWeeks', model.streak.current)}</p>
              </div>
            </div>
            <ProgressBar value={model.streak.thisWeek} max={model.streak.target} label={t('home.thisWeek')} />
          </Card>
        </Section>
      )}

      <ProgramStatus compact onOpen={() => { const a = activeProgram(prefs); if (a) setViewingPlan(a.program); }} />
      {viewingPlan && <ProgramSheet open program={viewingPlan} onClose={() => setViewingPlan(null)} />}

      {insight && (
        <InsightCard insight={insight} onDismiss={() => void addDismissed(insight.id)} />
      )}

      {model && model.recovery.length > 0 && !prefs.dismissed.includes(recoveryKey) && (
        <Card className="flex items-start gap-3">
          <HeartPulse className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{t('home.recoveryTitle')}</p>
            <ul className="text-sm text-muted">
              {model.recovery.slice(0, 4).map((r) => <li key={r.muscle}>{t('home.recoveryItem', { muscle: t(`muscles.${r.muscle}`), sets: r.sets, hours: r.hoursAgo })}</li>)}
            </ul>
            <p className="mt-1 text-xs text-faint">{t('home.recoveryHint')}</p>
          </div>
          <Button size="icon" variant="ghost" aria-label={t('common.dismiss')} onClick={() => void addDismissed(recoveryKey)}><X className="size-4" /></Button>
        </Card>
      )}

      {model?.recentRecord && (
        <Link href={`/progress/exercise?key=${encodeURIComponent(model.recentRecord.history.key)}`} className="block">
          <Card className="flex items-center gap-3 hover:bg-surface-2/50">
            <Trophy className="size-5 shrink-0 text-accent-text" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-muted">{t('home.recentPR')} · {f.date(model.recentRecord.pr.date)}</p>
              <p className="truncate font-semibold">{model.nameOf(model.recentRecord.history)}</p>
              <p className="text-sm text-muted">{t(prLabelKey(model.recentRecord.pr.kind))}</p>
            </div>
            <p className="num shrink-0 font-semibold">{formatPR(model.recentRecord.pr, f, t('units.reps')).value}</p>
          </Card>
        </Link>
      )}

      {activeGoals.length > 0 && (
        <Section title={t('home.goals')} action={<Link href="/profile/goals" className="text-sm font-medium text-accent-text">{t('home.viewAll')}</Link>}>
          <div className="space-y-3">{activeGoals.map((v) => <GoalCard key={v.goal.id} view={v} exercises={exercises} />)}</div>
        </Section>
      )}

      {last && training && (
        <Section title={t('home.lastSession')}>
          <Link href={`/history/session?id=${last.id}`} className="block">
            <Card className="space-y-3 hover:bg-surface-2/50">
              <p className="flex flex-wrap items-center gap-2 font-semibold">{last.name} <Badge>{t(`sessionType.${last.type}`)}</Badge> <span className="text-sm font-normal text-muted">{f.date(last.startedAt)}</span></p>
              {(() => {
                const tot = sessionTotals(last, training.setsBySession.get(last.id) ?? []);
                return (
                  <dl className="grid grid-cols-3 gap-3 text-sm">
                    <div><dt className="text-xs text-muted">{t('summary.duration')}</dt><dd className="num font-semibold">{tot.durationSec ? f.minutes(tot.durationSec) : '—'}</dd></div>
                    <div><dt className="text-xs text-muted">{t('summary.workingSets')}</dt><dd className="num font-semibold">{tot.workingSets}</dd></div>
                    <div><dt className="text-xs text-muted">{t('summary.volume')}</dt><dd className="num font-semibold">{f.bigWeight(tot.volume)}</dd></div>
                  </dl>
                );
              })()}
            </Card>
          </Link>
        </Section>
      )}

      {training && !last && !active && (
        <Card className="flex items-start gap-3">
          <Dumbbell className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden="true" />
          <div><p className="font-medium">{t('home.emptyTitle')}</p><p className="text-sm text-muted">{t('home.emptyText')}</p></div>
        </Card>
      )}

      {choosing && <ChooseWorkout templates={(templates ?? []).filter((x) => !x.archived && x.exercises.length)} onClose={() => setChoosing(false)} />}
      {starting && <StartSheet open template={starting.template} defaultType={starting.type} onClose={() => setStarting(null)} />}
    </div>
  );
}

function PlanRow({ item, templates, disabled, onStart }: { item: PlanItem; templates: WorkoutTemplate[] | undefined; disabled: boolean; onStart: (t?: WorkoutTemplate) => void }) {
  const { t, f } = useApp();
  const router = useRouter();
  const { entry, status, date, movedFrom } = item;
  const tomorrow = dayKey(addDays(fromDayKey(date), 1));
  const template = templates?.find((x) => x.id === entry.templateId);
  return (
    <div className="space-y-2 px-4 py-3">
      <div className="flex items-center gap-3">
        <span className={status === 'done' ? 'text-accent-text' : 'text-muted'}>{status === 'done' ? <Check className="size-5" /> : <EntryIcon e={entry} />}</span>
        <div className="min-w-0 flex-1">
          <p className={status === 'skipped' ? 'truncate font-medium text-muted line-through' : 'truncate font-medium'}>{entryLabel(entry, templates, t)}</p>
          <p className="text-xs text-muted">
            {[entry.kind === 'workout' && entry.sessionType ? t(`sessionType.${entry.sessionType}`) : null, entry.time,
              movedFrom ? t('home.movedFrom', { day: f.date(fromDayKey(movedFrom), { weekday: 'long' }) }) : null].filter(Boolean).join(' · ')}
          </p>
        </div>
        {status === 'done' && <Badge tone="accent">{t('home.done')}</Badge>}
        {status === 'skipped' && <Badge>{t('home.skipped')}</Badge>}
      </div>
      {status === 'planned' && (
        <div className="flex flex-wrap gap-2 pl-8">
          {entry.kind === 'workout'
            ? <Button size="sm" variant="primary" disabled={disabled} onClick={() => onStart(template)}><Play className="size-4" />{t('common.start')}</Button>
            : <Button size="sm" variant="primary" onClick={() => router.push(`/history/cardio?new=1&activity=${entry.activity ?? 'run'}`)}>{t('home.log')}</Button>}
          <Button size="sm" variant="ghost" onClick={() => skipPlanned(date, entry.id)}>{t('home.skipToday')}</Button>
          <Button size="sm" variant="ghost" onClick={() => movePlanned(movedFrom ?? date, entry.id, tomorrow)}>{t('home.moveTomorrow')}</Button>
        </div>
      )}
      {(status === 'skipped' || (status === 'planned' && movedFrom)) && (
        <div className="pl-8"><Button size="sm" variant="ghost" onClick={() => restorePlanned(date, entry.id)}>{t('home.unskip')}</Button></div>
      )}
    </div>
  );
}

function InsightCard({ insight, onDismiss }: { insight: Insight; onDismiss: () => void }) {
  const { t, tp } = useApp();
  let text = '';
  let href: string | null = null;
  switch (insight.kind) {
    case 'records_week': text = tp('insights.records_week', insight.count); href = '/progress'; break;
    case 'target_met': text = t('insights.target_met', { streak: insight.streak }); break;
    case 'streak_at_risk': text = tp('insights.streak_at_risk', insight.remaining, { streak: insight.streak }); break;
    case 'plateau':
      text = t('insights.plateau', { exercise: insight.exerciseName, sessions: insight.sessions, type: t(`sessionType.${insight.type}`).toLowerCase() });
      href = `/progress/exercise?key=${encodeURIComponent(insight.exerciseKey)}`;
      break;
    case 'muscle_low': text = t('insights.muscle_low', { muscle: t(`muscles.${insight.muscle}`), sets: insight.sets, min: insight.min }); href = '/progress'; break;
    case 'first_steps': text = t('insights.first_steps'); href = '/train'; break;
  }
  return (
    <Card className="flex items-start gap-3">
      <Lightbulb className="mt-0.5 size-5 shrink-0 text-accent-text" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{insight.kind === 'plateau' ? t('insights.plateauTitle') : t('home.insight')}</p>
        <p className="text-sm">{text}</p>
        {href && <Link href={href} className="inline-flex min-h-9 items-center text-sm font-semibold text-accent-text">{t('insights.open')}</Link>}
      </div>
      <Button size="icon" variant="ghost" aria-label={t('common.dismiss')} onClick={onDismiss}><X className="size-4" /></Button>
    </Card>
  );
}

function ChooseWorkout({ templates, onClose }: { templates: WorkoutTemplate[]; onClose: () => void }) {
  const { t } = useApp();
  const [picked, setPicked] = useState<WorkoutTemplate | 'empty' | null>(null);
  if (picked) return <StartSheet open template={picked === 'empty' ? undefined : picked} onClose={onClose} />;
  return (
    <Sheet open onClose={onClose} title={t('home.chooseWorkout')}>
      <div className="space-y-2">
        {templates.map((tpl) => (
          <Button key={tpl.id} variant="outline" size="lg" className="w-full justify-start" onClick={() => setPicked(tpl)}>{tpl.name}</Button>
        ))}
        <Button variant="secondary" size="lg" className="w-full justify-start" onClick={() => setPicked('empty')}>{t('train.emptyWorkout')}</Button>
      </div>
    </Sheet>
  );
}
