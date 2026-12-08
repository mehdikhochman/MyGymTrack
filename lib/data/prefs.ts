import { store } from '@/lib/db';
import { defaultPreferences } from '@/lib/db/defaults';
import type { Preferences } from '@/lib/db/types';

export async function getPrefs(): Promise<Preferences> {
  const p = await store().prefs.get('prefs');
  // Merge with defaults so preferences added in later versions get their default value.
  return { ...defaultPreferences(p?.language), ...(p ?? {}) };
}

export async function updatePrefs(patch: Partial<Preferences>) {
  const cur = await getPrefs();
  await store().prefs.put({ ...cur, ...patch, id: 'prefs' });
}
