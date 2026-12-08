'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Button, Card, Input, PageHeader, Section, Switch } from '@/components/ui';
import { EQUIPMENT } from '@/lib/db/types';
import { DEFAULT_INCREMENTS } from '@/lib/db/defaults';
import { kgToUnit, parseDecimal, roundTo, unitToKg } from '@/lib/domain/units';
import { exerciseName } from '@/lib/data/names';
import { useExercises } from '@/lib/hooks';
import { NO_SUGGEST } from '@/lib/data/prefs';

export default function Coaching() {
  const { t, prefs, setPrefs, lang } = useApp();
  const exercises = useExercises();
  const off = prefs.dismissed.filter((d) => d.startsWith(NO_SUGGEST)).map((d) => d.slice(NO_SUGGEST.length));

  return (
    <div className="space-y-6">
      <PageHeader
        back={<Link href="/profile" className="mb-1 inline-flex min-h-11 items-center gap-1 text-sm text-muted"><ArrowLeft className="size-4" />{t('common.back')}</Link>}
        title={t('coaching.title')} subtitle={t('coaching.hint')}
      />
      <Card className="space-y-2">
        <Switch checked={prefs.suggestions} onChange={(suggestions) => setPrefs({ suggestions })} label={t('profile.suggestions')} description={t('profile.suggestionsHint')} />
        <Switch checked={prefs.recoveryReminders} onChange={(recoveryReminders) => setPrefs({ recoveryReminders })} label={t('profile.recovery')} description={t('profile.recoveryHint')} />
      </Card>

      <Section title={`${t('profile.increments')} (${prefs.weightUnit})`}>
        <Card className="divide-y divide-border p-0">
          {EQUIPMENT.map((eq) => {
            const kg = prefs.increments[eq] ?? DEFAULT_INCREMENTS[eq];
            return (
              <label key={eq} className="flex min-h-12 items-center gap-3 px-4 py-2">
                <span className="min-w-0 flex-1">{t(`equipment.${eq}`)}</span>
                <Input className="w-20 text-center" inputMode="decimal" aria-label={`${t('profile.increments')} · ${t(`equipment.${eq}`)}`}
                  defaultValue={String(roundTo(kgToUnit(kg, prefs.weightUnit), 2))}
                  onBlur={(e) => {
                    const v = parseDecimal(e.target.value);
                    if (v === null || v < 0 || v > 50) { e.target.value = String(roundTo(kgToUnit(kg, prefs.weightUnit), 2)); return; }
                    void setPrefs({ increments: { ...prefs.increments, [eq]: unitToKg(v, prefs.weightUnit) } });
                  }} />
              </label>
            );
          })}
        </Card>
        <p className="px-1 text-xs text-muted">{t('coaching.incrementsHint')}</p>
      </Section>

      <Section title={t('coaching.disabled')}>
        {off.length === 0 ? <p className="px-1 text-sm text-muted">{t('coaching.none')}</p> : (
          <Card className="divide-y divide-border p-0">
            {off.map((id) => {
              const ex = exercises?.find((e) => e.id === id);
              return (
                <div key={id} className="flex min-h-12 items-center gap-3 px-4 py-2">
                  <span className="min-w-0 flex-1 truncate">{ex ? exerciseName(ex, lang) : id}</span>
                  <Button size="sm" onClick={() => setPrefs({ dismissed: prefs.dismissed.filter((d) => d !== NO_SUGGEST + id) })}>{t('coaching.enable')}</Button>
                </div>
              );
            })}
          </Card>
        )}
      </Section>
    </div>
  );
}
