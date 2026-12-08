'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Dumbbell, Play, Trash2 } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Button, Card, EmptyState, PageHeader, Sheet, Stat } from '@/components/ui';
import type { WorkoutTemplate } from '@/lib/db/types';
import { StartSheet } from '@/components/workout/StartSheet';
import { clearRest } from '@/components/workout/rest';
import { sessionTotals } from '@/lib/domain/calc';
import { deleteSession } from '@/lib/data/workouts';
import { useActiveSession, useTemplates, useTraining } from '@/lib/hooks';

export default function Home() {
  const { t, f } = useApp();
  const router = useRouter();
  const active = useActiveSession();
  const training = useTraining();
  const templates = useTemplates();
  const [choosing, setChoosing] = useState(false);

  const last = useMemo(() => training?.sessions.find((s) => s.status === 'completed'), [training]);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? t('home.greetingMorning') : hour < 18 ? t('home.greetingAfternoon') : t('home.greetingEvening');

  return (
    <div className="space-y-5">
      <PageHeader title={greeting} subtitle={f.dateLong(new Date())} />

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

      {!active && (
        <Button variant="primary" size="lg" className="w-full" onClick={() => setChoosing(true)}><Play className="size-5" />{t('home.startWorkout')}</Button>
      )}

      {training && !last && !active && (
        <EmptyState icon={<Dumbbell className="size-8" />} title={t('home.emptyTitle')} text={t('home.emptyText')}
          action={<Link href="/train" className="font-semibold text-accent-text">{t('nav.train')}</Link>} />
      )}

      {last && (
        <Link href={`/history/session?id=${last.id}`} className="block">
          <Card className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t('home.lastSession')}</p>
            <p className="font-semibold">{last.name} <Badge>{t(`sessionType.${last.type}`)}</Badge> <span className="text-sm font-normal text-muted">· {f.date(last.startedAt)}</span></p>
            {(() => {
              const tot = sessionTotals(last, training!.setsBySession.get(last.id) ?? []);
              return (
                <div className="grid grid-cols-3 gap-3">
                  <Stat label={t('summary.duration')} value={tot.durationSec ? f.duration(tot.durationSec) : '—'} />
                  <Stat label={t('summary.workingSets')} value={tot.workingSets} />
                  <Stat label={t('summary.volume')} value={f.bigWeight(tot.volume)} />
                </div>
              );
            })()}
          </Card>
        </Link>
      )}

      {choosing && (
        <ChooseWorkout templates={(templates ?? []).filter((x) => !x.archived && x.exercises.length)} onClose={() => setChoosing(false)} />
      )}
    </div>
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
