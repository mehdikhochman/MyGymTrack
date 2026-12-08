'use client';

import { useState } from 'react';
import { useApp } from '@/components/app/AppProvider';
import { Button, Field, Input, Select, Sheet, Textarea, cn } from '@/components/ui';
import { CATEGORIES, CONVENTIONS, EQUIPMENT, MUSCLES, TRACKING, type Exercise, type Muscle } from '@/lib/db/types';
import { exerciseName } from '@/lib/data/names';
import { newExercise, saveExercise } from '@/lib/data/exercises';

/** Create or edit an exercise. Calls onSaved with the saved exercise. */
export function ExerciseForm({ open, exercise, initialName = '', onClose, onSaved }: {
  open: boolean; exercise?: Exercise; initialName?: string; onClose: () => void; onSaved?: (e: Exercise) => void;
}) {
  const { t, lang } = useApp();
  const [draft, setDraft] = useState<Exercise>(() => {
    if (!exercise) return newExercise(initialName);
    return { ...exercise, name: exerciseName(exercise, lang) };
  });
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Exercise>(k: K, v: Exercise[K]) => setDraft((d) => ({ ...d, [k]: v }));

  async function submit() {
    const name = draft.name.trim();
    if (!name) return setError(t('exercises.nameRequired'));
    const toSave = { ...draft, name, secondaryMuscles: draft.secondaryMuscles.filter((m) => m !== draft.primaryMuscle) };
    // A built-in keeps its localized names unless the user typed a different name (then that name is used everywhere).
    const builtInUnchanged = exercise && !exercise.custom && name === exerciseName(exercise, lang);
    const final: Exercise = builtInUnchanged
      ? { ...toSave, name: exercise.name, renamed: exercise.renamed }
      : { ...toSave, renamed: exercise && !exercise.custom ? true : undefined };
    await saveExercise(final);
    onSaved?.(final);
    onClose();
  }

  const toggleSecondary = (m: Muscle) =>
    set('secondaryMuscles', draft.secondaryMuscles.includes(m) ? draft.secondaryMuscles.filter((x) => x !== m) : [...draft.secondaryMuscles, m]);

  return (
    <Sheet open={open} onClose={onClose} title={exercise ? t('common.edit') : t('exercises.newExercise')}
      footer={<div className="flex gap-2"><Button className="flex-1" onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" className="flex-1" onClick={submit}>{t('common.save')}</Button></div>}>
      <div className="space-y-4">
        <Field label={t('common.name')} htmlFor="ex-name" error={error}>
          <Input id="ex-name" value={draft.name} maxLength={80} onChange={(e) => { set('name', e.target.value); setError(null); }} autoFocus={!exercise} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('exercises.primary')} htmlFor="ex-primary">
            <Select id="ex-primary" value={draft.primaryMuscle} onChange={(e) => set('primaryMuscle', e.target.value as Muscle)}>
              {MUSCLES.map((m) => <option key={m} value={m}>{t(`muscles.${m}`)}</option>)}
            </Select>
          </Field>
          <Field label={t('exercises.equipment')} htmlFor="ex-equipment">
            <Select id="ex-equipment" value={draft.equipment} onChange={(e) => set('equipment', e.target.value as Exercise['equipment'])}>
              {EQUIPMENT.map((m) => <option key={m} value={m}>{t(`equipment.${m}`)}</option>)}
            </Select>
          </Field>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium">{t('exercises.secondary')}</p>
          <div className="flex flex-wrap gap-2">
            {MUSCLES.filter((m) => m !== draft.primaryMuscle).map((m) => (
              <button key={m} type="button" aria-pressed={draft.secondaryMuscles.includes(m)} onClick={() => toggleSecondary(m)}
                className={cn('min-h-9 rounded-full border px-3 text-sm font-medium', draft.secondaryMuscles.includes(m) ? 'border-accent-text bg-accent-soft text-accent-text' : 'border-border text-muted')}>
                {t(`muscles.${m}`)}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('exercises.category')} htmlFor="ex-cat">
            <Select id="ex-cat" value={draft.category} onChange={(e) => set('category', e.target.value as Exercise['category'])}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{t(`category.${c}`)}</option>)}
            </Select>
          </Field>
          <Field label={t('exercises.tracking')} htmlFor="ex-tracking">
            <Select id="ex-tracking" value={draft.tracking} onChange={(e) => {
              const tracking = e.target.value as Exercise['tracking'];
              setDraft((d) => ({ ...d, tracking, defaultConvention: tracking === 'bodyweight' ? 'bodyweight' : tracking === 'assisted' ? 'assisted' : d.defaultConvention }));
            }}>
              {TRACKING.map((c) => <option key={c} value={c}>{t(`tracking.${c}`)}</option>)}
            </Select>
          </Field>
        </div>
        <Field label={t('exercises.convention')} htmlFor="ex-conv">
          <Select id="ex-conv" value={draft.defaultConvention} onChange={(e) => set('defaultConvention', e.target.value as Exercise['defaultConvention'])}>
            {CONVENTIONS.map((c) => <option key={c} value={c}>{t(`convention.${c}`)}</option>)}
          </Select>
        </Field>
        <Field label={`${t('common.description')} (${t('common.optional')})`} htmlFor="ex-desc">
          <Textarea id="ex-desc" value={draft.description ?? ''} maxLength={1000} onChange={(e) => set('description', e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}
