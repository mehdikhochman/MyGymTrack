import type { Exercise, SessionExercise } from '@/lib/db/types';

export type Lang = 'en' | 'fr';

/** Built-in exercises show in the app language until the user renames them; custom ones keep their own name. */
export function exerciseName(ex: Pick<Exercise, 'name' | 'names' | 'renamed' | 'custom'>, lang: Lang) {
  if (ex.custom || ex.renamed || !ex.names) return ex.name;
  return ex.names[lang] || ex.name;
}

/** History shows the name saved in the session, except for untouched built-ins (localized). */
export function sessionExerciseName(snap: SessionExercise, live: Exercise | undefined, lang: Lang) {
  if (live && !live.custom && !live.renamed && live.names) return live.names[lang];
  return snap.name;
}
