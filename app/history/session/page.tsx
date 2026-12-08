'use client';

import { Suspense, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Copy, Trash2 } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Button, Card, Field, Input, NumberField, PageHeader, Stat, Textarea } from '@/components/ui';
import { SessionEditor, SessionMeta } from '@/components/workout/SessionEditor';
import { sessionTotals } from '@/lib/domain/calc';
import { fromLocalInput, toLocalInput } from '@/lib/domain/dates';
import { templateFromSession } from '@/lib/data/templates';
import { deleteSession, updateSession } from '@/lib/data/workouts';
import { useSession } from '@/lib/hooks';

function SessionDetail() {
  const { t, f, prefs, toast } = useApp();
  const router = useRouter();
  const id = useSearchParams().get('id');
  const data = useSession(id);
  const totals = useMemo(() => (data ? sessionTotals(data.session, data.sets) : null), [data]);

  if (data === null) return <p className="py-10 text-center text-muted">{t('history.notFound')}</p>;
  if (!data || !totals) return null;
  const { session, sets } = data;

  async function remove() {
    if (!confirm(t('history.deleteConfirm'))) return;
    await deleteSession(session.id);
    router.replace('/history');
  }
  async function duplicate() {
    const tplId = await templateFromSession(session, sets, session.name || t('train.emptyWorkout'), prefs.restDefaultSec);
    toast(t('history.duplicated'));
    router.push(`/train/edit?id=${tplId}`);
  }

  return (
    <div className="space-y-4 pb-10">
      <PageHeader title={session.name || t('train.emptyWorkout')} subtitle={f.dateLong(session.startedAt)}
        back={<button type="button" onClick={() => router.back()} className="-ml-2 mb-1 inline-flex min-h-11 items-center gap-1 px-2 text-sm text-muted"><ArrowLeft className="size-4" />{t('common.back')}</button>} />

      <Card className="grid grid-cols-3 gap-3">
        <Stat label={t('summary.duration')} value={totals.durationSec ? f.duration(totals.durationSec) : '—'} />
        <Stat label={t('summary.workingSets')} value={totals.workingSets} />
        <Stat label={t('summary.volume')} value={f.bigWeight(totals.volume)} />
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">{t('workout.editTitle')}</h2>
        <SessionMeta session={session} />
        <div className="grid grid-cols-2 gap-2">
          <Field label={t('history.startedAt')} htmlFor="started">
            <Input id="started" type="datetime-local" defaultValue={toLocalInput(session.startedAt)}
              onBlur={(e) => { if (e.target.value) void updateSession(session.id, { startedAt: fromLocalInput(e.target.value) }); }} />
          </Field>
          <Field label={t('history.durationMin')} htmlFor="dur">
            <NumberField integer id="dur" defaultValue={session.durationSec ? Math.round(session.durationSec / 60) : ''}
              onBlur={(e) => {
                const min = Number(e.target.value);
                if (Number.isFinite(min) && min >= 0) void updateSession(session.id, { durationSec: min * 60, endedAt: new Date(Date.parse(session.startedAt) + min * 60_000).toISOString() });
              }} />
          </Field>
        </div>
        <Textarea aria-label={t('common.notes')} placeholder={t('workout.notesPlaceholder')} defaultValue={session.notes ?? ''} maxLength={2000}
          onBlur={(e) => updateSession(session.id, { notes: e.target.value || undefined })} />
      </Card>

      <SessionEditor sessionId={session.id} mode="edit" />

      <div className="grid gap-2 sm:grid-cols-2">
        <Button onClick={duplicate}><Copy className="size-4" />{t('history.duplicateAsWorkout')}</Button>
        <Button variant="danger" onClick={remove}><Trash2 className="size-4" />{t('history.deleteSession')}</Button>
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense><SessionDetail /></Suspense>;
}
