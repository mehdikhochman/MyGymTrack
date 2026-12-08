'use client';

import { useCallback, useEffect, useState } from 'react';

// Rest timer state lives in localStorage as timestamps, so it survives tab switches, a locked phone
// and page reloads: remaining time is always recomputed from the clock, never counted down in memory.

export type RestState = { endsAt: number | null; pausedLeft: number | null; total: number; sessionId: string };
const KEY = 'progress.rest';
const EVENT = 'progress-rest';

function read(): RestState | null {
  try { const v = localStorage.getItem(KEY); return v ? (JSON.parse(v) as RestState) : null; } catch { return null; }
}
function write(v: RestState | null) {
  try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVENT));
}

export function startRest(sessionId: string, seconds: number) {
  if (seconds <= 0) return write(null);
  write({ endsAt: Date.now() + seconds * 1000, pausedLeft: null, total: seconds, sessionId });
}
export const clearRest = () => write(null);

export function useRest(sessionId: string) {
  const [state, setState] = useState<RestState | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const sync = () => { setState(read()); setNow(Date.now()); };
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    document.addEventListener('visibilitychange', sync);
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
      document.removeEventListener('visibilitychange', sync);
      clearInterval(id);
    };
  }, []);

  const mine = state && state.sessionId === sessionId ? state : null;
  const left = !mine ? 0 : mine.pausedLeft !== null ? mine.pausedLeft : Math.max(0, Math.ceil(((mine.endsAt ?? 0) - now) / 1000));
  const running = !!mine && mine.pausedLeft === null && left > 0;

  const pause = useCallback(() => { const s = read(); if (s?.endsAt) write({ ...s, pausedLeft: Math.max(0, Math.ceil((s.endsAt - Date.now()) / 1000)), endsAt: null }); }, []);
  const resume = useCallback(() => { const s = read(); if (s?.pausedLeft !== null && s) write({ ...s, endsAt: Date.now() + (s.pausedLeft ?? 0) * 1000, pausedLeft: null }); }, []);
  const extend = useCallback((sec: number) => {
    const s = read();
    if (!s) return;
    if (s.pausedLeft !== null) write({ ...s, pausedLeft: s.pausedLeft + sec, total: s.total + sec });
    else write({ ...s, endsAt: (s.endsAt ?? Date.now()) + sec * 1000, total: s.total + sec });
  }, []);

  return { active: !!mine && (left > 0 || mine.pausedLeft !== null), left, total: mine?.total ?? 0, running, paused: mine?.pausedLeft !== null && !!mine, pause, resume, extend, skip: clearRest };
}
