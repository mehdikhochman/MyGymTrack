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

/** Prefix of `dismissed` entries that turn progression suggestions off for one exercise. */
export const NO_SUGGEST = 'nosugg:';

/** Remembers a dismissed item (insight, reminder, suggestion). Oldest one-off entries are dropped past the limit. */
export async function addDismissed(key: string) {
  const cur = await getPrefs();
  if (cur.dismissed.includes(key)) return;
  let list = [...cur.dismissed, key];
  while (list.length > 500) {
    const i = list.findIndex((d) => !d.startsWith(NO_SUGGEST));
    list = list.filter((_, j) => j !== (i === -1 ? 0 : i));
  }
  await updatePrefs({ dismissed: list });
}
