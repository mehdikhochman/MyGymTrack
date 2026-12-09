'use client';

import { useState } from 'react';
import { Check, Minus, Plus, Trash2, Trophy } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Button, Input, NumberField, Select, cn } from '@/components/ui';
import type { SessionExercise, SetLog } from '@/lib/db/types';
import { parseDecimal, parseDuration, roundTo, unitToKg } from '@/lib/domain/units';
import type { PRKind } from '@/lib/domain/records';
import { completeSet, removeSet, updateSet } from '@/lib/data/workouts';

const usesWeight = (ex: SessionExercise) => ex.tracking === 'weight_reps' || ex.tracking === 'bodyweight' || ex.tracking === 'assisted';

/** True when a set has what its tracking type needs to be completed. */
export function setIsLoggable(set: SetLog, ex: SessionExercise) {
  if (ex.tracking === 'duration') return (set.durationSec ?? 0) > 0;
  if (!set.reps || set.reps <= 0) return false;
  if (ex.tracking === 'weight_reps') return set.weightKg !== null && set.weightKg >= 0;
  return true;
}

export function SetRow({ set, ex, prev, expanded, onExpand, onCompleted, records, incrementKg }: {
  set: SetLog;
  ex: SessionExercise;
  prev?: SetLog;
  expanded: boolean;
  onExpand: () => void;
  onCompleted: (set: SetLog, completed: boolean) => void;
  records: PRKind[];
  incrementKg: number;
}) {
  const { t, f, prefs, toast } = useApp();
  const unit = prefs.weightUnit;
  const fmtW = (kg: number | null) => (kg === null ? '' : String(f.weightValue(kg)));
  const [w, setW] = useState(() => fmtW(set.weightKg));
  const [r, setR] = useState(() => (set.reps === null ? '' : String(set.reps)));
  const [d, setD] = useState(() => (set.durationSec ? f.duration(set.durationSec) : ''));

  // Keep the text in sync when the value changes elsewhere (stepper, suggestion), without fighting the user's typing:
  // adjust state while rendering when the stored value no longer matches what is typed.
  const [seen, setSeen] = useState({ weightKg: set.weightKg, reps: set.reps, unit });
  if (seen.weightKg !== set.weightKg || seen.reps !== set.reps || seen.unit !== unit) {
    setSeen({ weightKg: set.weightKg, reps: set.reps, unit });
    const typed = parseDecimal(w);
    const typedKg = typed === null ? null : unitToKg(typed, unit);
    if (seen.unit !== unit || (typedKg === null) !== (set.weightKg === null) || (typedKg !== null && set.weightKg !== null && Math.abs(typedKg - set.weightKg) > 0.004)) setW(fmtW(set.weightKg));
    if ((parseDecimal(r) ?? null) !== set.reps) setR(set.reps === null ? '' : String(set.reps));
  }

  const incDisplay = unit === 'kg' ? incrementKg : Math.max(2.5, roundTo(incrementKg / 0.45359237 / 2.5, 0) * 2.5);
  const stepWeight = (dir: 1 | -1) => {
    const cur = parseDecimal(w) ?? 0;
    const next = Math.max(0, roundTo(cur + dir * incDisplay, 2));
    setW(String(next));
    void updateSet(set.id, { weightKg: unitToKg(next, unit) });
  };
  const stepReps = (dir: 1 | -1) => {
    const next = Math.max(0, (set.reps ?? 0) + dir);
    setR(String(next));
    void updateSet(set.id, { reps: next });
  };

  function toggle() {
    if (!set.completed && !setIsLoggable(set, ex)) {
      toast(ex.tracking === 'duration' ? t('workout.duration') : t('common.invalidNumber'));
      return;
    }
    onCompleted(set, !set.completed);
  }

  const warm = set.kind === 'warmup';
  const drop = !warm && !!set.drop;
  const prevLabel = !prev ? '—' : ex.tracking === 'duration' ? f.duration(prev.durationSec ?? 0)
    : ex.tracking === 'reps_only' ? `${prev.reps ?? '—'}`
    : `${prev.weightKg !== null ? f.weightValue(prev.weightKg) : 0}×${prev.reps ?? '—'}`;

  return (
    <div className={cn('rounded-xl', set.completed && 'bg-accent-soft', expanded && !set.completed && 'bg-surface-2')}>
      <div className="grid grid-cols-[2rem_3.6rem_1fr_1fr_2.75rem] items-center gap-1.5 px-1 py-1.5">
        <button type="button" onClick={onExpand} aria-expanded={expanded} aria-label={`${t('workout.set')} ${set.setNumber}${drop ? ` (${t('setKind.drop')})` : warm ? ` (${t('setKind.warmup')})` : ''}`}
          className={cn('num flex size-8 items-center justify-center rounded-lg text-sm font-bold', warm ? 'bg-warn-soft text-warn' : drop ? 'bg-info-soft text-info' : 'text-muted')}>
          {warm ? t('setKind.warmupShort') : drop ? t('setKind.dropShort') : set.setNumber}
        </button>
        <button type="button" onClick={onExpand} className="num truncate text-left text-xs text-muted" aria-label={`${t('workout.previous')}: ${prevLabel}`}>{prevLabel}</button>
        {ex.tracking === 'duration' ? (
          <Input aria-label={t('workout.duration')} inputMode="numeric" placeholder="0:30" value={d} className="col-span-2 num text-center"
            onChange={(e) => setD(e.target.value)}
            onBlur={() => { const sec = d.includes(':') ? parseDuration(d) : parseDuration(`0:${d}`); void updateSet(set.id, { durationSec: sec }); if (sec !== null) setD(f.duration(sec)); }} />
        ) : (
          <>
            {usesWeight(ex) ? (
              <NumberField aria-label={`${t('workout.weight')} (${unit})`} placeholder={ex.tracking === 'bodyweight' ? '+0' : unit} value={w} disabled={set.completed}
                className="min-h-10 px-1 font-semibold"
                onChange={(e) => { setW(e.target.value); const v = parseDecimal(e.target.value); void updateSet(set.id, { weightKg: v === null ? null : unitToKg(Math.max(0, v), unit) }); }} />
            ) : <span className="text-center text-xs text-faint">—</span>}
            <NumberField integer aria-label={t('workout.reps')} placeholder={ex.repMin === ex.repMax ? `${ex.repMin}` : `${ex.repMin}-${ex.repMax}`} value={r} disabled={set.completed}
              className="min-h-10 px-1 font-semibold placeholder:text-[13px] placeholder:font-normal"
              onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 3); setR(v); void updateSet(set.id, { reps: v === '' ? null : Number(v) }); }} />
          </>
        )}
        <button type="button" onClick={toggle} aria-pressed={set.completed} aria-label={set.completed ? t('workout.undoSet') : t('workout.completeSet')}
          className={cn('flex size-11 items-center justify-center rounded-xl transition active:scale-90', set.completed ? 'bg-accent text-accent-ink' : 'bg-surface-2 text-faint ring-1 ring-border')}>
          <Check className="size-5" strokeWidth={3} />
        </button>
      </div>
      {records.length > 0 && (
        <div className="flex flex-wrap gap-1 px-11 pb-1.5">
          {records.map((k) => (
            <span key={k} className="animate-pop inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-accent-ink">
              <Trophy className="size-3" aria-hidden="true" />{t(k === 'weight' ? 'workout.prWeight' : k === 'reps' ? 'workout.prReps' : k === 'e1rm' ? 'workout.prE1rm' : k === 'duration' ? 'workout.prDuration' : 'workout.prVolume')}
            </span>
          ))}
        </div>
      )}
      {expanded && (
        <div className="space-y-2 border-t border-border px-2 py-2">
          {!set.completed && ex.tracking !== 'duration' && (
            <div className="grid grid-cols-2 gap-2">
              {usesWeight(ex) ? (
                <div className="flex items-center justify-between rounded-xl bg-surface p-1">
                  <Button size="icon" variant="ghost" aria-label={`${t('workout.dec')} ${t('workout.weight')}`} onClick={() => stepWeight(-1)}><Minus className="size-4" /></Button>
                  <span className="text-xs text-muted">{incDisplay} {unit}</span>
                  <Button size="icon" variant="ghost" aria-label={`${t('workout.inc')} ${t('workout.weight')}`} onClick={() => stepWeight(1)}><Plus className="size-4" /></Button>
                </div>
              ) : <div />}
              <div className="flex items-center justify-between rounded-xl bg-surface p-1">
                <Button size="icon" variant="ghost" aria-label={`${t('workout.dec')} ${t('workout.reps')}`} onClick={() => stepReps(-1)}><Minus className="size-4" /></Button>
                <span className="text-xs text-muted">1 {t('units.reps')}</span>
                <Button size="icon" variant="ghost" aria-label={`${t('workout.inc')} ${t('workout.reps')}`} onClick={() => stepReps(1)}><Plus className="size-4" /></Button>
              </div>
            </div>
          )}
          <div className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
            <Select aria-label={t('workout.rirHint')} value={set.rir ?? ''} onChange={(e) => updateSet(set.id, { rir: e.target.value === '' ? null : Number(e.target.value) })} className="min-h-10 text-sm">
              <option value="">{t('workout.rir')} —</option>
              {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{t('workout.rir')} {n}</option>)}
            </Select>
            {drop ? (
              <Button size="sm" variant="secondary" className="min-h-10" aria-pressed
                onClick={() => updateSet(set.id, { drop: undefined })}>{t('setKind.drop')}</Button>
            ) : (
              <Button size="sm" variant={warm ? 'secondary' : 'outline'} className="min-h-10" aria-pressed={warm}
                onClick={() => updateSet(set.id, { kind: warm ? 'working' : 'warmup' })}>{warm ? t('setKind.warmup') : t('setKind.working')}</Button>
            )}
            <Button size="icon" variant="ghost" aria-label={t('workout.removeSet')} onClick={() => removeSet(set.id)}><Trash2 className="size-4 text-danger" /></Button>
          </div>
          <Input aria-label={t('workout.setNotes')} placeholder={t('workout.setNotes')} defaultValue={set.notes ?? ''} maxLength={300}
            onBlur={(e) => { if ((e.target.value || undefined) !== set.notes) void updateSet(set.id, { notes: e.target.value || undefined }); }} className="min-h-10 text-sm" />
        </div>
      )}
    </div>
  );
}

export { completeSet };
