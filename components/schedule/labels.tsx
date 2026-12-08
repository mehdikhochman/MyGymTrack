import { Bike, BedDouble, Dumbbell, Footprints } from 'lucide-react';
import type { TFn } from '@/components/app/AppProvider';
import type { ScheduleEntry, WorkoutTemplate } from '@/lib/db/types';

export function entryLabel(e: ScheduleEntry, templates: WorkoutTemplate[] | undefined, t: TFn) {
  if (e.kind === 'rest') return t('schedule.rest');
  if (e.kind === 'cardio') return t(`cardio.${e.activity ?? 'run'}`);
  return templates?.find((x) => x.id === e.templateId)?.name ?? t('schedule.anyWorkout');
}

export const EntryIcon = ({ e, className = 'size-5' }: { e: ScheduleEntry; className?: string }) =>
  e.kind === 'rest' ? <BedDouble className={className} aria-hidden="true" />
    : e.kind === 'cardio' ? (e.activity === 'ride' ? <Bike className={className} aria-hidden="true" /> : <Footprints className={className} aria-hidden="true" />)
      : <Dumbbell className={className} aria-hidden="true" />;

