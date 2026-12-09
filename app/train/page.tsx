'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Archive, ArchiveRestore, Bike, CalendarRange, Copy, Dumbbell, Footprints, Library, Pencil, Play, Plus } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Button, Card, EmptyState, PageHeader, Section } from '@/components/ui';
import { StartSheet } from '@/components/workout/StartSheet';
import { ProgramSheet, ProgramStatus } from '@/components/programs/ProgramSheet';
import { activeProgram, PROGRAMS, type Program } from '@/lib/data/programs';
import type { WorkoutTemplate } from '@/lib/db/types';
import { duplicateTemplate, setTemplateArchived } from '@/lib/data/templates';
import { exerciseName } from '@/lib/data/names';
import { useActiveSession, useExercises, useTemplates, useTraining } from '@/lib/hooks';

export default function TrainPage() {
  const { t, tp, f, lang, prefs } = useApp();
  const [viewing, setViewing] = useState<Program | null>(null);
  const following = activeProgram(prefs);
  const router = useRouter();
  const templates = useTemplates();
  const exercises = useExercises();
  const training = useTraining();
  const active = useActiveSession();
  const [starting, setStarting] = useState<WorkoutTemplate | 'empty' | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const names = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, exerciseName(e, lang)])), [exercises, lang]);
  const lastDone = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of training?.sessions ?? []) if (s.status === 'completed' && s.templateId && !m.has(s.templateId)) m.set(s.templateId, s.startedAt);
    return m;
  }, [training]);

  const list = (templates ?? []).filter((x) => x.archived === showArchived).sort((a, b) => (lastDone.get(b.id) ?? '').localeCompare(lastDone.get(a.id) ?? '') || a.name.localeCompare(b.name));
  const archivedCount = (templates ?? []).filter((x) => x.archived).length;

  return (
    <div className="space-y-6">
      <PageHeader title={t('train.title')} action={<Link href="/profile/exercises" className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-muted hover:bg-surface-2"><Library className="size-4" />{t('train.library')}</Link>} />

      {active && (
        <Card className="flex items-center justify-between gap-3 border-accent-text/40 bg-accent-soft">
          <p className="text-sm font-medium text-accent-text">{t('train.activeBanner')}</p>
          <Button variant="primary" onClick={() => router.push('/train/active')}><Play className="size-4" />{t('common.resume')}</Button>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Button variant="primary" size="lg" onClick={() => router.push('/train/edit')}><Plus className="size-5" />{t('train.newWorkout')}</Button>
        <Button variant="outline" size="lg" disabled={!!active} onClick={() => setStarting('empty')}><Dumbbell className="size-5" />{t('train.emptyWorkout')}</Button>
        <Button variant="outline" onClick={() => router.push('/history/cardio?new=1&activity=run')}><Footprints className="size-4" />{t('cardio.run')}</Button>
        <Button variant="outline" onClick={() => router.push('/history/cardio?new=1&activity=ride')}><Bike className="size-4" />{t('cardio.ride')}</Button>
      </div>

      <Section title={t('program.plans')}>
        {following ? <ProgramStatus onOpen={() => setViewing(following.program)} /> : PROGRAMS.map((p) => (
          <Card key={p.id} className="space-y-3">
            <div className="flex items-start gap-3">
              <CalendarRange className="mt-0.5 size-5 shrink-0 text-accent-text" aria-hidden="true" />
              <div className="min-w-0">
                <h3 className="font-semibold">{p.name[lang]}</h3>
                <p className="text-sm text-muted">{p.summary[lang]}</p>
              </div>
            </div>
            <Button variant="outline" className="w-full" onClick={() => setViewing(p)}>{t('program.viewPlan')}</Button>
          </Card>
        ))}
      </Section>

      <Section title={showArchived ? t('train.archivedWorkouts') : t('train.workouts')}
        action={archivedCount > 0 && <Button variant="ghost" size="sm" onClick={() => setShowArchived(!showArchived)}>{showArchived ? t('train.workouts') : `${t('train.archivedWorkouts')} (${archivedCount})`}</Button>}>
        {templates && list.length === 0 && !showArchived && (
          <EmptyState icon={<Dumbbell className="size-8" />} title={t('train.noTemplates')} text={t('train.noTemplatesHint')}
            action={<Button variant="primary" onClick={() => router.push('/train/edit')}>{t('train.newWorkout')}</Button>} />
        )}
        <div className="space-y-3">
          {list.map((tpl) => (
            <Card key={tpl.id} className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-lg font-semibold">{tpl.name} {tpl.demo && <Badge>{t('common.demo')}</Badge>}</h3>
                  <p className="text-sm text-muted">
                    {tp('train.exercises', tpl.exercises.length)} · {lastDone.get(tpl.id) ? t('train.lastDone', { date: f.date(lastDone.get(tpl.id)!) }) : t('train.neverDone')}
                  </p>
                </div>
              </div>
              {tpl.exercises.length > 0 && (
                <p className="line-clamp-2 text-sm text-muted">{tpl.exercises.map((x) => names.get(x.exerciseId) ?? '?').join(' · ')}</p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {!tpl.archived && (
                  <Button variant="primary" className="flex-1" disabled={!!active || tpl.exercises.length === 0} onClick={() => setStarting(tpl)}>
                    <Play className="size-4" />{t('common.start')}
                  </Button>
                )}
                <Button variant="secondary" size="icon" aria-label={t('common.edit')} onClick={() => router.push(`/train/edit?id=${tpl.id}`)}><Pencil className="size-4" /></Button>
                <Button variant="secondary" size="icon" aria-label={t('common.duplicate')} onClick={async () => { await duplicateTemplate(tpl, t('common.copySuffix')); }}><Copy className="size-4" /></Button>
                <Button variant="secondary" size="icon" aria-label={tpl.archived ? t('common.unarchive') : t('common.archive')} onClick={() => setTemplateArchived(tpl.id, !tpl.archived)}>
                  {tpl.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </Section>

      {viewing && <ProgramSheet open program={viewing} onClose={() => setViewing(null)} />}
      {starting && <StartSheet open template={starting === 'empty' ? undefined : starting} onClose={() => setStarting(null)} />}
    </div>
  );
}
