'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import { store } from '@/lib/db';
import { defaultPreferences } from '@/lib/db/defaults';
import type { Preferences } from '@/lib/db/types';
import { getPrefs, updatePrefs } from '@/lib/data/prefs';
import { refreshPlanNotes } from '@/lib/data/programs';
import { ensureBuiltIns, legDayTemplate } from '@/lib/data/seed';
import { detectLanguage, translate, translatePlural, type PluralKey, type TKey, type Vars } from '@/lib/i18n';
import { makeFormat, type Format } from '@/lib/i18n/format';

type Toast = { id: number; text: string; action?: { label: string; run: () => void } };

export type TFn = (key: TKey, vars?: Vars) => string;

type AppContext = {
  prefs: Preferences;
  lang: 'en' | 'fr';
  t: TFn;
  tp: (key: PluralKey, count: number, vars?: Vars) => string;
  f: Format;
  setPrefs: (patch: Partial<Preferences>) => Promise<void>;
  toast: (text: string, action?: Toast['action']) => void;
};

const Ctx = createContext<AppContext | null>(null);
let toastSeq = 0;

export function useApp() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp outside AppProvider');
  return ctx;
}

/** First launch: built-in exercises, preferences in the device language and the sample Leg Day workout. */
async function boot() {
  const s = store();
  await ensureBuiltIns();
  await refreshPlanNotes();
  if (!(await s.prefs.get('prefs'))) {
    const lang = detectLanguage();
    await s.transaction(async () => {
      await s.prefs.put(defaultPreferences(lang));
      await s.templates.put(legDayTemplate(translate(lang, 'template.legDayName'), translate(lang, 'template.legDayDescription')));
    });
  }
}

function applyTheme(theme: Preferences['theme']) {
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b0d10' : '#f6f7f8');
  try { localStorage.setItem('progress.theme', theme); } catch { /* storage unavailable */ }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [booted, setBooted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    boot().then(() => setBooted(true), (e) => { console.error(e); setFailed(true); });
  }, []);

  const prefs = useLiveQuery(() => (booted ? getPrefs() : undefined), [booted]);

  useEffect(() => {
    if (!prefs) return;
    applyTheme(prefs.theme);
    document.documentElement.lang = prefs.language;
    if (prefs.theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [prefs]);

  // Onboarding check happens once, when the app opens (later preference updates must not bounce the user back).
  const checkedOnboarding = useRef(false);
  useEffect(() => {
    if (!prefs || checkedOnboarding.current) return;
    checkedOnboarding.current = true;
    if (!prefs.onboarded && path !== '/onboarding') router.replace('/onboarding');
  }, [prefs, path, router]);

  const toast = useCallback((text: string, action?: Toast['action']) => {
    const id = ++toastSeq;
    setToasts((list) => [...list.slice(-2), { id, text, action }]);
    setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), action ? 6000 : 2800);
  }, []);

  const value = useMemo<AppContext | null>(() => {
    if (!prefs) return null;
    const lang = prefs.language;
    return {
      prefs,
      lang,
      t: (key, vars) => translate(lang, key, vars),
      tp: (key, count, vars) => translatePlural(lang, key, count, vars),
      f: makeFormat(lang, prefs),
      setPrefs: updatePrefs,
      toast,
    };
  }, [prefs, toast]);

  if (failed) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6 text-center">
        <p className="max-w-sm text-sm text-muted">
          Progress could not open its local database. Private browsing or blocked site storage can prevent this. /
          Progress n’a pas pu ouvrir sa base locale (navigation privée ou stockage bloqué ?).
        </p>
      </div>
    );
  }
  if (!value) return <div className="min-h-dvh" aria-busy="true" />;

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4 lg:bottom-6" aria-live="polite">
        {toasts.map((x) => (
          <div key={x.id} className="animate-rise pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-sm text-bg shadow-lg">
            <span>{x.text}</span>
            {x.action && (
              <button type="button" className="min-h-9 font-semibold text-accent" onClick={() => { x.action!.run(); setToasts((l) => l.filter((y) => y.id !== x.id)); }}>
                {x.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
