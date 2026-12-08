'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Button, Card, NumberField, PageHeader, Section, Select } from '@/components/ui';
import { MUSCLES, type Muscle } from '@/lib/db/types';
import { DEFAULT_MUSCLE_TARGETS } from '@/lib/db/defaults';

const clamp = (v: string) => Math.min(60, Math.max(0, Math.round(Number(v.replace(/\D/g, '')) || 0)));

export default function Targets() {
  const { t, prefs, setPrefs } = useApp();
  const targets = prefs.muscleTargets;
  const set = (m: Muscle, patch: Partial<{ min: number; max: number }>) => {
    const cur = targets[m] ?? DEFAULT_MUSCLE_TARGETS[m];
    const next = { ...cur, ...patch };
    void setPrefs({ muscleTargets: { ...targets, [m]: next } });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        back={<Link href="/profile" className="mb-1 inline-flex min-h-11 items-center gap-1 text-sm text-muted"><ArrowLeft className="size-4" />{t('common.back')}</Link>}
        title={t('profile.muscleTargets')}
        subtitle={t('profile.muscleTargetsHint')}
      />
      <Section>
        <Card className="divide-y divide-border p-0">
          {MUSCLES.map((m) => {
            const cur = targets[m] ?? DEFAULT_MUSCLE_TARGETS[m];
            return (
              <div key={m} className="flex items-center gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1 font-medium">{t(`muscles.${m}`)}</span>
                <NumberField integer className="w-16" aria-label={`${t(`muscles.${m}`)} min`} value={cur.min} onChange={(e) => set(m, { min: clamp(e.target.value) })} />
                <span className="text-muted">–</span>
                <NumberField integer className="w-16" aria-label={`${t(`muscles.${m}`)} max`} value={cur.max} onChange={(e) => set(m, { max: clamp(e.target.value) })} />
              </div>
            );
          })}
        </Card>
      </Section>
      <Section title={t('profile.secondaryWeight')}>
        <Card>
          <Select aria-label={t('profile.secondaryWeight')} value={prefs.secondaryWeight} onChange={(e) => setPrefs({ secondaryWeight: e.target.value === '0.5' ? 0.5 : 0 })}>
            <option value={0}>{t('profile.secondaryNone')}</option>
            <option value={0.5}>{t('profile.secondaryHalf')}</option>
          </Select>
        </Card>
      </Section>
      <Button className="w-full" onClick={() => setPrefs({ muscleTargets: { ...DEFAULT_MUSCLE_TARGETS } })}>{t('common.reset')}</Button>
    </div>
  );
}
