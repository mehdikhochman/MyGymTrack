'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Minus, Plus } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { LogoMark } from '@/components/shell/Logo';
import { Button, Card, Segmented } from '@/components/ui';
import { addSampleData } from '@/lib/data/sample';

// Short, optional onboarding: language, unit, weekly frequency, then an empty app or demo data.
export default function Onboarding() {
  const { prefs, t, setPrefs } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function finish(demo: boolean) {
    setBusy(true);
    try {
      if (demo) await addSampleData(prefs.language);
      await setPrefs({ onboarded: true });
      // Ask the browser to keep this site's storage (reduces the risk of eviction).
      navigator.storage?.persist?.().catch(() => undefined);
      router.replace('/');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 py-10">
      <div className="space-y-3">
        <LogoMark size={56} />
        <h1 className="text-3xl font-bold tracking-tight">{t('onboarding.welcome')}</h1>
        <p className="text-[15px] text-muted">{t('onboarding.intro')}</p>
      </div>

      <Card className="space-y-5">
        <div className="space-y-2">
          <p className="text-sm font-medium">{t('onboarding.language')}</p>
          <Segmented label={t('onboarding.language')} value={prefs.language} onChange={(language) => setPrefs({ language })}
            options={[{ value: 'en', label: 'English' }, { value: 'fr', label: 'Français' }]} />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">{t('onboarding.units')}</p>
          <Segmented label={t('onboarding.units')} value={prefs.weightUnit} onChange={(weightUnit) => setPrefs({ weightUnit })}
            options={[{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }]} />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">{t('onboarding.frequency')}</p>
          <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 p-1">
            <Button variant="ghost" size="icon" aria-label={t('workout.dec')} disabled={prefs.weeklyTarget <= 1} onClick={() => setPrefs({ weeklyTarget: prefs.weeklyTarget - 1 })}><Minus className="size-5" /></Button>
            <p className="num text-lg font-bold">{prefs.weeklyTarget} <span className="text-sm font-medium text-muted">{t('onboarding.perWeek')}</span></p>
            <Button variant="ghost" size="icon" aria-label={t('workout.inc')} disabled={prefs.weeklyTarget >= 14} onClick={() => setPrefs({ weeklyTarget: prefs.weeklyTarget + 1 })}><Plus className="size-5" /></Button>
          </div>
        </div>
      </Card>

      <div className="space-y-3">
        <button type="button" disabled={busy} onClick={() => finish(false)} className="w-full rounded-[var(--radius-card)] bg-accent p-4 text-left text-accent-ink shadow-card transition active:scale-[0.99] disabled:opacity-50">
          <span className="block text-base font-bold">{t('onboarding.startEmpty')}</span>
          <span className="block text-sm opacity-80">{t('onboarding.startEmptyHint')}</span>
        </button>
        <button type="button" disabled={busy} onClick={() => finish(true)} className="w-full rounded-[var(--radius-card)] border border-border bg-surface p-4 text-left shadow-card transition active:scale-[0.99] disabled:opacity-50">
          <span className="block text-base font-bold">{t('onboarding.startDemo')}</span>
          <span className="block text-sm text-muted">{t('onboarding.startDemoHint')}</span>
        </button>
      </div>
      <p className="text-center text-xs text-muted">{t('onboarding.privacy')}</p>
    </div>
  );
}
