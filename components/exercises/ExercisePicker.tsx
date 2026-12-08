'use client';

import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Button, Input, Select, Sheet } from '@/components/ui';
import { EQUIPMENT, MUSCLES, type Exercise } from '@/lib/db/types';
import { exerciseName } from '@/lib/data/names';
import { useExercises } from '@/lib/hooks';
import { ExerciseForm } from './ExerciseForm';

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Search and filter the library; matches both languages' names for built-ins. */
export function useExerciseSearch(query: string, muscle: string, equipment: string, showArchived = false) {
  const exercises = useExercises();
  const { lang } = useApp();
  return useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    return (exercises ?? [])
      .filter((e) => (showArchived || !e.archived) && (!muscle || e.primaryMuscle === muscle) && (!equipment || e.equipment === equipment))
      .filter((e) => {
        const hay = fold(`${e.name} ${e.names?.en ?? ''} ${e.names?.fr ?? ''}`);
        return words.every((w) => hay.includes(w));
      })
      .sort((a, b) => exerciseName(a, lang).localeCompare(exerciseName(b, lang), lang));
  }, [exercises, query, muscle, equipment, showArchived, lang]);
}

export function ExerciseFilters({ query, setQuery, muscle, setMuscle, equipment, setEquipment }: {
  query: string; setQuery: (v: string) => void; muscle: string; setMuscle: (v: string) => void; equipment: string; setEquipment: (v: string) => void;
}) {
  const { t } = useApp();
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden="true" />
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('exercises.search')} aria-label={t('exercises.search')} className="pl-9" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Select value={muscle} onChange={(e) => setMuscle(e.target.value)} aria-label={t('exercises.primary')}>
          <option value="">{t('exercises.allMuscles')}</option>
          {MUSCLES.map((m) => <option key={m} value={m}>{t(`muscles.${m}`)}</option>)}
        </Select>
        <Select value={equipment} onChange={(e) => setEquipment(e.target.value)} aria-label={t('exercises.equipment')}>
          <option value="">{t('exercises.allEquipment')}</option>
          {EQUIPMENT.map((m) => <option key={m} value={m}>{t(`equipment.${m}`)}</option>)}
        </Select>
      </div>
    </div>
  );
}

export function ExercisePicker({ open, onClose, onPick, title }: { open: boolean; onClose: () => void; onPick: (e: Exercise) => void; title?: string }) {
  const { t, lang } = useApp();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState('');
  const [equipment, setEquipment] = useState('');
  const [creating, setCreating] = useState(false);
  const results = useExerciseSearch(query, muscle, equipment);

  const pick = (e: Exercise) => { onPick(e); onClose(); setQuery(''); };

  return (
    <>
      <Sheet open={open && !creating} onClose={onClose} title={title ?? t('workout.addExercise')}>
        <div className="space-y-3">
          <ExerciseFilters {...{ query, setQuery, muscle, setMuscle, equipment, setEquipment }} />
          <Button variant="outline" className="w-full" onClick={() => setCreating(true)}><Plus className="size-4" />{t('exercises.newExercise')}</Button>
          <ul className="divide-y divide-border">
            {results.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => pick(e)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{exerciseName(e, lang)}</span>
                    <span className="block truncate text-xs text-muted">{t(`muscles.${e.primaryMuscle}`)} · {t(`equipment.${e.equipment}`)}</span>
                  </span>
                  <Plus className="size-5 text-accent-text" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          {results.length === 0 && <p className="py-6 text-center text-sm text-muted">{t('exercises.none')}</p>}
        </div>
      </Sheet>
      {creating && (
        <ExerciseForm open initialName={query} onClose={() => setCreating(false)} onSaved={(e) => { setCreating(false); pick(e); }} />
      )}
    </>
  );
}
