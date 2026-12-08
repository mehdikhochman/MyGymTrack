'use client';

import { useMemo, useState } from 'react';
import { useApp } from '@/components/app/AppProvider';
import { Button, Field, Input, Segmented, Select, Sheet } from '@/components/ui';
import { GOAL_TYPES, MEASUREMENTS, type Exercise, type Goal, type GoalType, type Measurement, type Preferences } from '@/lib/db/types';
import { GOAL_UNITS, goalCurrent } from '@/lib/domain/goals';
import {
  cmToUnit, formatDuration, kgToUnit, kmToUnit, paceToUnit, parseDecimal, parseDuration, roundTo, unitToCm, unitToKg, unitToKm, unitToPace,
} from '@/lib/domain/units';
import { goalContext } from '@/lib/data/progress';
import { deleteGoal, newGoal, saveGoal, setGoalStatus } from '@/lib/data/goals';
import { exerciseName } from '@/lib/data/names';
import { useBodyMetrics, useCardio, useTraining } from '@/lib/hooks';

type Units = Pick<Preferences, 'weightUnit' | 'distanceUnit' | 'lengthUnit'>;

/** Canonical value -> text in the user's unit. */
function toInput(type: GoalType, value: number | null | undefined, u: Units) {
  if (value === null || value === undefined) return '';
  switch (GOAL_UNITS[type]) {
    case 'weight': return String(roundTo(kgToUnit(value, u.weightUnit), 2));
    case 'distance': return String(roundTo(kmToUnit(value, u.distanceUnit), 2));
    case 'pace': return formatDuration(paceToUnit(value, u.distanceUnit));
    case 'length': return String(roundTo(cmToUnit(value, u.lengthUnit), 1));
    default: return String(Math.round(value));
  }
}

/** Text in the user's unit -> canonical value (null when invalid). */
function fromInput(type: GoalType, text: string, u: Units) {
  if (GOAL_UNITS[type] === 'pace') {
    const sec = parseDuration(text);
    return sec && sec > 0 ? unitToPace(sec, u.distanceUnit) : null;
  }
  const n = parseDecimal(text);
  if (n === null || n < 0) return null;
  switch (GOAL_UNITS[type]) {
    case 'weight': return unitToKg(n, u.weightUnit);
    case 'distance': return unitToKm(n, u.distanceUnit);
    case 'length': return unitToCm(n, u.lengthUnit);
    default: return Math.round(n);
  }
}

const STRENGTH: GoalType[] = ['weight', 'reps', 'e1rm'];

export function GoalForm({ goal, exercises, onClose }: { goal: Goal | null; exercises: Exercise[]; onClose: () => void }) {
  const { t, prefs, lang } = useApp();
  const training = useTraining();
  const cardio = useCardio();
  const body = useBodyMetrics();
  const [draft, setDraft] = useState<Goal>(() => goal ?? newGoal());
  const [target, setTarget] = useState(() => (goal ? toInput(goal.type, goal.targetValue, prefs) : ''));
  const [start, setStart] = useState(() => (goal ? toInput(goal.type, goal.startValue, prefs) : ''));
  const [weight, setWeight] = useState(() => (goal?.weightKg ? toInput('weight', goal.weightKg, prefs) : ''));
  const [minDist, setMinDist] = useState(() => (goal?.minDistanceKm ? toInput('run_distance', goal.minDistanceKm, prefs) : ''));
  const [error, setError] = useState<string | null>(null);

  const unitLabel = {
    weight: prefs.weightUnit, reps: t('goals.reps'), count: t('goals.workouts'), weeks: t('goals.weeks'),
    distance: prefs.distanceUnit, pace: prefs.distanceUnit === 'km' ? 'min/km' : 'min/mi', length: prefs.lengthUnit,
  }[GOAL_UNITS[draft.type]];

  const exerciseOptions = useMemo(
    () => exercises.filter((e) => !e.archived || e.id === draft.exerciseId).map((e) => ({ id: e.id, name: exerciseName(e, lang) })).sort((a, b) => a.name.localeCompare(b.name, lang)),
    [exercises, draft.exerciseId, lang],
  );

  // Current level, used as the default starting value.
  const candidate = (): Goal => ({
    ...draft,
    convention: STRENGTH.includes(draft.type) ? exercises.find((e) => e.id === draft.exerciseId)?.defaultConvention : undefined,
    weightKg: draft.type === 'reps' ? fromInput('weight', weight, prefs) ?? undefined : undefined,
    minDistanceKm: draft.type === 'pace' ? fromInput('run_distance', minDist, prefs) ?? undefined : undefined,
  });
  const current = training && cardio && body ? goalCurrent(candidate(), goalContext(training, cardio, body, prefs.weeklyTarget)) : null;

  const save = async () => {
    const g = candidate();
    if (STRENGTH.includes(g.type) && !g.exerciseId) return setError(t('goals.needExercise'));
    const targetValue = fromInput(g.type, target, prefs);
    const startValue = start.trim() ? fromInput(g.type, start, prefs) : current ?? 0;
    if (targetValue === null || startValue === null || Math.abs(targetValue - startValue) < 1e-6) return setError(t('goals.invalid'));
    await saveGoal({
      ...g, targetValue, startValue,
      exerciseId: STRENGTH.includes(g.type) ? g.exerciseId : undefined,
      measurement: g.type === 'measurement' ? g.measurement ?? 'waist' : undefined,
      scope: g.type === 'run_distance' || g.type === 'ride_distance' ? g.scope ?? 'weekly' : undefined,
    });
    onClose();
  };

  const act = async (fn: () => Promise<unknown>) => { await fn(); onClose(); };
  const setType = (type: GoalType) => { setDraft({ ...draft, type }); setTarget(''); setStart(''); setError(null); };

  return (
    <Sheet open onClose={onClose} title={goal ? t('goals.edit') : t('goals.new')}
      footer={<div className="flex gap-2"><Button className="flex-1" onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" className="flex-1" onClick={save}>{t('common.save')}</Button></div>}>
      <div className="space-y-4">
        <Field label={t('goals.type')} htmlFor="goal-type">
          <Select id="goal-type" value={draft.type} onChange={(e) => setType(e.target.value as GoalType)}>
            {GOAL_TYPES.map((g) => <option key={g} value={g}>{t(`goals.types.${g}`)}</option>)}
          </Select>
        </Field>

        {STRENGTH.includes(draft.type) && (
          <Field label={t('goals.exercise')} htmlFor="goal-ex">
            <Select id="goal-ex" value={draft.exerciseId ?? ''} onChange={(e) => { setDraft({ ...draft, exerciseId: e.target.value || undefined }); setStart(''); }}>
              <option value="">{t('goals.chooseExercise')}</option>
              {exerciseOptions.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </Select>
          </Field>
        )}
        {draft.type === 'reps' && (
          <Field label={`${t('goals.atWeight')} (${prefs.weightUnit})`} htmlFor="goal-w">
            <Input id="goal-w" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
          </Field>
        )}
        {(draft.type === 'run_distance' || draft.type === 'ride_distance') && (
          <div className="space-y-1.5">
            <p className="text-sm font-medium">{t('goals.scope')}</p>
            <Segmented label={t('goals.scope')} value={draft.scope ?? 'weekly'} onChange={(scope) => setDraft({ ...draft, scope })}
              options={[{ value: 'weekly', label: t('goals.scopeWeekly') }, { value: 'single', label: t('goals.scopeSingle') }]} />
          </div>
        )}
        {draft.type === 'pace' && (
          <Field label={`${t('goals.minDistance')} (${prefs.distanceUnit})`} htmlFor="goal-md">
            <Input id="goal-md" inputMode="decimal" value={minDist} onChange={(e) => setMinDist(e.target.value)} />
          </Field>
        )}
        {draft.type === 'measurement' && (
          <Field label={t('goals.measurement')} htmlFor="goal-m">
            <Select id="goal-m" value={draft.measurement ?? 'waist'} onChange={(e) => setDraft({ ...draft, measurement: e.target.value as Measurement })}>
              {MEASUREMENTS.map((m) => <option key={m} value={m}>{t(`measurements.${m}`)}</option>)}
            </Select>
          </Field>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label={`${t('goals.start')} (${unitLabel})`} htmlFor="goal-start" hint={!goal ? t('goals.startHint') : undefined}>
            <Input id="goal-start" inputMode={GOAL_UNITS[draft.type] === 'pace' ? 'text' : 'decimal'} value={start}
              placeholder={toInput(draft.type, current ?? 0, prefs)} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label={`${t('goals.target')} (${unitLabel})`} htmlFor="goal-target">
            <Input id="goal-target" inputMode={GOAL_UNITS[draft.type] === 'pace' ? 'text' : 'decimal'} value={target}
              placeholder={GOAL_UNITS[draft.type] === 'pace' ? '5:00' : undefined} onChange={(e) => setTarget(e.target.value)} />
          </Field>
        </div>
        {current !== null && <p className="num text-sm text-muted">{t('goals.current', { value: toInput(draft.type, current, prefs) + ' ' + unitLabel })}</p>}

        <Field label={`${t('goals.deadline')} (${t('common.optional')})`} htmlFor="goal-date">
          <Input id="goal-date" type="date" value={draft.targetDate?.slice(0, 10) ?? ''}
            onChange={(e) => setDraft({ ...draft, targetDate: e.target.value ? new Date(`${e.target.value}T12:00:00`).toISOString() : undefined })} />
        </Field>

        {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}

        {goal && (
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            {goal.status !== 'completed'
              ? <Button size="sm" onClick={() => act(() => setGoalStatus(goal.id, 'completed'))}>{t('goals.complete')}</Button>
              : <Button size="sm" onClick={() => act(() => setGoalStatus(goal.id, 'active'))}>{t('goals.reopen')}</Button>}
            {goal.status !== 'archived'
              ? <Button size="sm" onClick={() => act(() => setGoalStatus(goal.id, 'archived'))}>{t('common.archive')}</Button>
              : <Button size="sm" onClick={() => act(() => setGoalStatus(goal.id, 'active'))}>{t('common.unarchive')}</Button>}
            <Button size="sm" variant="ghost" className="text-danger" onClick={() => { if (confirm(t('goals.deleteConfirm'))) void act(() => deleteGoal(goal.id)); }}>{t('common.delete')}</Button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
