'use client';

import { useEffect, useState } from 'react';

// Registers the offline service worker in production and offers to reload when a new version is ready.
// Updating the app never touches IndexedDB, so user data is preserved.
// The page reloads only after the user taps Update (the first install also changes the controller and must not reload).
let updateRequested = false;

export function ServiceWorker() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const version = process.env.NEXT_PUBLIC_APP_VERSION ?? 'dev';
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading || !updateRequested) return;
      reloading = true;
      window.location.reload();
    });
    navigator.serviceWorker.register(`/sw.js?v=${encodeURIComponent(version)}`, { scope: '/' }).then((reg) => {
      const track = (sw: ServiceWorker | null) => {
        if (!sw) return;
        sw.addEventListener('statechange', () => {
          if (sw.state === 'installed' && navigator.serviceWorker.controller) setWaiting(sw);
        });
      };
      if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
      track(reg.installing);
      reg.addEventListener('updatefound', () => track(reg.installing));
    }).catch((e) => console.warn('Service worker registration failed', e));
  }, []);

  if (!waiting) return null;
  const fr = typeof document !== 'undefined' && document.documentElement.lang === 'fr';
  return (
    <div className="fixed inset-x-0 top-0 z-50 flex justify-center p-3 pt-safe">
      <div className="flex items-center gap-3 rounded-2xl bg-ink px-4 py-2 text-sm text-bg shadow-lg">
        <span>{fr ? 'Nouvelle version disponible.' : 'A new version is available.'}</span>
        <button type="button" className="min-h-9 font-semibold text-accent" onClick={() => { updateRequested = true; waiting.postMessage({ type: 'SKIP_WAITING' }); }}>
          {fr ? 'Mettre à jour' : 'Update'}
        </button>
      </div>
    </div>
  );
}
