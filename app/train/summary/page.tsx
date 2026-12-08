'use client';

import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Trophy } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Button, Card, Stat, Textarea } from '@/components/ui';
import { clearRest } from '@/components/workout/rest';
import { exerciseKey, performanceOf, sessionTotals } from '@/lib/domain/calc';
import { detectRecords, type PR } from '@/lib/domain/records';
import { byComparable } from '@/lib/data/training';
import { sessionExerciseName } from '@/lib/data/names';
import { finishWorkout } from '@/lib/data/workouts';
import { useExercises, useSession, useTraining } from '@/lib/hooks';
import { prLabelKey } from '@/components/workout/labels';

function Summary() {
  const { t, f, lang } = useApp();
  const router = useRouter();
  const id = useSearchParams().get('id');
  const data = useSession(id);
  const training = useTraining();
  const exercises = useExercises();
  const [notes, setNotes] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [openedAt] = useState(() => Date.now());

  const results = useMemo(() => {
    if (!data || !training) return null;
    const { session, sets } = data;
    const history = byComparable(training, { excludeSessionId: session.id });
    const records: { name: string; pr: PR }[] = [];
    let baselines = 0;
    session.exercises.forEach((ex, order) => {
      const current = performanceOf(session, ex, sets.filter((s) => s.exerciseOrder === order));
      if (!current.sets.length) return;
      const prior = (history.get(exerciseKey(ex))?.perfs ?? []).filter((p) => p.date < session.startedAt);
      if (!prior.length) { baselines++; return; }
      const live = exercises?.find((e) => e.id === ex.exerciseId);
      for (const pr of detectRecords([...prior, current], ex.tracking).prs) {
        if (pr.sessionId === session.id && pr.scope === 'overall') records.push({ name: sessionExerciseName(ex, live, lang), pr });
      }
    });
    return { totals: sessionTotals(session, sets), records, baselines };
  }, [data, training, exercises, lang]);

  if (!data || !results) return null;
  const { session } = data;
  const finished = session.status === 'completed';
  const duration = results.totals.durationSec ?? (openedAt - Date.parse(session.startedAt)) / 1000;
  const prValue = (pr: PR) => (pr.kind === 'reps' ? `${pr.value} × ${f.weight(pr.weightKg ?? 0)}` : pr.kind === 'volume' ? f.bigWeight(pr.value) : pr.kind === 'duration' ? f.duration(pr.value) : f.weight(pr.value));

  async function save() {
    setSaving(true);
    clearRest();
    await finishWorkout(session.id, notes ?? session.notes);
    setSaving(false);
  }

  return (
    <div className="space-y-5 py-6 pb-28">
      <div className="space-y-1 text-center">
        {finished && <CheckCircle2 className="animate-pop mx-auto size-12 text-accent-text" aria-hidden="true" />}
        <h1 className="text-2xl font-bold">{finished ? t('summary.title') : session.name || t('train.emptyWorkout')}</h1>
        <p className="text-sm text-muted">{session.name} · <Badge>{t(`sessionType.${session.type}`)}</Badge></p>
      </div>

      <Card className="grid grid-cols-2 gap-4">
        <Stat label={t('summary.duration')} value={f.duration(duration)} />
        <Stat label={t('summary.exercises')} value={results.totals.exercisesDone} />
        <Stat label={t('summary.workingSets')} value={results.totals.workingSets} />
        <Stat label={t('summary.totalReps')} value={f.int(results.totals.totalReps)} />
        <div className="col-span-2">
          <Stat label={t('summary.volume')} value={f.bigWeight(results.totals.volume)} />
          <p className="mt-1 text-xs text-muted">{t('summary.volumeHint')}</p>
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="flex items-center gap-2 font-semibold"><Trophy className="size-4 text-accent-text" />{t('summary.records')}</h2>
        {results.records.length === 0 && <p className="text-sm text-muted">{t('summary.noRecords')}</p>}
        <ul className="space-y-2">
          {results.records.map(({ name, pr }, i) => (
            <li key={i} className="animate-rise flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 truncate"><span className="font-medium">{name}</span> · {t(prLabelKey(pr.kind))}</span>
              <span className="num shrink-0 font-semibold">{prValue(pr)}</span>
            </li>
          ))}
        </ul>
        {results.baselines > 0 && <p className="text-xs text-muted">{t('summary.baseline', { count: results.baselines })}</p>}
      </Card>

      {!finished ? (
        <>
          <Textarea aria-label={t('summary.notes')} placeholder={t('summary.notes')} value={notes ?? session.notes ?? ''} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <Button size="lg" onClick={() => router.push('/train/active')}>{t('summary.resume')}</Button>
            <Button variant="primary" size="lg" disabled={saving} onClick={save}>{t('summary.finish')}</Button>
          </div>
        </>
      ) : (
        <Button variant="primary" size="lg" className="w-full" onClick={() => router.replace('/')}>{t('common.done')}</Button>
      )}
    </div>
  );
}

export default function Page() {
  return <Suspense><Summary /></Suspense>;
}
