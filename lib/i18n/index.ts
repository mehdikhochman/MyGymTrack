import { en } from './en';
import { fr } from './fr';
import type { Dict, PluralKey, TKey } from './types';

export const DICTS: Record<'en' | 'fr', Dict> = { en, fr };

export type Vars = Record<string, string | number>;

export function translate(lang: 'en' | 'fr', key: TKey, vars?: Vars): string {
  let node: unknown = DICTS[lang];
  for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part];
  let out = typeof node === 'string' ? node : key;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
}

/** Plural form chosen with Intl.PluralRules; {count} is filled in. */
export function translatePlural(lang: 'en' | 'fr', key: PluralKey, count: number, vars?: Vars): string {
  const form = new Intl.PluralRules(lang).select(count) === 'one' ? 'one' : 'other';
  return translate(lang, `${key}_${form}` as TKey, { count, ...vars });
}

/** Language of the device on first launch (French if the browser prefers it, else English). */
export function detectLanguage(): 'en' | 'fr' {
  if (typeof navigator === 'undefined') return 'en';
  return (navigator.languages ?? [navigator.language]).some((l) => l?.toLowerCase().startsWith('fr')) ? 'fr' : 'en';
}

export type { TKey, PluralKey, Dict };
