'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, Trash2 } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Button, Textarea } from '@/components/ui';
import { SessionEditor, SessionMeta } from '@/components/workout/SessionEditor';
import { RestTimer } from '@/components/workout/RestTimer';
import { clearRest } from '@/components/workout/rest';
import { deleteSession, updateSession } from '@/lib/data/workouts';
import { useActiveSession } from '@/lib/hooks';

export default function ActiveWorkout() {
  const { t, f } = useApp();
  const router = useRouter();
  const session = useActiveSession();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (session === null) router.replace('/train');
  }, [session, router]);

  if (!session) return null;

  async function discard() {
    if (!confirm(t('workout.discardConfirm'))) return;
    clearRest();
    await deleteSession(session!.id);
    router.replace('/');
  }

  return (
    <div className="space-y-4 pb-32">
      <header className="sticky top-0 z-30 -mx-4 flex items-center gap-2 border-b border-border bg-bg/95 px-4 py-2 pt-safe backdrop-blur">
        <Link href="/" className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-surface-2" aria-label={t('nav.home')}>
          <ChevronDown className="size-6" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-semibold">{session.name || t('train.emptyWorkout')}</span>
            <Badge>{t(`sessionType.${session.type}`)}</Badge>
          </div>
          <div className="num text-xs text-muted" aria-label={t('workout.elapsed')}>{f.duration((now - Date.parse(session.startedAt)) / 1000)}</div>
        </div>
        <Button variant="primary" onClick={() => router.push(`/train/summary?id=${session.id}`)}>{t('workout.finish')}</Button>
      </header>

      <SessionMeta session={session} />
      <SessionEditor sessionId={session.id} mode="active" />

      <Textarea aria-label={t('workout.notesPlaceholder')} placeholder={t('workout.notesPlaceholder')} defaultValue={session.notes ?? ''} maxLength={2000}
        onBlur={(e) => updateSession(session.id, { notes: e.target.value || undefined })} />
      <p className="text-center text-xs text-muted">{t('workout.allSaved')}</p>
      <Button variant="danger" className="w-full" onClick={discard}><Trash2 className="size-4" />{t('workout.discard')}</Button>

      <RestTimer sessionId={session.id} />
    </div>
  );
}
