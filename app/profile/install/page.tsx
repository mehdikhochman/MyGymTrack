'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { ArrowLeft, CheckCircle2, Download, Laptop, RefreshCw, Smartphone, WifiOff } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Button, Card, PageHeader, Section } from '@/components/ui';
import { promptInstall, useInstallPrompt, useStandalone } from '@/lib/browser';

const subscribeController = (cb: () => void) => {
  if (!('serviceWorker' in navigator)) return () => {};
  navigator.serviceWorker.addEventListener('controllerchange', cb);
  return () => navigator.serviceWorker.removeEventListener('controllerchange', cb);
};
const hasController = () => 'serviceWorker' in navigator && !!navigator.serviceWorker.controller;

export default function Install() {
  const { t } = useApp();
  const standalone = useStandalone();
  const prompt = useInstallPrompt();
  const offlineReady = useSyncExternalStore(subscribeController, hasController, () => false);

  const back = <Link href="/profile" className="mb-1 inline-flex min-h-11 items-center gap-1 text-sm text-muted"><ArrowLeft className="size-4" />{t('common.back')}</Link>;
  const steps = (title: string, icon: React.ReactNode, items: string[]) => (
    <Card className="space-y-2">
      <h3 className="flex items-center gap-2 font-semibold">{icon}{title}</h3>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">{items.map((s) => <li key={s}>{s}</li>)}</ol>
    </Card>
  );

  return (
    <div className="space-y-6">
      <PageHeader back={back} title={t('install.title')} subtitle={t('install.subtitle')} />

      {standalone ? (
        <Card className="flex items-center gap-3"><CheckCircle2 className="size-6 shrink-0 text-accent-text" aria-hidden="true" /><p className="font-medium">{t('install.installed')}</p></Card>
      ) : (
        <>
          {prompt && (
            <Card className="space-y-3">
              <p className="text-sm text-muted">{t('install.installHintReady')}</p>
              <Button variant="primary" className="w-full" onClick={() => void promptInstall()}><Download className="size-4" />{t('install.installNow')}</Button>
            </Card>
          )}
          <div className="space-y-3">
            {steps(t('install.ios'), <Smartphone className="size-5 text-muted" aria-hidden="true" />, [t('install.ios1'), t('install.ios2'), t('install.ios3')])}
            {steps(t('install.android'), <Smartphone className="size-5 text-muted" aria-hidden="true" />, [t('install.android1'), t('install.android2')])}
            {steps(t('install.desktop'), <Laptop className="size-5 text-muted" aria-hidden="true" />, [t('install.desktop1')])}
          </div>
        </>
      )}

      <Section title={t('install.offline')}>
        <Card className="space-y-2">
          <p className="flex items-start gap-2 font-medium">
            {offlineReady ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-accent-text" aria-hidden="true" /> : <WifiOff className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden="true" />}
            {offlineReady ? t('install.offlineReady') : t('install.offlinePending')}
          </p>
          <p className="text-sm text-muted">{t('install.offlineHint')}</p>
        </Card>
      </Section>

      <Section title={t('install.updates')}>
        <Card><p className="flex items-start gap-2 text-sm text-muted"><RefreshCw className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{t('install.updatesHint')}</p></Card>
      </Section>
    </div>
  );
}
