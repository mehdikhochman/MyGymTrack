'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, History as HistoryIcon, Trophy } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Card, EmptyState, Field, Input, PageHeader, Select } from '@/components/ui';
import { SESSION_TYPES } from '@/lib/db/types';
import { sessionTotals } from '@/lib/domain/calc';
import { useTemplates, useTraining } from '@/lib/hooks';
import { allRecords } from '@/lib/data/progress';
import { byComparable } from '@/lib/data/training';

export default function HistoryPage() {
  const { t, f } = useApp();
  const training = useTraining();
  const templates = useTemplates();
  const [workout, setWorkout] = useState('');
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const sessions = useMemo(() => (training?.sessions ?? []).filter((s) => s.status === 'completed'
    && (!workout || s.templateId === workout)
    && (!type || s.type === type)
    && (!from || s.startedAt >= new Date(`${from}T00:00:00`).toISOString())
    && (!to || s.startedAt < new Date(`${to}T23:59:59.999`).toISOString())), [training, workout, type, from, to]);

  // Group by month for scanning long histories.
  const prCount = useMemo(() => {
    const m = new Map<string, number>();
    if (training) for (const { pr } of allRecords(byComparable(training).values())) m.set(pr.sessionId, (m.get(pr.sessionId) ?? 0) + 1);
    return m;
  }, [training]);
  const groups = useMemo(() => {
    const out: { month: string; items: typeof sessions }[] = [];
    for (const s of sessions) {
      const month = f.date(s.startedAt, { month: 'long', year: 'numeric' });
      if (out[out.length - 1]?.month === month) out[out.length - 1].items.push(s);
      else out.push({ month, items: [s] });
    }
    return out;
  }, [sessions, f]);

  return (
    <div className="space-y-5">
      <PageHeader title={t('history.title')} />
      <Card className="grid grid-cols-2 gap-3">
        <Field label={t('history.filterWorkout')} htmlFor="h-w">
          <Select id="h-w" value={workout} onChange={(e) => setWorkout(e.target.value)}>
            <option value="">{t('history.allWorkouts')}</option>
            {(templates ?? []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </Select>
        </Field>
        <Field label={t('history.filterType')} htmlFor="h-t">
          <Select id="h-t" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">{t('common.all')}</option>
            {SESSION_TYPES.map((x) => <option key={x} value={x}>{t(`sessionType.${x}`)}</option>)}
          </Select>
        </Field>
        <Field label={t('history.from')} htmlFor="h-from"><Input id="h-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label={t('history.to')} htmlFor="h-to"><Input id="h-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </Card>

      {training && sessions.length === 0 && <EmptyState icon={<HistoryIcon className="size-8" />} title={t('history.empty')} text={t('history.emptyHint')} />}

      {groups.map((g) => (
        <section key={g.month} className="space-y-2">
          <h2 className="px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">{g.month}</h2>
          <Card className="divide-y divide-border p-0">
            {g.items.map((s) => {
              const totals = sessionTotals(s, training!.setsBySession.get(s.id) ?? []);
              return (
                <Link key={s.id} href={`/history/session?id=${s.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-surface-2">
                  <div className="w-11 shrink-0 text-center">
                    <div className="num text-lg font-bold leading-none">{new Date(s.startedAt).getDate()}</div>
                    <div className="text-[11px] uppercase text-muted">{f.date(s.startedAt, { weekday: 'short' })}</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold">{s.name || t('train.emptyWorkout')}</span>
                      <Badge>{t(`sessionType.${s.type}`)}</Badge>
                      {(prCount.get(s.id) ?? 0) > 0 && <Badge tone="accent"><Trophy className="size-3" aria-hidden="true" />{prCount.get(s.id)} {t('workout.pr')}</Badge>}
                      {s.demo && <Badge tone="info">{t('common.demo')}</Badge>}
                    </div>
                    <div className="text-xs text-muted">
                      {totals.workingSets} {t('units.sets')} · {f.bigWeight(totals.volume)}{totals.durationSec ? ` · ${f.minutes(totals.durationSec)}` : ''}
                    </div>
                  </div>
                  <ChevronRight className="size-5 text-faint" aria-hidden="true" />
                </Link>
              );
            })}
          </Card>
        </section>
      ))}
    </div>
  );
}
