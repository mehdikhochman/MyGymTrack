'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/components/app/AppProvider';
import { Button, Sheet, Switch, cn } from '@/components/ui';
import { SESSION_TYPES, type SessionType, type WorkoutTemplate } from '@/lib/db/types';
import { startWorkout } from '@/lib/data/workouts';
import { activeProgram } from '@/lib/data/programs';

/** Pick Heavy / Medium / Light, then start (prefilled from the last session of that type). */
export function StartSheet({ template, open, onClose, defaultType }: { template?: WorkoutTemplate; open: boolean; onClose: () => void; defaultType?: SessionType }) {
  const { t, prefs, lang } = useApp();
  const router = useRouter();
  const [type, setType] = useState<SessionType>(defaultType ?? template?.sessionType ?? prefs.defaultSessionType);
  const [busy, setBusy] = useState(false);
  // Plan workouts in the easy week start with half the sets (can be switched off).
  const plan = activeProgram(prefs);
  const inDeload = !!template?.programId && plan?.program.id === template.programId && plan.phase === 'deload';
  const [deload, setDeload] = useState(inDeload);

  async function start() {
    setBusy(true);
    try {
      await startWorkout({ template, type, lang, restDefaultSec: prefs.restDefaultSec, name: template ? undefined : t('train.emptyWorkout'), deload: inDeload && deload });
      router.push('/train/active');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={template ? template.name : t('train.emptyWorkout')}
      footer={<Button variant="primary" size="lg" className="w-full" disabled={busy} onClick={start}>{t('common.start')}</Button>}>
      <p className="mb-3 text-sm font-medium">{t('train.chooseType')}</p>
      <div role="radiogroup" aria-label={t('train.chooseType')} className="space-y-2">
        {SESSION_TYPES.map((s) => (
          <button key={s} type="button" role="radio" aria-checked={type === s} onClick={() => setType(s)}
            className={cn('flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 px-4 text-left transition', type === s ? 'border-accent-text bg-accent-soft' : 'border-border')}>
            <span className={cn('size-3 shrink-0 rounded-full', s === 'heavy' ? 'bg-ink' : s === 'medium' ? 'bg-muted' : 'bg-faint')} aria-hidden="true" />
            <span>
              <span className="block font-semibold">{t(`sessionType.${s}`)}</span>
              <span className="block text-xs text-muted">{t(`sessionTypeHint.${s}`)}</span>
            </span>
          </button>
        ))}
      </div>
      {inDeload && <div className="mt-4"><Switch checked={deload} onChange={setDeload} label={t('program.deloadStart')} description={t('program.deloadStartHint')} /></div>}
    </Sheet>
  );
}
