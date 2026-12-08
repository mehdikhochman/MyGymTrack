'use client';

import { CalendarDays, Database, Dumbbell, Lightbulb, Library, Smartphone, Target } from 'lucide-react';
import { LinkRow } from '@/components/ui/LinkRow';
import { useApp } from '@/components/app/AppProvider';
import { Card, PageHeader, Section, Segmented, Select, Switch } from '@/components/ui';
import { SESSION_TYPES } from '@/lib/db/types';
import { REST_OPTIONS } from '@/lib/data/constants';

export default function Profile() {
  const { t, prefs, setPrefs, f } = useApp();
  const restLabel = (s: number) => (s === 0 ? t('common.off') : s < 60 ? `${s} s` : f.duration(s));

  return (
    <div className="space-y-6">
      <PageHeader title={t('profile.title')} />

      <Section title={t('profile.training')}>
        <Card className="divide-y divide-border p-0">
          <LinkRow href="/profile/exercises" icon={<Library className="size-5" />} label={t('profile.exerciseLibrary')} />
          <LinkRow href="/profile/schedule" icon={<CalendarDays className="size-5" />} label={t('profile.schedule')} />
          <LinkRow href="/profile/goals" icon={<Target className="size-5" />} label={t('profile.goals')} />
          <LinkRow href="/profile/targets" icon={<Dumbbell className="size-5" />} label={t('profile.muscleTargets')} hint={t('profile.secondaryWeight')} />
          <LinkRow href="/profile/coaching" icon={<Lightbulb className="size-5" />} label={t('coaching.title')} hint={`${t('profile.suggestions')} · ${t('profile.increments')} · ${t('profile.recovery')}`} />
        </Card>
      </Section>

      <Section title={t('profile.settings')}>
        <Card className="space-y-4">
          <div className="space-y-1.5">
            <p className="text-sm font-medium">{t('profile.language')}</p>
            <Segmented label={t('profile.language')} value={prefs.language} onChange={(language) => setPrefs({ language })} options={[{ value: 'en', label: 'English' }, { value: 'fr', label: 'Français' }]} />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">{t('profile.theme')}</p>
            <Segmented label={t('profile.theme')} value={prefs.theme} onChange={(theme) => setPrefs({ theme })}
              options={[{ value: 'system', label: t('profile.themeSystem') }, { value: 'light', label: t('profile.themeLight') }, { value: 'dark', label: t('profile.themeDark') }]} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <p className="text-sm font-medium">{t('profile.weightUnit')}</p>
              <Segmented size="sm" label={t('profile.weightUnit')} value={prefs.weightUnit} onChange={(weightUnit) => setPrefs({ weightUnit })} options={[{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }]} />
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-medium">{t('profile.distanceUnit')}</p>
              <Segmented size="sm" label={t('profile.distanceUnit')} value={prefs.distanceUnit} onChange={(distanceUnit) => setPrefs({ distanceUnit })} options={[{ value: 'km', label: 'km' }, { value: 'mi', label: 'mi' }]} />
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-medium">{t('profile.lengthUnit')}</p>
              <Segmented size="sm" label={t('profile.lengthUnit')} value={prefs.lengthUnit} onChange={(lengthUnit) => setPrefs({ lengthUnit })} options={[{ value: 'cm', label: 'cm' }, { value: 'in', label: 'in' }]} />
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">{t('profile.weeklyTarget')}</p>
            <Select aria-label={t('profile.weeklyTarget')} value={prefs.weeklyTarget} onChange={(e) => setPrefs({ weeklyTarget: Number(e.target.value) })}>
              {Array.from({ length: 14 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} {t('profile.sessionsPerWeek')}</option>)}
            </Select>
            <p className="text-xs text-muted">{t('profile.weeklyTargetHint')}</p>
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">{t('profile.defaultType')}</p>
            <Segmented label={t('profile.defaultType')} value={prefs.defaultSessionType} onChange={(defaultSessionType) => setPrefs({ defaultSessionType })}
              options={SESSION_TYPES.map((s) => ({ value: s, label: t(`sessionType.${s}`) }))} />
          </div>
        </Card>
      </Section>

      <Section title={t('profile.restTimer')}>
        <Card className="space-y-2">
          <div className="space-y-1.5">
            <p className="text-sm font-medium">{t('profile.restDefault')}</p>
            <Select aria-label={t('profile.restDefault')} value={prefs.restDefaultSec} onChange={(e) => setPrefs({ restDefaultSec: Number(e.target.value) })}>
              {REST_OPTIONS.map((s) => <option key={s} value={s}>{restLabel(s)}</option>)}
            </Select>
          </div>
          <Switch checked={prefs.restAutoStart} onChange={(restAutoStart) => setPrefs({ restAutoStart })} label={t('profile.restAuto')} />
          <Switch checked={prefs.sound} onChange={(sound) => setPrefs({ sound })} label={t('profile.sound')} />
          <Switch checked={prefs.vibration} onChange={(vibration) => setPrefs({ vibration })} label={t('profile.vibration')} />
        </Card>
      </Section>

      <Section title={t('profile.data')}>
        <Card className="divide-y divide-border p-0">
          <LinkRow href="/profile/data" icon={<Database className="size-5" />} label={t('profile.data')} hint={t('profile.dataHint')} />
          <LinkRow href="/profile/install" icon={<Smartphone className="size-5" />} label={t('profile.install')} hint={t('profile.installHint')} />
        </Card>
        <p className="px-1 text-xs text-muted">{t('profile.privacyText')}</p>
      </Section>

      <p className="pb-4 text-center text-xs text-faint">Progress {process.env.NEXT_PUBLIC_APP_VERSION}</p>
    </div>
  );
}
