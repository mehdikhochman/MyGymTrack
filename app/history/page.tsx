'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bike, Camera, ChevronRight, Dumbbell, Footprints, History as HistoryIcon, Ruler, SlidersHorizontal, Trophy } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, Select } from '@/components/ui';
import { CardioForm } from '@/components/cardio/CardioForm';
import { BodyForm } from '@/components/body/BodyForm';
import { PhotoImage } from '@/components/photos/PhotoImage';
import { MEASUREMENTS, SESSION_TYPES, type BodyMetric, type CardioLog, type ProgressPhoto, type Session } from '@/lib/db/types';
import { sessionTotals } from '@/lib/domain/calc';
import { formatDuration } from '@/lib/domain/units';
import { allRecords } from '@/lib/data/progress';
import { byComparable } from '@/lib/data/training';
import { useBodyMetrics, useCardio, usePhotos, useTemplates, useTraining } from '@/lib/hooks';

type Kind = 'all' | 'workouts' | 'cardio' | 'body' | 'photos';
type Item =
  | { kind: 'workout'; date: string; id: string; session: Session }
  | { kind: 'cardio'; date: string; id: string; log: CardioLog }
  | { kind: 'body'; date: string; id: string; entry: BodyMetric }
  | { kind: 'photo'; date: string; id: string; photo: ProgressPhoto };

const KINDS: Kind[] = ['all', 'workouts', 'cardio', 'body', 'photos'];

function HistoryPage() {
  const { t, f } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const training = useTraining();
  const cardio = useCardio();
  const body = useBodyMetrics();
  const photos = usePhotos();
  const templates = useTemplates();
  const initial = params.get('show') as Kind | null;
  const [kind, setKind] = useState<Kind>(initial && KINDS.includes(initial) ? initial : 'all');
  const [showFilters, setShowFilters] = useState(false);
  const [workout, setWorkout] = useState('');
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [editCardio, setEditCardio] = useState<CardioLog | null>(null);
  const [editBody, setEditBody] = useState<BodyMetric | null>(null);
  const [limit, setLimit] = useState(60);

  const prCount = useMemo(() => {
    const m = new Map<string, number>();
    if (training) for (const { pr } of allRecords(byComparable(training).values())) m.set(pr.sessionId, (m.get(pr.sessionId) ?? 0) + 1);
    return m;
  }, [training]);

  const items = useMemo(() => {
    const fromIso = from ? new Date(`${from}T00:00:00`).toISOString() : '';
    const toIso = to ? new Date(`${to}T23:59:59.999`).toISOString() : '';
    const inDates = (d: string) => (!fromIso || d >= fromIso) && (!toIso || d <= toIso);
    const out: Item[] = [];
    if (kind === 'all' || kind === 'workouts') {
      for (const s of training?.sessions ?? []) {
        if (s.status !== 'completed' || (workout && s.templateId !== workout) || (type && s.type !== type)) continue;
        out.push({ kind: 'workout', date: s.startedAt, id: s.id, session: s });
      }
    }
    // Workout-only filters hide everything else while they are set.
    const workoutFilter = !!(workout || type);
    if (!workoutFilter && (kind === 'all' || kind === 'cardio')) for (const l of cardio ?? []) out.push({ kind: 'cardio', date: l.date, id: l.id, log: l });
    if (!workoutFilter && (kind === 'all' || kind === 'body')) for (const b of body ?? []) out.push({ kind: 'body', date: b.date, id: b.id, entry: b });
    if (!workoutFilter && (kind === 'all' || kind === 'photos')) for (const p of photos ?? []) out.push({ kind: 'photo', date: p.date, id: p.id, photo: p });
    return out.filter((i) => inDates(i.date)).sort((a, b) => b.date.localeCompare(a.date));
  }, [training, cardio, body, photos, kind, workout, type, from, to]);

  const groups = useMemo(() => {
    const out: { month: string; items: Item[] }[] = [];
    for (const it of items.slice(0, limit)) {
      const month = f.date(it.date, { month: 'long', year: 'numeric' });
      if (out.at(-1)?.month === month) out.at(-1)!.items.push(it);
      else out.push({ month, items: [it] });
    }
    return out;
  }, [items, f, limit]);

  const loading = !training || !cardio || !body || !photos;
  const filtersActive = !!(workout || type || from || to);
  const day = (iso: string) => (
    <div className="w-11 shrink-0 text-center">
      <div className="num text-lg font-bold leading-none">{new Date(iso).getDate()}</div>
      <div className="text-[11px] uppercase text-muted">{f.date(iso, { weekday: 'short' })}</div>
    </div>
  );
  const rowClass = 'flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2';

  return (
    <div className="space-y-5">
      <PageHeader title={t('history.title')} />

      <div className="grid grid-cols-3 gap-2">
        <Link href="/history/cardio" className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-surface text-sm font-medium hover:bg-surface-2"><Footprints className="size-4" />{t('history.cardio')}</Link>
        <Link href="/history/body" className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-surface text-sm font-medium hover:bg-surface-2"><Ruler className="size-4" />{t('history.body')}</Link>
        <Link href="/history/photos" className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-surface text-sm font-medium hover:bg-surface-2"><Camera className="size-4" />{t('history.photos')}</Link>
      </div>

      <div className="space-y-2">
        <div className="flex gap-2">
          <Select aria-label={t('history.show')} className="flex-1" value={kind} onChange={(e) => { const k = e.target.value as Kind; setKind(k); router.replace(k === 'all' ? '/history' : `/history?show=${k}`); }}>
            {KINDS.map((k) => <option key={k} value={k}>{t(k === 'all' ? 'history.allTypes' : `history.${k}`)}</option>)}
          </Select>
          <Button variant="outline" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
            <SlidersHorizontal className="size-4" />{t('common.filters')}{filtersActive && <Badge tone="accent">•</Badge>}
          </Button>
        </div>
        {showFilters && (
          <Card className="grid grid-cols-2 gap-3">
            {(kind === 'all' || kind === 'workouts') && (
              <>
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
              </>
            )}
            <Field label={t('history.from')} htmlFor="h-from"><Input id="h-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label={t('history.to')} htmlFor="h-to"><Input id="h-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
            {filtersActive && <Button size="sm" className="col-span-2" onClick={() => { setWorkout(''); setType(''); setFrom(''); setTo(''); }}>{t('common.reset')}</Button>}
          </Card>
        )}
      </div>

      {!loading && items.length === 0 && <EmptyState icon={<HistoryIcon className="size-8" />} title={t('history.empty')} text={t('history.emptyHint')} />}

      {groups.map((g) => (
        <section key={g.month} className="space-y-2">
          <h2 className="px-1 text-[13px] font-semibold uppercase tracking-wide text-muted">{g.month}</h2>
          <Card className="divide-y divide-border p-0">
            {g.items.map((it) => {
              if (it.kind === 'workout') {
                const s = it.session;
                const totals = sessionTotals(s, training!.setsBySession.get(s.id) ?? []);
                const prs = prCount.get(s.id) ?? 0;
                return (
                  <Link key={it.id} href={`/history/session?id=${s.id}`} className={rowClass}>
                    {day(it.date)}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <Dumbbell className="size-4 shrink-0 text-muted" aria-hidden="true" />
                        <span className="truncate font-semibold">{s.name || t('train.emptyWorkout')}</span>
                        <Badge>{t(`sessionType.${s.type}`)}</Badge>
                        {prs > 0 && <Badge tone="accent"><Trophy className="size-3" aria-hidden="true" />{prs} {t('workout.pr')}</Badge>}
                        {s.demo && <Badge tone="info">{t('common.demo')}</Badge>}
                      </div>
                      <div className="text-xs text-muted">{totals.workingSets} {t('units.sets')} · {f.bigWeight(totals.volume)}{totals.durationSec ? ` · ${f.minutes(totals.durationSec)}` : ''}</div>
                    </div>
                    <ChevronRight className="size-5 shrink-0 text-faint" aria-hidden="true" />
                  </Link>
                );
              }
              if (it.kind === 'cardio') {
                const l = it.log;
                const Icon = l.activity === 'run' ? Footprints : Bike;
                return (
                  <button key={it.id} type="button" onClick={() => setEditCardio(l)} className={rowClass}>
                    {day(it.date)}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Icon className="size-4 shrink-0 text-muted" aria-hidden="true" />
                        <span className="font-semibold">{t(`cardio.${l.activity}`)}</span>
                        <span className="num text-sm">{f.distance(l.distanceKm)}</span>
                        {l.demo && <Badge tone="info">{t('common.demo')}</Badge>}
                      </div>
                      <div className="num text-xs text-muted">{formatDuration(l.durationSec)} · {l.activity === 'run' ? f.pace(l.paceSecPerKm) : f.speed(l.speedKmh)}</div>
                    </div>
                  </button>
                );
              }
              if (it.kind === 'body') {
                const b = it.entry;
                const parts = [typeof b.weightKg === 'number' ? f.weight(b.weightKg) : null,
                  ...MEASUREMENTS.filter((m) => typeof b[m] === 'number').map((m) => `${t(`measurements.${m}`)} ${f.length(b[m] as number)}`)].filter(Boolean);
                return (
                  <button key={it.id} type="button" onClick={() => setEditBody(b)} className={rowClass}>
                    {day(it.date)}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2"><Ruler className="size-4 shrink-0 text-muted" aria-hidden="true" /><span className="font-semibold">{t('history.body')}</span>{b.demo && <Badge tone="info">{t('common.demo')}</Badge>}</div>
                      <div className="num truncate text-xs text-muted">{parts.join(' · ')}</div>
                    </div>
                  </button>
                );
              }
              const p = it.photo;
              return (
                <Link key={it.id} href="/history/photos" className={rowClass}>
                  {day(it.date)}
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <PhotoImage blob={p.blob} alt="" className="size-12 shrink-0 rounded-lg" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2"><Camera className="size-4 shrink-0 text-muted" aria-hidden="true" /><span className="font-semibold">{t('history.photos')}</span></div>
                      <div className="truncate text-xs text-muted">{t(`photos.categories.${p.category}`)}</div>
                    </div>
                  </div>
                  <ChevronRight className="size-5 shrink-0 text-faint" aria-hidden="true" />
                </Link>
              );
            })}
          </Card>
        </section>
      ))}

      {items.length > limit && <Button variant="ghost" className="w-full" onClick={() => setLimit((l) => l + 60)}>{t('progress.showMore')}</Button>}

      {editCardio && <CardioForm key={editCardio.id} log={editCardio} onClose={() => setEditCardio(null)} />}
      {editBody && <BodyForm key={editBody.id} entry={editBody} onClose={() => setEditBody(null)} />}
    </div>
  );
}

export default function Page() {
  return <Suspense><HistoryPage /></Suspense>;
}
