'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Button, Field, Input, Sheet, Textarea } from '@/components/ui';
import type { BodyMetric, Measurement } from '@/lib/db/types';
import { fromLocalInput, toLocalInput } from '@/lib/domain/dates';
import { cmToUnit, kgToUnit, parseDecimal, roundTo, unitToCm, unitToKg } from '@/lib/domain/units';
import { deleteBodyMetric, hasValues, saveBodyMetric } from '@/lib/data/body';

const SINGLE: Measurement[] = ['waist', 'hips', 'chest'];
const PAIRS: [Measurement, Measurement, 'thigh' | 'arm' | 'calf'][] = [['thighLeft', 'thighRight', 'thigh'], ['armLeft', 'armRight', 'arm'], ['calfLeft', 'calfRight', 'calf']];

export function BodyForm({ entry, onClose }: { entry: BodyMetric | null; onClose: () => void }) {
  const { t, prefs, toast } = useApp();
  const len = (cm: number | null | undefined) => (typeof cm === 'number' ? String(roundTo(cmToUnit(cm, prefs.lengthUnit), 1)) : '');
  const [date, setDate] = useState(() => toLocalInput(entry?.date ?? new Date().toISOString()));
  const [weight, setWeight] = useState(typeof entry?.weightKg === 'number' ? String(roundTo(kgToUnit(entry.weightKg, prefs.weightUnit), 1)) : '');
  const [values, setValues] = useState<Record<Measurement, string>>(() => ({
    waist: len(entry?.waist), hips: len(entry?.hips), chest: len(entry?.chest), thighLeft: len(entry?.thighLeft), thighRight: len(entry?.thighRight),
    armLeft: len(entry?.armLeft), armRight: len(entry?.armRight), calfLeft: len(entry?.calfLeft), calfRight: len(entry?.calfRight),
  }));
  const [custom, setCustom] = useState(() => (entry?.custom ?? []).map((c) => ({ name: c.name, value: len(c.valueCm) })));
  const [notes, setNotes] = useState(entry?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const cm = (s: string) => { const n = parseDecimal(s); return n !== null && n > 0 ? unitToCm(n, prefs.lengthUnit) : null; };

  const save = async () => {
    const w = parseDecimal(weight);
    const data: Omit<BodyMetric, 'id'> = {
      date: fromLocalInput(date),
      weightKg: w !== null && w > 0 ? unitToKg(w, prefs.weightUnit) : null,
      ...Object.fromEntries(Object.entries(values).map(([k, v]) => [k, cm(v)])),
      custom: custom.flatMap((c) => { const v = cm(c.value); return c.name.trim() && v !== null ? [{ name: c.name.trim().slice(0, 40), valueCm: v }] : []; }),
      notes: notes.trim() || undefined,
      demo: entry?.demo,
    };
    if (!hasValues(data)) return setError(t('body.invalid'));
    await saveBodyMetric({ ...data, id: entry?.id });
    toast(t('common.saved'));
    onClose();
  };

  const num = (m: Measurement, label: string) => (
    <Field label={label} htmlFor={`b-${m}`}>
      <Input id={`b-${m}`} inputMode="decimal" value={values[m]} onChange={(e) => setValues({ ...values, [m]: e.target.value })} />
    </Field>
  );

  return (
    <Sheet open onClose={onClose} title={entry ? t('body.edit') : t('body.log')}
      footer={<div className="flex gap-2"><Button className="flex-1" onClick={onClose}>{t('common.cancel')}</Button><Button variant="primary" className="flex-1" onClick={save}>{t('common.save')}</Button></div>}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('common.date')} htmlFor="b-date"><Input id="b-date" type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label={`${t('body.weight')} (${prefs.weightUnit})`} htmlFor="b-w"><Input id="b-w" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} /></Field>
        </div>
        <p className="text-sm font-medium">{t('body.measurements')} ({prefs.lengthUnit})</p>
        <div className="grid grid-cols-3 gap-3">{SINGLE.map((m) => <div key={m}>{num(m, t(`measurements.${m}`))}</div>)}</div>
        {PAIRS.map(([l, r]) => (
          <div key={l} className="grid grid-cols-2 gap-3">{num(l, t(`measurements.${l}`))}{num(r, t(`measurements.${r}`))}</div>
        ))}
        {custom.map((c, i) => (
          <div key={i} className="flex items-end gap-2">
            <Field label={t('body.customName')} htmlFor={`b-cn-${i}`} className="flex-1">
              <Input id={`b-cn-${i}`} maxLength={40} value={c.name} onChange={(e) => setCustom(custom.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
            </Field>
            <Field label={prefs.lengthUnit} htmlFor={`b-cv-${i}`} className="w-24">
              <Input id={`b-cv-${i}`} inputMode="decimal" value={c.value} onChange={(e) => setCustom(custom.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
            </Field>
            <Button variant="ghost" size="icon" aria-label={t('common.remove')} onClick={() => setCustom(custom.filter((_, j) => j !== i))}><X className="size-4" /></Button>
          </div>
        ))}
        {custom.length < 20 && <Button variant="outline" size="sm" onClick={() => setCustom([...custom, { name: '', value: '' }])}><Plus className="size-4" />{t('body.addCustom')}</Button>}
        <Field label={`${t('common.notes')} (${t('common.optional')})`} htmlFor="b-notes"><Textarea id="b-notes" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
        {entry && (
          <Button variant="ghost" className="w-full text-danger" onClick={async () => { if (confirm(t('body.deleteConfirm'))) { await deleteBodyMetric(entry.id); onClose(); } }}>{t('common.delete')}</Button>
        )}
      </div>
    </Sheet>
  );
}
