'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarRange, Footprints } from 'lucide-react';
import { useApp } from '@/components/app/AppProvider';
import { Badge, Button, Card, ProgressBar, Sheet, Switch } from '@/components/ui';
import { BUILT_IN_EXERCISES, builtInId } from '@/lib/data/exercise-library';
import { exerciseName } from '@/lib/data/names';
import { activeProgram, nextBlock, startProgram, stopProgram, type Program } from '@/lib/data/programs';

/** Week counter and this week's effort rule for the plan being followed. */
export function ProgramStatus({ onOpen, compact }: { onOpen?: () => void; compact?: boolean }) {
  const { t, prefs, lang } = useApp();
  const [now] = useState(() => new Date());
  const active = activeProgram(prefs, now);
  if (!active) return null;
  const { program, week, total, phase, block } = active;
  return (
    <Card className="space-y-2">
      <div className="flex items-start gap-3">
        <CalendarRange className="mt-0.5 size-5 shrink-0 text-accent-text" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{program.name[lang]}{block === 2 && <span className="font-normal text-muted"> · {t('program.block2')}</span>}</p>
          <p className="num text-sm font-medium">{phase === 'done' ? t('program.weekOf', { week: total, total }) : t('program.weekOf', { week, total })}</p>
          <p className={phase === 'deload' || phase === 'done' ? 'text-sm font-medium text-warn' : 'text-sm text-muted'}>{t(`program.phase_${phase}`)}</p>
        </div>
      </div>
      {!compact && <ProgressBar value={Math.min(week, total)} max={total} label={t('program.weekOf', { week: Math.min(week, total), total })} />}
      {onOpen && <Button size="sm" variant="outline" className="w-full" onClick={onOpen}>{t('program.viewPlan')}</Button>}
    </Card>
  );
}

const names = new Map(BUILT_IN_EXERCISES.map((e) => [e.id, e]));

export function ProgramSheet({ program, open, onClose }: { program: Program; open: boolean; onClose: () => void }) {
  const { t, f, prefs, lang, toast } = useApp();
  const router = useRouter();
  const [schedule, setSchedule] = useState(true);
  const [increments, setIncrements] = useState(true);
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => new Date());
  const active = useMemo(() => {
    const a = activeProgram(prefs, now);
    return a?.program.id === program.id ? a : null;
  }, [prefs, now, program.id]);
  const block = active?.block ?? 1;
  const restLabel = (s: number) => (s < 60 ? `${s} s` : f.duration(s));

  const run = async (fn: () => Promise<void>, message: string, then?: () => void) => {
    setBusy(true);
    try { await fn(); toast(message); then?.(); } catch (e) { console.error(e); toast(t('common.error')); } finally { setBusy(false); }
  };

  return (
    <Sheet open={open} onClose={onClose} title={program.name[lang]} wide
      footer={active ? undefined : (
        <Button variant="primary" size="lg" className="w-full" disabled={busy}
          onClick={() => run(() => startProgram(program, lang, { schedule, increments }), t('program.started'), () => { onClose(); router.push('/'); })}>
          {t('program.start')}
        </Button>
      )}>
      <div className="space-y-5">
        <p className="text-sm text-muted">{program.summary[lang]}</p>

        {active && (
          <div className="space-y-3">
            <ProgramStatus />
            <div className="grid gap-2 sm:grid-cols-2">
              <Button variant={active.phase === 'done' || active.phase === 'deload' ? 'primary' : 'outline'} disabled={busy}
                onClick={() => run(() => nextBlock(program, lang, true), t('program.nextStarted'))}>{t('program.nextSwap')}</Button>
              <Button variant="outline" disabled={busy} onClick={() => run(() => nextBlock(program, lang, false), t('program.nextStarted'))}>{t('program.nextSame')}</Button>
            </div>
          </div>
        )}

        {program.blocks[block].map((day) => (
          <section key={day.key} className="space-y-2" aria-labelledby={`day-${day.key}`}>
            <h3 id={`day-${day.key}`} className="flex flex-wrap items-center gap-2 font-semibold">
              {f.weekdayLong(day.weekday)}<Badge>{t(`sessionType.${day.type}`)}</Badge>
            </h3>
            <ol className="divide-y divide-border rounded-2xl border border-border">
              {day.items.map((x, i) => {
                const ex = names.get(builtInId(x.ex));
                const reps = x.repMin === x.repMax ? `${x.repMin}` : `${x.repMin}–${x.repMax}`;
                return (
                  <li key={`${x.ex}-${i}`} className="space-y-0.5 px-3 py-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="font-medium">{ex ? exerciseName(ex, lang) : x.ex}</span>
                      <span className="num text-sm text-muted">{t('program.setsReps', { sets: x.sets, reps })} · {t('program.rest', { rest: restLabel(x.restSec) })}</span>
                    </div>
                    {x.notes && <p className="text-xs text-muted">{x.notes[lang]}</p>}
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
        <section className="space-y-2">
          <h3 className="flex items-center gap-2 font-semibold">{f.weekdayLong(program.run.weekday)}<Badge><Footprints className="size-3" />{t('program.run')}</Badge></h3>
          <p className="rounded-2xl border border-border px-3 py-2 text-sm text-muted">{program.run.notes[lang]}</p>
        </section>

        <section className="space-y-2">
          <h3 className="font-semibold">{t('program.rules')}</h3>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
            <li>{t('program.ruleProgress')}</li><li>{t('program.ruleEffort')}</li><li>{t('program.ruleDeload')}</li><li>{t('program.ruleSwaps')}</li>
          </ul>
          <h3 className="pt-2 font-semibold">{t('program.outside')}</h3>
          <p className="text-sm text-muted">{t('program.outsideText')}</p>
        </section>

        {active ? (
          <Button variant="ghost" className="w-full text-danger" disabled={busy} onClick={() => run(stopProgram, t('program.stopped'), onClose)}>{t('program.stop')}</Button>
        ) : (
          <Card className="space-y-2 bg-surface-2">
            <Switch checked={schedule} onChange={setSchedule} label={t('program.optSchedule')} description={t('program.optScheduleHint')} />
            <Switch checked={increments} onChange={setIncrements} label={t('program.optIncrements')} description={t('program.optIncrementsHint')} />
          </Card>
        )}
      </div>
    </Sheet>
  );
}
