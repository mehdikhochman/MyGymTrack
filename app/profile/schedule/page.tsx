'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Plus } from 'lucide-react';
import { EntryIcon, entryLabel } from '@/components/schedule/labels';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Button, Card, Field, Input, PageHeader, Segmented, Select, Sheet, Switch } from '@/components/ui';
import { SESSION_TYPES, type ScheduleEntry, type WorkoutTemplate } from '@/lib/db/types';
import { plannedPerWeek } from '@/lib/domain/schedule';
import { deleteEntry, newEntry, saveEntry } from '@/lib/data/schedule';
import { useSchedule, useTemplates } from '@/lib/hooks';

export default function SchedulePage() {
  const { t, tp, f } = useApp();
  const entries = useSchedule();
  const templates = useTemplates();
  const [editing, setEditing] = useState<ScheduleEntry | null>(null);
  const byDay = useMemo(() => Array.from({ length: 7 }, (_, d) => (entries ?? []).filter((e) => e.weekday === d)
    .sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99') || a.order - b.order)), [entries]);

  return (
    <div className="space-y-5">
      <PageHeader
        back={<Link href="/profile" className="mb-1 inline-flex min-h-11 items-center gap-1 text-sm text-muted"><ArrowLeft className="size-4" />{t('common.back')}</Link>}
        title={t('schedule.title')}
        subtitle={entries ? tp('schedule.perWeek', plannedPerWeek(entries)) : undefined}
      />
      <p className="px-1 text-sm text-muted">{t('schedule.hint')}</p>
      {byDay.map((list, d) => (
        <Card key={d} className="space-y-2 p-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="font-semibold capitalize">{f.weekdayLong(d)}</h2>
            <Button size="sm" variant="ghost" aria-label={t('schedule.addTo', { day: f.weekdayLong(d) })}
              onClick={() => setEditing(newEntry(d, list.length, { templateId: templates?.find((x) => !x.archived)?.id, sessionType: 'medium' }))}>
              <Plus className="size-4" />{t('schedule.add')}
            </Button>
          </div>
          {list.length === 0 && <p className="px-1 pb-1 text-sm text-faint">{t('schedule.empty')}</p>}
          {list.map((e) => (
            <button key={e.id} type="button" onClick={() => setEditing(e)}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl bg-surface-2 px-3 py-2 text-left hover:bg-border/50">
              <span className="text-muted"><EntryIcon e={e} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{entryLabel(e, templates, t)}</span>
                <span className="block text-xs text-muted">
                  {e.kind === 'workout' && e.sessionType ? `${t(`sessionType.${e.sessionType}`)} · ` : ''}{e.time ?? t('schedule.noTime')}
                </span>
              </span>
              {!e.active && <Badge>{t('schedule.paused')}</Badge>}
              {e.demo && <Badge tone="info">{t('common.demo')}</Badge>}
            </button>
          ))}
        </Card>
      ))}
      {editing && <EntrySheet key={editing.id} entry={editing} templates={(templates ?? []).filter((x) => !x.archived || x.id === editing.templateId)} isNew={!entries?.some((e) => e.id === editing.id)} onClose={() => setEditing(null)} />}
    </div>
  );
}

function EntrySheet({ entry, templates, isNew, onClose }: { entry: ScheduleEntry; templates: WorkoutTemplate[]; isNew: boolean; onClose: () => void }) {
  const { t, f } = useApp();
  const [draft, setDraft] = useState(entry);
  const save = async () => {
    await saveEntry({
      ...draft,
      templateId: draft.kind === 'workout' ? draft.templateId || undefined : undefined,
      sessionType: draft.kind === 'workout' ? draft.sessionType ?? 'medium' : undefined,
      activity: draft.kind === 'cardio' ? draft.activity ?? 'run' : undefined,
      time: draft.kind === 'rest' ? undefined : draft.time || undefined,
    });
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title={`${isNew ? t('schedule.add') : t('schedule.edit')} · ${f.weekdayLong(draft.weekday)}`}
      footer={<div className="flex gap-2"><Button className="flex-1" onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" className="flex-1" onClick={save}>{t('common.save')}</Button></div>}>
      <div className="space-y-4">
        <Segmented label={t('schedule.kind')} value={draft.kind} onChange={(kind) => setDraft({ ...draft, kind })}
          options={[{ value: 'workout', label: t('schedule.workout') }, { value: 'cardio', label: t('schedule.cardio') }, { value: 'rest', label: t('schedule.rest') }]} />
        {draft.kind === 'workout' && (
          <>
            <Field label={t('schedule.template')} htmlFor="s-tpl">
              <Select id="s-tpl" value={draft.templateId ?? ''} onChange={(e) => setDraft({ ...draft, templateId: e.target.value || undefined })}>
                <option value="">{t('schedule.anyWorkout')}</option>
                {templates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </Select>
            </Field>
            <div className="space-y-1.5">
              <p className="text-sm font-medium">{t('schedule.sessionType')}</p>
              <Segmented label={t('schedule.sessionType')} value={draft.sessionType ?? 'medium'} onChange={(sessionType) => setDraft({ ...draft, sessionType })}
                options={SESSION_TYPES.map((s) => ({ value: s, label: t(`sessionType.${s}`) }))} />
            </div>
          </>
        )}
        {draft.kind === 'cardio' && (
          <Segmented label={t('schedule.activity')} value={draft.activity ?? 'run'} onChange={(activity) => setDraft({ ...draft, activity })}
            options={[{ value: 'run', label: t('cardio.run') }, { value: 'ride', label: t('cardio.ride') }]} />
        )}
        {draft.kind !== 'rest' && (
          <Field label={`${t('schedule.time')} (${t('common.optional')})`} htmlFor="s-time">
            <Input id="s-time" type="time" value={draft.time ?? ''} onChange={(e) => setDraft({ ...draft, time: e.target.value || undefined })} />
          </Field>
        )}
        <Switch checked={draft.active} onChange={(active) => setDraft({ ...draft, active })} label={t('schedule.active')} />
        {!isNew && (
          <Button variant="ghost" className="w-full text-danger" onClick={async () => { if (confirm(t('schedule.deleteConfirm'))) { await deleteEntry(entry.id); onClose(); } }}>{t('common.delete')}</Button>
        )}
      </div>
    </Sheet>
  );
}
