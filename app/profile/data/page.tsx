'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Download, FileSpreadsheet, HardDrive, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Button, Card, Input, PageHeader, Section, Select, Sheet } from '@/components/ui';
import { CsvImportSheet } from '@/components/data/CsvImportSheet';
import { RestoreSheet, TABLE_LABEL } from '@/components/data/RestoreSheet';
import {
  BackupError, backupFileName, clearAllData, DATA_TABLES, exportBackup, parseBackup, recordCounts, resetPreferences, type ParsedBackup,
} from '@/lib/data/backup';
import { buildCsvZip, csvZipName, planCsvImport, type CsvImportPlan } from '@/lib/data/csv';
import { addSampleData, hasSampleData, removeSampleData } from '@/lib/data/sample';
import { downloadBlob, fileSize } from '@/lib/browser';
import type { TKey } from '@/lib/i18n';

const ERRORS: Record<BackupError['code'], TKey> = {
  not_json: 'data.errNotJson', not_backup: 'data.errNotBackup', newer_version: 'data.errNewer', invalid: 'data.errInvalid', too_large: 'data.errTooLarge',
};

type Estimate = { usage?: number; quota?: number; persisted: boolean | null };

async function storageInfo(): Promise<Estimate> {
  const sm = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  if (!sm) return { persisted: null };
  const [est, persisted] = await Promise.all([sm.estimate?.().catch(() => undefined), sm.persisted?.().catch(() => null)]);
  return { usage: est?.usage, quota: est?.quota, persisted: persisted ?? null };
}

export default function DataPage() {
  const { t, f, prefs, setPrefs, toast, lang } = useApp();
  const counts = useLiveQuery(() => recordCounts(), []);
  const demo = useLiveQuery(() => hasSampleData(), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [backup, setBackup] = useState<ParsedBackup | null>(null);
  const [csvPlan, setCsvPlan] = useState<CsvImportPlan | null>(null);
  const [error, setError] = useState<{ text: string; details: string[] } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [typed, setTyped] = useState('');
  const jsonInput = useRef<HTMLInputElement>(null);
  const csvInput = useRef<HTMLInputElement>(null);

  const [tick, setTick] = useState(0);
  const estimate = useLiveQuery(storageInfo, [counts, tick]) ?? { persisted: null };

  const task = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    try { await fn(); } catch (e) { console.error(e); toast(t('common.error')); } finally { setBusy(null); }
  };

  const downloadBackup = () => task('json', async () => {
    const json = await exportBackup();
    downloadBlob(new Blob([json], { type: 'application/json' }), backupFileName());
    toast(t('data.exported'));
  });

  const onBackupFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      setBackup(parseBackup(await file.text()));
    } catch (e) {
      if (e instanceof BackupError) setError({ text: t(ERRORS[e.code]), details: e.details });
      else { console.error(e); setError({ text: t('data.errNotJson'), details: [] }); }
    }
  };

  const onCsvFiles = (files: FileList | null) => {
    if (!files?.length) return;
    void task('csvImport', async () => {
      setCsvPlan(await planCsvImport([...files].map((file) => ({ name: file.name, blob: file }))));
    });
  };

  const askPersist = () => task('persist', async () => {
    const ok = await navigator.storage?.persist?.();
    if (!ok) toast(t('data.persistentDenied'));
    setTick((n) => n + 1);
  });

  const clearWord = t('data.clearWord');
  const clearEverything = () => task('clear', async () => {
    await clearAllData();
    setConfirmClear(false);
    window.location.assign('/onboarding'); // full reload: the app starts again from a clean database
  });

  const back = <Link href="/profile" className="mb-1 inline-flex min-h-11 items-center gap-1 text-sm text-muted"><ArrowLeft className="size-4" />{t('common.back')}</Link>;
  const total = counts ? DATA_TABLES.reduce((n, tb) => n + counts[tb], 0) : 0;

  return (
    <div className="space-y-6">
      <PageHeader back={back} title={t('data.title')} subtitle={t('data.subtitle')} />

      {error && (
        <div role="alert" className="rounded-2xl bg-danger-soft p-4 text-sm text-danger">
          <p className="font-medium">{error.text}</p>
          {error.details.length > 0 && <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs">{error.details.map((d) => <li key={d} className="break-all">{d}</li>)}</ul>}
        </div>
      )}

      <Section title={t('data.backup')}>
        <Card className="space-y-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-accent-text" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-medium">{prefs.lastBackupAt ? t('data.lastBackup', { date: f.dateYear(prefs.lastBackupAt) }) : t('data.neverBackedUp')}</p>
              <p className="mt-1 text-sm text-muted">{t('data.backupHint')}</p>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="primary" onClick={downloadBackup} disabled={!!busy}><Download className="size-4" />{busy === 'json' ? t('data.exporting') : t('data.exportJson')}</Button>
            <Button variant="outline" onClick={() => jsonInput.current?.click()}><Upload className="size-4" />{t('data.restore')}</Button>
          </div>
          <input ref={jsonInput} type="file" accept=".json,application/json" className="hidden" aria-label={t('data.restore')} data-testid="backup-input"
            onChange={(e) => { void onBackupFile(e.target.files?.[0]); e.target.value = ''; }} />
          <div className="space-y-1.5">
            <label htmlFor="reminder" className="text-sm font-medium">{t('data.reminder')}</label>
            <Select id="reminder" value={prefs.backupReminderDays} onChange={(e) => setPrefs({ backupReminderDays: Number(e.target.value) })}>
              <option value={0}>{t('data.reminderOff')}</option>
              {[7, 14, 30, 60].map((d) => <option key={d} value={d}>{t('data.reminderEvery', { days: d })}</option>)}
            </Select>
          </div>
        </Card>
      </Section>

      <Section title={t('data.csv')}>
        <Card className="space-y-4">
          <p className="flex items-start gap-3 text-sm text-muted"><FileSpreadsheet className="mt-0.5 size-5 shrink-0 text-ink" aria-hidden="true" />{t('data.csvHint')}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="outline" disabled={!!busy} onClick={() => task('csv', async () => { downloadBlob(await buildCsvZip(), csvZipName()); toast(t('data.csvExported')); })}>
              <Download className="size-4" />{t('data.exportCsv')}
            </Button>
            <Button variant="outline" disabled={!!busy} onClick={() => csvInput.current?.click()}><Upload className="size-4" />{t('data.importCsv')}</Button>
          </div>
          <p className="text-xs text-muted">{t('data.importHint')}</p>
          <input ref={csvInput} type="file" multiple accept=".csv,text/csv,.zip,application/zip" className="hidden" aria-label={t('data.importCsv')} data-testid="csv-input"
            onChange={(e) => { onCsvFiles(e.target.files); e.target.value = ''; }} />
        </Card>
      </Section>

      <Section title={t('data.storage')}>
        <Card className="space-y-4">
          <div className="flex items-start gap-3">
            <HardDrive className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden="true" />
            <div className="min-w-0 space-y-1 text-sm">
              {estimate.usage !== undefined && (
                <p className="font-medium">
                  {estimate.quota ? t('data.storageOf', { used: fileSize(estimate.usage, f.locale), quota: fileSize(estimate.quota, f.locale) }) : t('data.storageUsed', { used: fileSize(estimate.usage, f.locale) })}
                </p>
              )}
              {counts && <p className="text-muted">{t('data.photosSize', { size: fileSize(counts.photoBytes, f.locale) })}</p>}
            </div>
          </div>
          {counts && (
            <dl className="grid gap-x-6 text-sm sm:grid-cols-2" aria-label={t('data.records')}>
              {DATA_TABLES.filter((tb) => tb !== 'exercises').map((tb) => (
                <div key={tb} className="flex justify-between gap-2 border-b border-border py-1.5">
                  <dt className="text-muted">{t(TABLE_LABEL[tb])}</dt><dd className="tabular-nums">{f.int(counts[tb])}</dd>
                </div>
              ))}
            </dl>
          )}
          {estimate.persisted !== null && (
            <div className="space-y-2 rounded-2xl bg-surface-2 p-3">
              <p className="flex items-center gap-2 text-sm font-medium">
                {t('data.persistent')}<Badge tone={estimate.persisted ? 'accent' : 'neutral'}>{estimate.persisted ? t('common.on') : t('common.off')}</Badge>
              </p>
              <p className="text-xs text-muted">{estimate.persisted ? t('data.persistentOn') : t('data.persistentOff')}</p>
              {!estimate.persisted && <Button size="sm" variant="outline" disabled={!!busy} onClick={askPersist}>{t('data.persistentAsk')}</Button>}
            </div>
          )}
        </Card>
      </Section>

      <Section title={t('data.sample')}>
        <Card className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted">{demo ? t('data.sampleOn') : t('data.sampleOff')}</p>
          {demo
            ? <Button size="sm" variant="outline" disabled={!!busy} onClick={() => task('sample', async () => { await removeSampleData(); toast(t('data.sampleRemoved')); })}>{t('data.sampleRemove')}</Button>
            : <Button size="sm" variant="outline" disabled={!!busy || demo === undefined} onClick={() => task('sample', async () => { await addSampleData(lang); toast(t('data.sampleAdded')); })}>{t('data.sampleAdd')}</Button>}
        </Card>
      </Section>

      <Section title={t('data.reset')}>
        <Card className="space-y-4">
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-medium">{t('profile.resetPrefs')}</p>
              <p className="text-sm text-muted">{t('data.resetPrefsHint')}</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => setConfirmReset(true)}>{t('common.reset')}</Button>
          </div>
          <div className="flex flex-col items-start gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-medium text-danger">{t('data.clearAll')}</p>
              <p className="text-sm text-muted">{t('data.clearAllHint')}</p>
            </div>
            <Button size="sm" variant="danger" disabled={total === 0 && !prefs.onboarded} onClick={() => { setTyped(''); setConfirmClear(true); }}>
              <Trash2 className="size-4" />{t('common.delete')}
            </Button>
          </div>
        </Card>
      </Section>

      <Section title={t('data.privacy')}>
        <Card>
          <ul className="list-disc space-y-2 pl-5 text-sm text-muted">
            <li>{t('data.privacy1')}</li><li>{t('data.privacy2')}</li><li>{t('data.privacy3')}</li><li>{t('data.privacy4')}</li>
          </ul>
        </Card>
      </Section>

      <RestoreSheet backup={backup} onClose={() => setBackup(null)} onBackupFirst={downloadBackup} />
      <CsvImportSheet plan={csvPlan} onClose={() => setCsvPlan(null)} />

      <Sheet open={confirmReset} onClose={() => setConfirmReset(false)} title={t('profile.resetPrefs')}
        footer={
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => setConfirmReset(false)}>{t('common.cancel')}</Button>
            <Button variant="primary" onClick={() => task('reset', async () => { await resetPreferences(); setConfirmReset(false); toast(t('data.prefsReset')); })}>{t('common.reset')}</Button>
          </div>
        }>
        <p className="text-sm">{t('profile.resetPrefsConfirm')}</p>
      </Sheet>

      <Sheet open={confirmClear} onClose={() => setConfirmClear(false)} title={t('data.clearTitle')}
        footer={<Button className="w-full" variant="danger" disabled={typed.trim().toUpperCase() !== clearWord || !!busy} onClick={clearEverything}>{t('data.clearConfirm')}</Button>}>
        <div className="space-y-4 text-sm">
          <p>{t('data.clearWarning')}</p>
          <Button variant="outline" className="w-full" onClick={downloadBackup}><Download className="size-4" />{t('data.backupFirst')}</Button>
          <div className="space-y-1.5">
            <label htmlFor="clear-confirm" className="font-medium">{t('data.clearType', { word: clearWord })}</label>
            <Input id="clear-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
          </div>
        </div>
      </Sheet>
    </div>
  );
}
