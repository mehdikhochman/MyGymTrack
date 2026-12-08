'use client';

import { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { CheckCircle2, Target } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Card, ProgressBar } from '@/components/ui';
import type { Exercise, Goal } from '@/lib/db/types';
import { daysLeft, GOAL_UNITS, goalCurrent, goalProgress, goalReached, isWeeklyGoal } from '@/lib/domain/goals';
import { goalContext } from '@/lib/data/progress';
import { setGoalStatus } from '@/lib/data/goals';
import { exerciseName } from '@/lib/data/names';
import type { Format } from '@/lib/i18n/format';
import type { TFn } from '@/components/app/AppProvider';
import { useBodyMetrics, useCardio, useExercises, useGoals, useTraining } from '@/lib/hooks';

export type GoalView = { goal: Goal; current: number | null; progress: number; reached: boolean; weekly: boolean; daysLeft: number | null };

/** Formats a goal value in the user's units. */
export function goalValue(goal: Goal, value: number, f: Format, t: TFn) {
  switch (GOAL_UNITS[goal.type]) {
    case 'weight': return f.weight(value);
    case 'reps': return `${f.int(value)} ${t('goals.reps')}`;
    case 'count': return `${f.int(value)} ${t('goals.workouts')}`;
    case 'weeks': return `${f.int(value)} ${t('goals.weeks')}`;
    case 'distance': return f.distance(value);
    case 'pace': return f.pace(value);
    case 'length': return f.length(value);
  }
}

/** The number alone, in the same unit as goalValue (for "now → target" lines). */
export function goalNumber(goal: Goal, value: number, f: Format) {
  switch (GOAL_UNITS[goal.type]) {
    case 'weight': return f.num(f.weightValue(value), 2);
    case 'distance': return f.num(f.distanceValue(value), 2);
    case 'pace': return f.pace(value).split(' ')[0];
    case 'length': return f.num(f.lengthValue(value), 1);
    default: return f.int(value);
  }
}

export function goalTitle(goal: Goal, exercises: Exercise[] | undefined, lang: 'en' | 'fr', f: Format, t: TFn) {
  const ex = goal.exerciseId ? exercises?.find((e) => e.id === goal.exerciseId) : undefined;
  const exName = ex ? exerciseName(ex, lang) : '';
  switch (goal.type) {
    case 'weight': case 'e1rm': return `${exName} · ${t(`goals.types.${goal.type}`)}`;
    case 'reps': return `${exName} · ${t('metric.repsAt', { weight: f.weight(goal.weightKg ?? 0) })}`;
    case 'measurement': return goal.measurement ? t(`measurements.${goal.measurement}`) : t('goals.types.measurement');
    case 'run_distance': case 'ride_distance':
      return `${t(`goals.types.${goal.type}`)} · ${goal.scope === 'single' ? t('goals.scopeSingle') : t('goals.scopeWeekly')}`;
    default: return t(`goals.types.${goal.type}`);
  }
}

const celebrated = new Set<string>();

/** Goal progress from logged data. Reached one-off goals are marked completed (once) with a short celebration. */
export function useGoalViews() {
  const { prefs, toast, t, f, lang } = useApp();
  const goals = useGoals();
  const training = useTraining();
  const cardio = useCardio();
  const body = useBodyMetrics();
  const exercises = useExercises();

  const views = useMemo(() => {
    if (!goals || !training || !cardio || !body) return undefined;
    const ctx = goalContext(training, cardio, body, prefs.weeklyTarget);
    return goals.map((goal): GoalView => {
      const current = goalCurrent(goal, ctx);
      return {
        goal, current, progress: goal.status === 'completed' ? 1 : goalProgress(goal, current),
        reached: goal.status === 'completed' || goalReached(goal, current), weekly: isWeeklyGoal(goal), daysLeft: daysLeft(goal, ctx.now),
      };
    });
  }, [goals, training, cardio, body, prefs.weeklyTarget]);

  useEffect(() => {
    if (!views) return;
    for (const v of views) {
      if (v.goal.status !== 'active' || v.weekly || !v.reached || celebrated.has(v.goal.id)) continue;
      celebrated.add(v.goal.id);
      void setGoalStatus(v.goal.id, 'completed');
      toast(t('goals.celebrate', { name: goalTitle(v.goal, exercises, lang, f, t) }));
    }
  }, [views, exercises, lang, f, t, toast]);

  return { views, exercises };
}

export function GoalCard({ view, exercises, onSelect }: { view: GoalView; exercises: Exercise[] | undefined; onSelect?: () => void }) {
  const { t, tp, f, lang } = useApp();
  const { goal, current, progress, reached, weekly } = view;
  const body = (
      <Card className="space-y-2.5 text-left hover:bg-surface-2/50">
        <div className="flex items-start gap-3">
          <span className={reached ? 'text-accent-text' : 'text-muted'}>{reached ? <CheckCircle2 className="size-5" /> : <Target className="size-5" />}</span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-tight">{goalTitle(goal, exercises, lang, f, t)}</p>
            <p className="num text-sm text-muted">
              {current === null ? `${t('goals.noData')} · ` : t('goals.current', { value: `${goalNumber(goal, current, f)} → ` })}
              {goalValue(goal, goal.targetValue, f, t)}
            </p>
          </div>
          {goal.status === 'completed' ? (
            <Badge tone="accent">{goal.completedAt ? t('goals.reachedOn', { date: f.date(goal.completedAt) }) : t('goals.reached')}</Badge>
          ) : weekly ? (
            <Badge tone={reached ? 'accent' : 'neutral'}>{t('goals.thisWeek')}</Badge>
          ) : null}
        </div>
        <ProgressBar value={progress * 100} max={100} label={goalTitle(goal, exercises, lang, f, t)} />
        {goal.status === 'active' && view.daysLeft !== null && !weekly && (
          <p className="text-xs text-muted">{view.daysLeft < 0 ? t('goals.overdue') : tp('goals.daysLeft', view.daysLeft)}</p>
        )}
      </Card>
  );
  return onSelect
    ? <button type="button" onClick={onSelect} className="block w-full">{body}</button>
    : <Link href="/profile/goals" className="block">{body}</Link>;
}
