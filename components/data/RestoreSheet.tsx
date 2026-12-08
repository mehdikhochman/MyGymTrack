'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Download } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Button, Segmented, Sheet } from '@/components/ui';
import { DATA_TABLES, previewRestore, restoreBackup, type DataTable, type ParsedBackup, type RestoreMode, type RestorePreview } from '@/lib/data/backup';
import type { TKey } from '@/lib/i18n';

export const TABLE_LABEL: Record<DataTable, TKey> = {
  exercises: 'profile.exerciseLibrary', templates: 'data.tableTemplates', sessions: 'data.importWorkouts', sets: 'data.importSets', cardio: 'data.importCardio',
  bodyMetrics: 'data.importBody', photos: 'photos.title', schedule: 'profile.schedule', goals: 'profile.goals',
};

export function RestoreSheet({ backup, onClose, onBackupFirst }: { backup: ParsedBackup | null; onClose: () => void; onBackupFirst: () => Promise<void> }) {
  const { t, f, toast } = useApp();
  const [mode, setMode] = useState<RestoreMode>('merge');
  const [preview, setPreview] = useState<RestorePreview | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!backup) return;
    let live = true;
    previewRestore(backup).then((p) => { if (live) setPreview(p); });
    return () => { live = false; };
  }, [backup]);

  const close = () => { setPreview(null); setMode('merge'); onClose(); };
  const run = async () => {
    if (!backup) return;
    setBusy(true);
    try {
      await restoreBackup(backup, mode);
      toast(t('data.restored'));
      close();
    } catch (e) {
      console.error(e);
      toast(t('data.errInvalid'));
    } finally {
      setBusy(false);
    }
  };

  const rows = DATA_TABLES.filter((tb) => (backup?.counts[tb] ?? 0) > 0);
  return (
    <Sheet open={!!backup} onClose={close} title={t('data.restoreTitle')}
      footer={
        <Button className="w-full" variant={mode === 'replace' ? 'danger' : 'primary'} disabled={busy || !preview} onClick={run}>
          {busy ? t('data.restoring') : mode === 'replace' ? t('data.replaceConfirm') : t('data.restoreConfirm')}
        </Button>
      }>
      {backup && (
        <div className="space-y-5">
          <p className="text-sm text-muted">{t('data.restoreFrom', { date: f.dateYear(backup.exportedAt) })}</p>
          <table className="w-full text-sm">
            <caption className="sr-only">{t('data.restoreTable')}</caption>
            <thead>
              <tr className="text-left text-xs text-muted">
                <th scope="col" className="py-1 font-medium">{t('data.restoreTable')}</th>
                <th scope="col" className="py-1 text-right font-medium">{mode === 'merge' ? t('data.restoreNew') : t('common.all')}</th>
                {mode === 'merge' && <th scope="col" className="py-1 text-right font-medium">{t('data.restoreExisting')}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((tb) => (
                <tr key={tb}>
                  <th scope="row" className="py-2 text-left font-normal">{t(TABLE_LABEL[tb])}</th>
                  <td className="py-2 text-right tabular-nums">{mode === 'merge' ? (preview?.added[tb] ?? '…') : backup.counts[tb]}</td>
                  {mode === 'merge' && <td className="py-2 text-right tabular-nums text-muted">{preview?.existing[tb] ?? '…'}</td>}
                </tr>
              ))}
            </tbody>
          </table>

          <div className="space-y-2">
            <p className="text-sm font-medium">{t('data.mode')}</p>
            <Segmented label={t('data.mode')} value={mode} onChange={setMode} options={[{ value: 'merge', label: t('data.merge') }, { value: 'replace', label: t('data.replace') }]} />
            <p className="text-sm text-muted">{mode === 'merge' ? t('data.mergeHint') : t('data.replaceHint')}</p>
          </div>

          {mode === 'replace' && (
            <div className="space-y-3 rounded-2xl bg-danger-soft p-3 text-sm text-danger">
              <p className="flex gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{t('data.replaceWarning')}</p>
              <Button size="sm" variant="outline" className="w-full" onClick={onBackupFirst}><Download className="size-4" />{t('data.backupFirst')}</Button>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
