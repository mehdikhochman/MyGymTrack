'use client';

import { useState } from 'react';
import { useApp } from '@/components/app/AppProvider';
import { Button, Field, Input, Segmented, Select, Sheet, Textarea } from '@/components/ui';
import type { Activity, CardioLog } from '@/lib/db/types';
import { pace, speed } from '@/lib/domain/cardio';
import { fromLocalInput, toLocalInput } from '@/lib/domain/dates';
import { formatDuration, kmToUnit, parseDecimal, parseDuration, roundTo, unitToKm } from '@/lib/domain/units';
import { deleteCardio, saveCardio } from '@/lib/data/cardio';

export function CardioForm({ log, activity = 'run', onClose }: { log: CardioLog | null; activity?: Activity; onClose: () => void }) {
  const { t, f, prefs, toast } = useApp();
  const [kind, setKind] = useState<Activity>(log?.activity ?? activity);
  const [date, setDate] = useState(() => toLocalInput(log?.date ?? new Date().toISOString()));
  const [distance, setDistance] = useState(log ? String(roundTo(kmToUnit(log.distanceKm, prefs.distanceUnit), 2)) : '');
  const [duration, setDuration] = useState(log ? formatDuration(log.durationSec) : '');
  const [elevation, setElevation] = useState(log?.elevationM ? String(log.elevationM) : '');
  const [effort, setEffort] = useState(log?.effort ? String(log.effort) : '');
  const [notes, setNotes] = useState(log?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const d = parseDecimal(distance);
  const km = d !== null ? unitToKm(d, prefs.distanceUnit) : 0;
  const sec = parseDuration(duration) ?? 0;

  const save = async () => {
    if (!(km > 0) || !(sec > 0)) return setError(t('cardio.invalid'));
    const elev = parseDecimal(elevation);
    await saveCardio({
      id: log?.id, activity: kind, date: fromLocalInput(date), distanceKm: km, durationSec: sec,
      elevationM: elev !== null && elev >= 0 ? elev : null, effort: effort ? Number(effort) : null,
      notes: notes.trim() || undefined, demo: log?.demo,
    });
    toast(t('common.saved'));
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={log ? t('cardio.edit') : t('cardio.log')}
      footer={<div className="flex gap-2"><Button className="flex-1" onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" className="flex-1" onClick={save}>{t('common.save')}</Button></div>}>
      <div className="space-y-4">
        <Segmented label={t('cardio.activity')} value={kind} onChange={setKind} options={[{ value: 'run', label: t('cardio.run') }, { value: 'ride', label: t('cardio.ride') }]} />
        <Field label={t('common.date')} htmlFor="c-date">
          <Input id="c-date" type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`${t('cardio.distance')} (${prefs.distanceUnit})`} htmlFor="c-dist">
            <Input id="c-dist" inputMode="decimal" value={distance} onChange={(e) => setDistance(e.target.value)} placeholder="5" />
          </Field>
          <Field label={t('cardio.duration')} htmlFor="c-dur" hint={t('cardio.durationHint')}>
            <Input id="c-dur" value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="25:30" />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3 rounded-xl bg-surface-2 p-3 text-sm" aria-live="polite">
          <div><span className="block text-xs text-muted">{t('cardio.pace')}</span><span className="num font-semibold">{f.pace(pace(km, sec))}</span></div>
          <div><span className="block text-xs text-muted">{t('cardio.speed')}</span><span className="num font-semibold">{f.speed(speed(km, sec))}</span></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`${t('cardio.elevation')} (${t('common.optional')})`} htmlFor="c-elev">
            <Input id="c-elev" inputMode="numeric" value={elevation} onChange={(e) => setElevation(e.target.value)} />
          </Field>
          <Field label={`${t('cardio.effort')} (${t('common.optional')})`} htmlFor="c-eff">
            <Select id="c-eff" value={effort} onChange={(e) => setEffort(e.target.value)}>
              <option value="">—</option>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </Field>
        </div>
        <Field label={`${t('common.notes')} (${t('common.optional')})`} htmlFor="c-notes">
          <Textarea id="c-notes" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
        {log && (
          <Button variant="ghost" className="w-full text-danger" onClick={async () => { if (confirm(t('cardio.deleteConfirm'))) { await deleteCardio(log.id); onClose(); } }}>
            {t('common.delete')}
          </Button>
        )}
      </div>
    </Sheet>
  );
}
