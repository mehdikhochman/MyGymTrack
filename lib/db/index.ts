import { ProgressDB } from './schema';
import { createDexieStore, type DataStore } from './store';

// The app's single data store (IndexedDB in the browser). Tests inject their own with setStore().
let db: ProgressDB | undefined;
let current: DataStore | undefined;

export function getDB() {
  return (db ??= new ProgressDB());
}

export function store(): DataStore {
  return (current ??= createDexieStore(getDB()));
}

export function setStore(next: DataStore, nextDb?: ProgressDB) {
  current = next;
  if (nextDb) db = nextDb;
}

export const uid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();
