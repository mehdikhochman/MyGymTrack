import type { Preferences } from '@/lib/db/types';
import {
  cmToUnit, displayWeight, formatDuration, kgToUnit, kmToUnit, paceToUnit, roundTo, speedToUnit,
} from '@/lib/domain/units';

// Locale-aware formatting of numbers, dates and measurements (display only; storage stays canonical).

export function makeFormat(lang: 'en' | 'fr', prefs: Pick<Preferences, 'weightUnit' | 'distanceUnit' | 'lengthUnit'>) {
  const locale = lang === 'fr' ? 'fr-FR' : 'en-GB';
  const nf = (max: number, min = 0) => new Intl.NumberFormat(locale, { maximumFractionDigits: max, minimumFractionDigits: min });
  const num = (n: number, max = 1) => nf(max).format(n);
  const date = (iso: string | Date, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
    new Intl.DateTimeFormat(locale, opts).format(typeof iso === 'string' ? new Date(iso) : iso);
  const pacePerUnit = prefs.distanceUnit === 'km' ? '/km' : '/mi';
  return {
    locale,
    num,
    int: (n: number) => nf(0).format(Math.round(n)),
    date,
    dateLong: (iso: string | Date) => date(iso, { weekday: 'long', day: 'numeric', month: 'long' }),
    dateYear: (iso: string | Date) => date(iso, { day: 'numeric', month: 'short', year: 'numeric' }),
    time: (iso: string | Date) => date(iso, { hour: '2-digit', minute: '2-digit' }),
    weekdayShort: (i: number) => date(new Date(2024, 0, 1 + i), { weekday: 'short' }), // 2024-01-01 was a Monday
    weekdayLong: (i: number) => date(new Date(2024, 0, 1 + i), { weekday: 'long' }),
    /** Weight value in the user's unit (number only). */
    weightValue: (kg: number) => displayWeight(kg, prefs.weightUnit),
    weight: (kg: number) => `${nf(prefs.weightUnit === 'kg' ? 2 : 1).format(displayWeight(kg, prefs.weightUnit))} ${prefs.weightUnit}`,
    weightUnit: prefs.weightUnit,
    /** Large totals such as volume: no decimals. */
    bigWeight: (kg: number) => `${nf(0).format(kgToUnit(kg, prefs.weightUnit))} ${prefs.weightUnit}`,
    distance: (km: number) => `${nf(2).format(roundTo(kmToUnit(km, prefs.distanceUnit), 2))} ${prefs.distanceUnit}`,
    distanceValue: (km: number) => roundTo(kmToUnit(km, prefs.distanceUnit), 2),
    distanceUnit: prefs.distanceUnit,
    pace: (secPerKm: number | null) => (secPerKm === null ? '—' : `${formatDuration(paceToUnit(secPerKm, prefs.distanceUnit))} ${pacePerUnit}`),
    speed: (kmh: number | null) => (kmh === null ? '—' : `${nf(1).format(speedToUnit(kmh, prefs.distanceUnit))} ${prefs.distanceUnit === 'km' ? 'km/h' : 'mph'}`),
    length: (cm: number) => `${nf(1).format(roundTo(cmToUnit(cm, prefs.lengthUnit), 1))} ${prefs.lengthUnit}`,
    lengthValue: (cm: number) => roundTo(cmToUnit(cm, prefs.lengthUnit), 1),
    lengthUnit: prefs.lengthUnit,
    duration: formatDuration,
    minutes: (sec: number) => `${nf(0).format(Math.round(sec / 60))} min`,
  };
}

export type Format = ReturnType<typeof makeFormat>;
