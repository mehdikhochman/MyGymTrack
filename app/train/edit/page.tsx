'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Button, Card, Field, Input, NumberField, PageHeader, Select, Textarea } from '@/components/ui';
import { ExercisePicker } from '@/components/exercises/ExercisePicker';
import { store } from '@/lib/db';
import { SESSION_TYPES, type SessionType, type WorkoutTemplate } from '@/lib/db/types';
import { emptyTemplate, saveTemplate } from '@/lib/data/templates';
import { exerciseName } from '@/lib/data/names';
import { useExercises } from '@/lib/hooks';
import { REST_OPTIONS } from '@/lib/data/constants';

function TemplateEditor() {
  const { t, lang, prefs, toast, f } = useApp();
  const router = useRouter();
  const id = useSearchParams().get('id');
  const exercises = useExercises();
  const names = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, exerciseName(e, lang)])), [exercises, lang]);
  const [draft, setDraft] = useState<WorkoutTemplate | null>(() => (id ? null : emptyTemplate('', prefs.restDefaultSec)));
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (id) store().templates.get(id).then((tpl) => setDraft(tpl ?? emptyTemplate('', prefs.restDefaultSec)));
  }, [id, prefs.restDefaultSec]);

  if (!draft) return null;
  const items = draft.exercises;
  const setItem = (i: number, patch: Partial<WorkoutTemplate['exercises'][number]>) =>
    setDraft({ ...draft, exercises: items.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const move = (i: number, d: -1 | 1) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setDraft({ ...draft, exercises: next });
  };

  async function save() {
    if (!draft!.name.trim()) return setError(t('template.nameRequired'));
    if (items.some((x) => x.repMin > x.repMax)) return setError(t('template.repRangeInvalid'));
    await saveTemplate({ ...draft!, name: draft!.name.trim() });
    toast(t('common.saved'));
    router.push('/train');
  }

  const int = (v: string, min: number, max: number) => {
    const n = Number(v.replace(/\D/g, ''));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
  };
  const restLabel = (s: number) => (s === 0 ? t('common.none') : s < 60 ? `${s} s` : f.duration(s));

  return (
    <div className="space-y-5 pb-24">
      <PageHeader title={id ? t('template.editTitle') : t('template.newTitle')}
        back={<button type="button" onClick={() => router.back()} className="-ml-2 mb-1 inline-flex min-h-11 items-center gap-1 px-2 text-sm text-muted"><ArrowLeft className="size-4" />{t('common.back')}</button>} />

      <Card className="space-y-4">
        <Field label={t('template.name')} htmlFor="tpl-name" error={error && !draft.name.trim() ? error : null}>
          <Input id="tpl-name" value={draft.name} maxLength={80} placeholder={t('template.namePlaceholder')} onChange={(e) => { setDraft({ ...draft, name: e.target.value }); setError(null); }} />
        </Field>
        <Field label={`${t('template.description')} (${t('common.optional')})`} htmlFor="tpl-desc">
          <Textarea id="tpl-desc" value={draft.description ?? ''} maxLength={500} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
        </Field>
        <Field label={t('template.defaultRest')} htmlFor="tpl-rest">
          <Select id="tpl-rest" value={draft.defaultRestSec} onChange={(e) => setDraft({ ...draft, defaultRestSec: Number(e.target.value) })}>
            {REST_OPTIONS.map((s) => <option key={s} value={s}>{restLabel(s)}</option>)}
          </Select>
        </Field>
        <Field label={t('template.usualType')} hint={t('template.usualTypeHint')} htmlFor="tpl-type">
          <Select id="tpl-type" value={draft.sessionType ?? ''} onChange={(e) => setDraft({ ...draft, sessionType: (e.target.value || undefined) as SessionType | undefined })}>
            <option value="">{t('template.askEachTime')}</option>
            {SESSION_TYPES.map((s) => <option key={s} value={s}>{t(`sessionType.${s}`)}</option>)}
          </Select>
        </Field>
      </Card>

      <div className="space-y-3">
        {items.length === 0 && <p className="px-1 text-sm text-muted">{t('template.noExercises')}</p>}
        {items.map((item, i) => (
          <Card key={`${item.exerciseId}-${i}`} className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="num flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-bold">{i + 1}</span>
              <h3 className="line-clamp-2 min-w-0 flex-1 font-semibold leading-tight">{names.get(item.exerciseId) ?? '?'}</h3>
              <Button variant="ghost" size="icon" aria-label={t('template.moveUp')} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></Button>
              <Button variant="ghost" size="icon" aria-label={t('template.moveDown')} disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></Button>
              <Button variant="ghost" size="icon" aria-label={t('common.remove')} onClick={() => setDraft({ ...draft, exercises: items.filter((_, j) => j !== i) })}><Trash2 className="size-4 text-danger" /></Button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-[5rem_1fr_8rem]">
              <Field label={t('template.sets')} htmlFor={`sets-${i}`}>
                <NumberField integer id={`sets-${i}`} value={item.sets} onChange={(e) => setItem(i, { sets: int(e.target.value, 1, 20) })} />
              </Field>
              <Field label={t('template.repRange')} htmlFor={`rmin-${i}`} error={item.repMin > item.repMax ? t('template.repRangeInvalid') : null}>
                <div className="flex items-center gap-1">
                  <NumberField integer id={`rmin-${i}`} aria-label="min" value={item.repMin} onChange={(e) => setItem(i, { repMin: int(e.target.value, 1, 100) })} />
                  <span className="text-muted">–</span>
                  <NumberField integer aria-label="max" value={item.repMax} onChange={(e) => setItem(i, { repMax: int(e.target.value, 1, 100) })} />
                </div>
              </Field>
              <Field className="col-span-2 sm:col-span-1" label={t('template.rest')} htmlFor={`rest-${i}`}>
                <Select id={`rest-${i}`} value={item.restSec} onChange={(e) => setItem(i, { restSec: Number(e.target.value) })}>
                  {REST_OPTIONS.map((s) => <option key={s} value={s}>{restLabel(s)}</option>)}
                </Select>
              </Field>
            </div>
            <Input aria-label={t('common.notes')} placeholder={`${t('common.notes')} (${t('common.optional')})`} value={item.notes ?? ''} maxLength={300} onChange={(e) => setItem(i, { notes: e.target.value })} />
          </Card>
        ))}
        <Button variant="outline" className="w-full" onClick={() => setPicking(true)}><Plus className="size-4" />{t('template.addExercise')}</Button>
      </div>

      {error && <p className="text-sm font-medium text-danger" role="alert">{error}</p>}
      <div className="pb-safe fixed inset-x-0 bottom-16 z-30 border-t border-border bg-bg/95 p-3 backdrop-blur lg:bottom-0 lg:left-60">
        <div className="mx-auto flex max-w-2xl gap-2">
          <Button className="flex-1" onClick={() => router.back()}>{t('common.cancel')}</Button>
          <Button variant="primary" className="flex-1" onClick={save}>{t('common.save')}</Button>
        </div>
      </div>

      <ExercisePicker open={picking} onClose={() => setPicking(false)}
        onPick={(e) => setDraft((d) => d && ({ ...d, exercises: [...d.exercises, { exerciseId: e.id, sets: 3, repMin: 8, repMax: 12, restSec: d.defaultRestSec }] }))} />
    </div>
  );
}

export default function Page() {
  return <Suspense><TemplateEditor /></Suspense>;
}
