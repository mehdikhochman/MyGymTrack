'use client';

import { useState } from 'react';
import { useApp } from '@/components/app/AppProvider';
import { Button, Sheet } from '@/components/ui';
import { applyCsvImport, planIsEmpty, type CsvImportPlan } from '@/lib/data/csv';

export function CsvImportSheet({ plan, onClose }: { plan: CsvImportPlan | null; onClose: () => void }) {
  const { t, toast } = useApp();
  const [busy, setBusy] = useState(false);

  const run = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      await applyCsvImport(plan);
      toast(t('data.imported'));
      onClose();
    } catch (e) {
      console.error(e);
      toast(t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  const rows: [string, number][] = plan ? [
    [t('data.importWorkouts'), plan.sessions.length],
    [t('data.importSets'), plan.sets.length],
    [t('data.importCardio'), plan.cardio.length],
    [t('data.importBody'), plan.body.length],
    [t('data.importExercises'), plan.exercises.length],
  ] : [];
  const empty = !plan || planIsEmpty(plan);

  return (
    <Sheet open={!!plan} onClose={onClose} title={t('data.importTitle')}
      footer={<Button className="w-full" variant="primary" disabled={busy || empty} onClick={run}>{t('data.importConfirm')}</Button>}>
      {plan && (
        <div className="space-y-4 text-sm">
          {empty && <p className="font-medium">{t('data.importNothing')}</p>}
          <dl className="divide-y divide-border">
            {rows.filter(([, n]) => n > 0).map(([label, n]) => (
              <div key={label} className="flex justify-between gap-3 py-2"><dt>{label}</dt><dd className="tabular-nums font-semibold">{n}</dd></div>
            ))}
            {plan.duplicates > 0 && (
              <div className="flex justify-between gap-3 py-2 text-muted"><dt>{t('data.importDuplicates')}</dt><dd className="tabular-nums">{plan.duplicates}</dd></div>
            )}
            {plan.invalid.length > 0 && (
              <div className="py-2 text-warn">
                <div className="flex justify-between gap-3"><dt>{t('data.importInvalid')}</dt><dd className="tabular-nums">{plan.invalid.length}</dd></div>
                <p className="mt-1 text-xs">{plan.invalid.slice(0, 6).join(', ')}{plan.invalid.length > 6 ? '…' : ''}</p>
              </div>
            )}
          </dl>
          {plan.unknownFiles.length > 0 && <p className="text-muted">{t('data.importUnknown', { files: plan.unknownFiles.join(', ') })}</p>}
        </div>
      )}
    </Sheet>
  );
}
