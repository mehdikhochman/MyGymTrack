import type { Equipment, Muscle, Preferences } from './types';

// Suggested starting weekly working-set ranges per muscle group (editable in Profile).
// Planning targets drawn from the hypertrophy literature (~10-20 weekly sets for trained lifters);
// smaller muscles that get indirect work start lower.
export const DEFAULT_MUSCLE_TARGETS: Record<Muscle, { min: number; max: number }> = {
  quads: { min: 10, max: 20 }, hamstrings: { min: 8, max: 16 }, glutes: { min: 6, max: 16 }, calves: { min: 6, max: 16 },
  chest: { min: 10, max: 20 }, back: { min: 10, max: 20 }, shoulders: { min: 8, max: 18 },
  biceps: { min: 6, max: 14 }, triceps: { min: 6, max: 14 }, core: { min: 4, max: 12 },
};

// Smallest sensible weight jump per equipment, in kg (editable).
export const DEFAULT_INCREMENTS: Record<Equipment, number> = {
  barbell: 2.5, dumbbell: 2, machine: 5, cable: 2.5, bodyweight: 2.5, kettlebell: 4, band: 0, smith: 2.5, other: 2.5,
};

export function defaultPreferences(language: 'en' | 'fr' = 'en'): Preferences {
  return {
    id: 'prefs',
    language,
    theme: 'system',
    weightUnit: 'kg',
    distanceUnit: language === 'en' && typeof navigator !== 'undefined' && navigator.language === 'en-US' ? 'mi' : 'km',
    lengthUnit: 'cm',
    restDefaultSec: 120,
    restAutoStart: true,
    sound: true,
    vibration: true,
    defaultSessionType: 'medium',
    weeklyTarget: 3,
    muscleTargets: { ...DEFAULT_MUSCLE_TARGETS },
    secondaryWeight: 0,
    suggestions: true,
    increments: { ...DEFAULT_INCREMENTS },
    recoveryReminders: true,
    backupReminderDays: 14,
    onboarded: false,
    dismissed: [],
  };
}
