'use client';

import { useEffect, useRef } from 'react';
import { Pause, Play, SkipForward } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Button } from '@/components/ui';
import { clearRest, useRest } from './rest';

let audio: AudioContext | undefined;
/** Browsers only allow sound after a user gesture: call from the tap that completes a set. */
export function unlockAudio() {
  try { audio ??= new AudioContext(); void audio.resume(); } catch { /* no audio */ }
}

function beep() {
  if (!audio) return;
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.frequency.value = 880;
  g.gain.setValueAtTime(0.25, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.5);
  o.connect(g).connect(audio.destination);
  o.start();
  o.stop(audio.currentTime + 0.5);
}

/**
 * Floating rest countdown. Alerts (sound / vibration, if enabled and supported) when it reaches zero
 * while the app is open. Background alarms are not promised: browsers may suspend pages in the background.
 */
export function RestTimer({ sessionId }: { sessionId: string }) {
  const { t, prefs, f } = useApp();
  const rest = useRest(sessionId);
  const wasRunning = useRef(false);

  useEffect(() => {
    if (rest.running) wasRunning.current = true;
    if (wasRunning.current && !rest.running && !rest.paused && rest.left === 0) {
      wasRunning.current = false;
      if (prefs.sound) beep();
      if (prefs.vibration) navigator.vibrate?.([200, 100, 200]);
      clearRest();
    }
  }, [rest.running, rest.paused, rest.left, prefs.sound, prefs.vibration]);

  if (!rest.active) return null;
  const pct = rest.total ? (rest.left / rest.total) * 100 : 0;
  return (
    <div className="pb-safe fixed inset-x-0 bottom-0 z-40 px-3 pb-3 lg:left-0">
      <div className="relative mx-auto max-w-2xl overflow-hidden rounded-2xl bg-ink text-bg shadow-2xl" role="timer" aria-label={t('rest.title')}>
        <div className="absolute inset-y-0 left-0 bg-accent/25 transition-[width] duration-200" style={{ width: `${pct}%` }} aria-hidden="true" />
        <div className="relative flex items-center gap-0.5 p-2 pl-3 sm:gap-2 sm:pl-4">
          <div className="mr-auto shrink-0">
            <div className="text-xs opacity-70">{t('rest.title')}</div>
            <div className="num text-2xl font-bold" aria-live="off">{f.duration(rest.left)}</div>
          </div>
          <Button size="sm" variant="ghost" className="px-2 text-bg hover:bg-white/10 sm:px-3" onClick={() => rest.extend(15)}>{t('rest.add15')}</Button>
          <Button size="sm" variant="ghost" className="px-2 text-bg hover:bg-white/10 sm:px-3" onClick={() => rest.extend(30)}>{t('rest.add30')}</Button>
          <Button size="icon" variant="ghost" className="text-bg hover:bg-white/10" aria-label={rest.paused ? t('rest.resume') : t('rest.pause')} onClick={rest.paused ? rest.resume : rest.pause}>
            {rest.paused ? <Play className="size-5" /> : <Pause className="size-5" />}
          </Button>
          <Button size="icon" variant="ghost" className="text-bg hover:bg-white/10" aria-label={t('rest.skip')} onClick={rest.skip}><SkipForward className="size-5" /></Button>
        </div>
      </div>
    </div>
  );
}
