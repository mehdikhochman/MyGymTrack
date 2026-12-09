'use client';

import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronsDown, MoreHorizontal, Plus, RefreshCw, SkipForward, Trash2, Trophy, X, Lightbulb } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Button, Card, Field, Input, Select, Sheet, Textarea, cn } from '@/components/ui';
import { ExercisePicker } from '@/components/exercises/ExercisePicker';
import { CONVENTIONS, type Exercise, type Session, type SessionExercise, type SetLog } from '@/lib/db/types';
import { exerciseKey, performanceOf, type ExercisePerformance } from '@/lib/domain/calc';
import { recordsAgainst, type PRKind } from '@/lib/domain/records';
import { previousPerformance } from '@/lib/domain/prefill';
import { suggestNext } from '@/lib/domain/overload';
import { byComparable } from '@/lib/data/training';
import { sessionExerciseName } from '@/lib/data/names';
import {
  addDropSet, addExercise, addSet, completeSet, moveExercise, removeExercise, replaceExercise, updateSession, updateSessionExercise, updateSet,
} from '@/lib/data/workouts';
import { useExercises, useSession, useTraining } from '@/lib/hooks';
import { addDismissed, NO_SUGGEST } from '@/lib/data/prefs';
import { activeProgram } from '@/lib/data/programs';
import { SetRow } from './SetRow';
import { clearRest, startRest } from './rest';
import { unlockAudio } from './RestTimer';

/** Logs or edits a session. `active` = live workout (rest timer, suggestions); `edit` = correcting history. */
export function SessionEditor({ sessionId, mode }: { sessionId: string; mode: 'active' | 'edit' }) {
  const { t, prefs, lang } = useApp();
  const data = useSession(sessionId);
  const training = useTraining();
  const exercises = useExercises();
  const [picking, setPicking] = useState<null | { replace?: number }>(null);
  const [options, setOptions] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const liveById = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e])), [exercises]);
  const history = useMemo(() => (training ? byComparable(training, { excludeSessionId: sessionId }) : null), [training, sessionId]);

  if (!data || !history) return null;
  const { session, sets } = data;
  // Workouts from the plan being followed show this week's effort rule; no load increases in the easy week.
  const plan = activeProgram(prefs, new Date(session.startedAt));
  const planSession = mode === 'active' && !!plan && !!session.templateId?.startsWith(`tpl_${plan.program.id}_`);

  async function onPick(e: Exercise) {
    if (picking?.replace !== undefined) await replaceExercise(sessionId, picking.replace, e, lang);
    else await addExercise(sessionId, e, lang, prefs.restDefaultSec);
  }

  return (
    <div className="space-y-4">
      {planSession && plan && (
        <p className={cn('rounded-2xl px-3 py-2 text-sm', plan.phase === 'deload' ? 'bg-warn-soft text-warn' : 'bg-surface-2 text-muted')}>
          <span className="font-semibold">{t('program.weekOf', { week: Math.min(plan.week, plan.total), total: plan.total })} · </span>{t(`program.phase_${plan.phase}`)}
        </p>
      )}
      {session.exercises.length === 0 && <Card><p className="text-sm text-muted">{t('workout.noExercises')}</p></Card>}
      {session.exercises.map((ex, order) => {
        // Only sessions before this one count as "previous" (matters when editing history).
        const prior = (history.get(exerciseKey(ex))?.perfs ?? []).filter((p) => p.date < session.startedAt);
        return (
          <ExerciseBlock key={`${order}-${ex.exerciseId}`} session={session} ex={ex} order={order} live={liveById.get(ex.exerciseId)}
            sets={sets.filter((s) => s.exerciseOrder === order)} prior={prior} mode={mode}
            expanded={expanded} setExpanded={setExpanded} onOptions={() => setOptions(order)} holdLoad={planSession && plan?.phase === 'deload'} />
        );
      })}
      <Button variant="outline" size="lg" className="w-full" onClick={() => setPicking({})}><Plus className="size-5" />{t('workout.addExercise')}</Button>

      <ExercisePicker open={!!picking} onClose={() => setPicking(null)} onPick={onPick}
        title={picking?.replace !== undefined ? t('workout.replace') : t('workout.addExercise')} />
      {options !== null && session.exercises[options] && (
        <ExerciseOptions session={session} order={options} onClose={() => setOptions(null)}
          onReplace={() => { setPicking({ replace: options }); setOptions(null); }} />
      )}
    </div>
  );
}

function ExerciseBlock({ session, ex, order, live, sets, prior, mode, expanded, setExpanded, onOptions, holdLoad }: {
  session: Session; ex: SessionExercise; order: number; live?: Exercise; sets: SetLog[]; prior: ExercisePerformance[];
  mode: 'active' | 'edit'; expanded: string | null; setExpanded: (id: string | null) => void; onOptions: () => void; holdLoad?: boolean;
}) {
  const { t, f, lang, prefs, toast } = useApp();
  const previous = previousPerformance(prior, session.type);
  const current = performanceOf(session, ex, sets);
  const records = recordsAgainst(prior, current, ex.tracking);
  const sameType = previous?.source === 'same' ? previous.perf : null;
  const dismissKey = `sugg:${session.id}:${order}`;
  const suggestion = mode === 'active' && prefs.suggestions && sameType && !holdLoad
    && !prefs.dismissed.includes(dismissKey) && !prefs.dismissed.includes(NO_SUGGEST + ex.exerciseId)
    ? suggestNext(sameType.sets, { repMin: ex.repMin, repMax: ex.repMax }, prefs.increments[ex.equipment] ?? 2.5, ex.tracking)
    : null;
  const incompatible = live && ex.convention !== live.defaultConvention;

  // Which completed set carries each record badge.
  const badges = new Map<string, PRKind[]>();
  const tag = (id: string | undefined, k: PRKind) => { if (id) badges.set(id, [...(badges.get(id) ?? []), k]); };
  const done = sets.filter((s) => s.completed && s.kind === 'working');
  for (const r of records) {
    if (r.kind === 'weight') tag(done.find((s) => Math.round((s.weightKg ?? 0) * 100) === Math.round(r.value * 100))?.id, 'weight');
    if (r.kind === 'reps') tag(done.find((s) => Math.round((s.weightKg ?? 0) * 100) === Math.round((r.weightKg ?? 0) * 100) && s.reps === r.value)?.id, 'reps');
    if (r.kind === 'e1rm') tag([...done].sort((a, b) => (b.weightKg ?? 0) * (1 + (b.reps ?? 0) / 30) - (a.weightKg ?? 0) * (1 + (a.reps ?? 0) / 30))[0]?.id, 'e1rm');
    if (r.kind === 'duration') tag([...done].sort((a, b) => (b.durationSec ?? 0) - (a.durationSec ?? 0))[0]?.id, 'duration');
  }
  const volumePR = records.some((r) => r.kind === 'volume');

  async function onCompleted(set: SetLog, completed: boolean) {
    unlockAudio();
    await completeSet(set.id, completed);
    if (completed) {
      setExpanded(null);
      // No rest before a drop set: it follows straight on.
      const next = sets.find((s) => s.setNumber === set.setNumber + 1);
      const dropNext = next?.drop && !next.completed;
      if (mode === 'active' && set.kind === 'working' && prefs.restAutoStart && !dropNext) startRest(session.id, ex.restSec || prefs.restDefaultSec);
    } else if (mode === 'active') {
      toast(t('workout.undoSet'));
    }
  }

  function applySuggestion() {
    if (!suggestion) return;
    for (const s of sets) {
      if (s.completed || s.kind !== 'working' || s.drop) continue;
      void updateSet(s.id, ex.tracking === 'duration' ? { durationSec: suggestion.durationSec ?? null } : { weightKg: suggestion.weightKg ?? s.weightKg, reps: suggestion.reps });
    }
  }

  const prevLine = previous
    ? previous.perf.completedSets.filter((s) => s.kind === 'working')
      .map((s) => (s.drop ? `${t('setKind.dropShort')} ` : '') + (ex.tracking === 'duration' ? f.duration(s.durationSec ?? 0) : ex.tracking === 'reps_only' ? `${s.reps}` : `${f.weightValue(s.weightKg ?? 0)}×${s.reps}`)).join(' · ')
    : null;
  const target = suggestion && (ex.tracking === 'reps_only' || suggestion.weightKg === null
    ? `${suggestion.reps} ${t('units.reps')}`
    : `${f.weight(suggestion.weightKg)} × ${suggestion.reps}`);
  const suggestionText = suggestion && (
    suggestion.kind === 'add_time' ? t('workout.suggestionTime', { time: f.duration(suggestion.durationSec ?? 0) })
      : t(suggestion.kind === 'add_weight' ? 'workout.suggestionAddWeight' : suggestion.kind === 'reach_range' ? 'workout.suggestionReach' : suggestion.kind === 'hold' ? 'workout.suggestionHold' : 'workout.suggestionAddReps', { target: target ?? '' })
  );

  return (
    <Card className={cn('space-y-2 p-3', ex.skipped && 'opacity-60')}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 px-1">
          <h3 className="truncate text-[17px] font-semibold">{sessionExerciseName(ex, live, lang)}</h3>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
            <span>{t(`muscles.${ex.primaryMuscle}`)}</span>
            <span aria-hidden="true">·</span>
            <span>{ex.repMin === ex.repMax ? ex.repMin : `${ex.repMin}–${ex.repMax}`} {t('units.reps')}</span>
            {ex.tracking !== 'reps_only' && ex.tracking !== 'duration' && (
              <Badge tone={incompatible ? 'warn' : 'neutral'}>{ex.convention === 'custom' && ex.conventionLabel ? ex.conventionLabel : t(`convention.${ex.convention}`)}</Badge>
            )}
            {ex.skipped && <Badge>{t('workout.skippedLabel')}</Badge>}
            {volumePR && <Badge tone="accent"><Trophy className="size-3" />{t('workout.prVolume')}</Badge>}
          </div>
        </div>
        <Button size="icon" variant="ghost" aria-label={t('workout.options')} onClick={onOptions}><MoreHorizontal className="size-5" /></Button>
      </div>

      <div className="px-1 text-xs">
        {previous ? (
          <p className="text-muted">
            <span className="font-semibold text-ink">{previous.source === 'same' ? t('workout.sameType', { type: t(`sessionType.${previous.perf.type}`) }) : t('workout.fallback', { type: t(`sessionType.${previous.perf.type}`) })}</span>
            {' · '}{f.date(previous.perf.date)}{prevLine ? ` · ${prevLine}` : ''}
          </p>
        ) : <p className="text-muted">{t('workout.firstTime')}</p>}
        {incompatible && <p className="mt-1 text-warn">{t('workout.convIncompatible')}</p>}
        {ex.notes && <p className="mt-1 whitespace-pre-line text-ink/80">{ex.notes}</p>}
      </div>

      {suggestion && suggestionText && !ex.skipped && (
        <div className="flex items-center gap-2 rounded-xl bg-info-soft px-3 py-2 text-sm text-info">
          <span className="min-w-0 flex-1"><span className="font-semibold">{t('workout.suggested')} · </span>{suggestionText}</span>
          <Button size="sm" variant="ghost" className="text-info" onClick={applySuggestion}>{t('workout.useSuggestion')}</Button>
          <Button size="icon" variant="ghost" className="text-info" aria-label={t('workout.dismissSuggestion')} onClick={() => void addDismissed(dismissKey)}><X className="size-4" /></Button>
        </div>
      )}

      {!ex.skipped && (
        <>
          <div className="grid grid-cols-[2rem_3.6rem_1fr_1fr_2.75rem] gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-faint">
            <span className="text-center">{t('workout.set')}</span>
            <span>{t('workout.previous')}</span>
            {ex.tracking === 'duration' ? <span className="col-span-2 text-center">{t('workout.duration')}</span> : (
              <>
                <span className="text-center">{ex.tracking === 'bodyweight' ? `+${prefs.weightUnit}` : ex.tracking === 'assisted' ? `${t('workout.assistance')} ${prefs.weightUnit}` : ex.tracking === 'reps_only' ? '' : prefs.weightUnit}</span>
                <span className="text-center">{t('workout.reps')}</span>
              </>
            )}
            <span />
          </div>
          <div className="space-y-1">
            {sets.map((set, i) => (
              <SetRow key={set.id} set={set} ex={ex} prev={previous?.perf.completedSets[i]} expanded={expanded === set.id}
                onExpand={() => setExpanded(expanded === set.id ? null : set.id)} onCompleted={onCompleted}
                records={badges.get(set.id) ?? []} incrementKg={prefs.increments[ex.equipment] ?? 2.5} />
            ))}
          </div>
          {ex.tracking === 'duration' ? (
            <Button variant="ghost" size="sm" className="w-full" onClick={() => addSet(session.id, order)}><Plus className="size-4" />{t('workout.addSet')}</Button>
          ) : (
            <div className="grid grid-cols-2 gap-1">
              <Button variant="ghost" size="sm" onClick={() => addSet(session.id, order)}><Plus className="size-4" />{t('workout.addSet')}</Button>
              <Button variant="ghost" size="sm" onClick={() => {
                if (mode === 'active') clearRest(); // a drop set follows straight on
                void addDropSet(session.id, order, prefs.increments[ex.equipment] ?? 2.5);
              }}><ChevronsDown className="size-4" />{t('workout.addDropSet')}</Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function ExerciseOptions({ session, order, onClose, onReplace }: { session: Session; order: number; onClose: () => void; onReplace: () => void }) {
  const { t, prefs, toast } = useApp();
  const ex = session.exercises[order];
  const [label, setLabel] = useState(ex.conventionLabel ?? '');
  const last = session.exercises.length - 1;
  const act = async (fn: () => Promise<void>) => { await fn(); onClose(); };

  return (
    <Sheet open onClose={onClose} title={ex.name}>
      <div className="space-y-4">
        {ex.tracking !== 'reps_only' && ex.tracking !== 'duration' && (
          <Field label={t('workout.weightConvention')} htmlFor="conv">
            <Select id="conv" value={ex.convention} onChange={(e) => updateSessionExercise(session.id, order, { convention: e.target.value as SessionExercise['convention'] })}>
              {CONVENTIONS.map((c) => <option key={c} value={c}>{t(`convention.${c}`)}</option>)}
            </Select>
          </Field>
        )}
        {ex.convention === 'custom' && (
          <Field label={t('workout.customLabel')} htmlFor="conv-label">
            <Input id="conv-label" value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)}
              onBlur={() => updateSessionExercise(session.id, order, { conventionLabel: label.trim() || undefined })} />
          </Field>
        )}
        <Field label={t('common.notes')} htmlFor="ex-notes">
          <Textarea id="ex-notes" defaultValue={ex.notes ?? ''} maxLength={300} onBlur={(e) => updateSessionExercise(session.id, order, { notes: e.target.value || undefined })} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={onReplace}><RefreshCw className="size-4" />{t('workout.replace')}</Button>
          <Button onClick={() => act(() => updateSessionExercise(session.id, order, { skipped: !ex.skipped }))}><SkipForward className="size-4" />{ex.skipped ? t('workout.unskip') : t('workout.skipExercise')}</Button>
          <Button disabled={order === 0} onClick={() => act(() => moveExercise(session.id, order, order - 1))}><ArrowUp className="size-4" />{t('workout.moveUp')}</Button>
          <Button disabled={order === last} onClick={() => act(() => moveExercise(session.id, order, order + 1))}><ArrowDown className="size-4" />{t('workout.moveDown')}</Button>
        </div>
        {prefs.suggestions && !prefs.dismissed.includes(NO_SUGGEST + ex.exerciseId) && session.status === 'in_progress' && (
          <Button variant="ghost" className="w-full" onClick={() => act(async () => { await addDismissed(NO_SUGGEST + ex.exerciseId); toast(t('workout.suggestionsOffFor', { name: ex.name })); })}>
            <Lightbulb className="size-4" />{t('workout.noSuggestExercise')}
          </Button>
        )}
        <Button variant="danger" className="w-full" onClick={() => act(() => removeExercise(session.id, order))}><Trash2 className="size-4" />{t('workout.removeExercise')}</Button>
      </div>
    </Sheet>
  );
}

/** Session name and type, editable during a workout and in history. */
export function SessionMeta({ session }: { session: Session }) {
  const { t } = useApp();
  return (
    <div className="grid grid-cols-[1fr_auto] gap-2">
      <Input aria-label={t('common.name')} defaultValue={session.name} maxLength={80} onBlur={(e) => updateSession(session.id, { name: e.target.value.trim() || session.name })} />
      <Select aria-label={t('summary.type')} value={session.type} onChange={(e) => updateSession(session.id, { type: e.target.value as Session['type'] })} className="w-auto">
        {(['heavy', 'medium', 'light'] as const).map((s) => <option key={s} value={s}>{t(`sessionType.${s}`)}</option>)}
      </Select>
    </div>
  );
}
