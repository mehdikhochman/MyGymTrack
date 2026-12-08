'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Archive, ArchiveRestore, ArrowLeft, Pencil, Plus, TrendingUp } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Button, Card, PageHeader, Switch } from '@/components/ui';
import { ExerciseFilters, useExerciseSearch } from '@/components/exercises/ExercisePicker';
import { ExerciseForm } from '@/components/exercises/ExerciseForm';
import type { Exercise } from '@/lib/db/types';
import { exerciseName } from '@/lib/data/names';
import { setExerciseArchived } from '@/lib/data/exercises';

export default function ExerciseLibrary() {
  const { t, lang } = useApp();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState('');
  const [equipment, setEquipment] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Exercise | 'new' | null>(null);
  const results = useExerciseSearch(query, muscle, equipment, showArchived).filter((e) => showArchived || !e.archived);

  return (
    <div className="space-y-4">
      <PageHeader title={t('exercises.title')}
        back={<button type="button" onClick={() => router.back()} className="-ml-2 mb-1 inline-flex min-h-11 items-center gap-1 px-2 text-sm text-muted"><ArrowLeft className="size-4" />{t('common.back')}</button>}
        action={<Button variant="primary" onClick={() => setEditing('new')}><Plus className="size-4" />{t('exercises.newExercise')}</Button>} />
      <ExerciseFilters {...{ query, setQuery, muscle, setMuscle, equipment, setEquipment }} />
      <Switch checked={showArchived} onChange={setShowArchived} label={t('exercises.showArchived')} description={t('exercises.archiveHint')} />
      <Card className="divide-y divide-border p-0">
        {results.length === 0 && <p className="p-6 text-center text-sm text-muted">{t('exercises.none')}</p>}
        {results.map((e) => (
          <div key={e.id} className="flex min-h-16 items-center gap-2 px-4 py-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate font-medium">{exerciseName(e, lang)}</span>
                {e.custom && <Badge tone="info">{t('exercises.custom')}</Badge>}
                {e.archived && <Badge>{t('common.archived')}</Badge>}
              </div>
              <div className="truncate text-xs text-muted">{t(`muscles.${e.primaryMuscle}`)} · {t(`equipment.${e.equipment}`)} · {t(`convention.${e.defaultConvention}`)}</div>
            </div>
            <Link href={`/progress/exercise?id=${e.id}`} aria-label={t('exercises.viewProgress')} className="inline-flex size-11 items-center justify-center rounded-xl text-muted hover:bg-surface-2"><TrendingUp className="size-4" /></Link>
            <Button variant="ghost" size="icon" aria-label={t('common.edit')} onClick={() => setEditing(e)}><Pencil className="size-4" /></Button>
            <Button variant="ghost" size="icon" aria-label={e.archived ? t('common.unarchive') : t('common.archive')} onClick={() => setExerciseArchived(e.id, !e.archived)}>
              {e.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
            </Button>
          </div>
        ))}
      </Card>
      {editing && <ExerciseForm open exercise={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
