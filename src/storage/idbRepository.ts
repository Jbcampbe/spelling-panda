import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  DEFAULT_SETTINGS,
  type DeviceSettings,
  type Language,
  type Level,
  type LevelCycle,
  type Panda,
  type Profile,
  type WordProgress,
} from '../types';
import type { Repository } from './Repository';

interface PandaDB extends DBSchema {
  profiles: { key: string; value: Profile };
  pandas: { key: string; value: Panda; indexes: { profileId: string } };
  progress: {
    key: [string, string];
    value: WordProgress;
    indexes: { 'profileId-level': [string, string] };
  };
  /** v2: keyed by [profileId, lang, level]. v1 had no lang (English only). */
  cycles: { key: [string, string, string]; value: LevelCycle };
  settings: { key: string; value: DeviceSettings };
}

const SETTINGS_KEY = 'device';

/** IndexedDB-backed Repository (R-PRF-5/6). Multi-store writes are single transactions. */
export function createIdbRepository(dbName = 'panda-world'): Repository {
  let dbPromise: Promise<IDBPDatabase<PandaDB>> | undefined;
  const db = () =>
    (dbPromise ??= openDB<PandaDB>(dbName, 2, {
      async upgrade(d, oldVersion, _newVersion, tx) {
        if (oldVersion < 1) {
          d.createObjectStore('profiles', { keyPath: 'id' });
          const pandas = d.createObjectStore('pandas', { keyPath: 'id' });
          pandas.createIndex('profileId', 'profileId');
          const progress = d.createObjectStore('progress', { keyPath: ['profileId', 'wordId'] });
          progress.createIndex('profileId-level', ['profileId', 'level']);
          d.createObjectStore('settings');
        }
        // v2: cycles become per language. Existing (v1) cycles are English.
        let old: LevelCycle[] = [];
        if (oldVersion >= 1) {
          // The v1 store has the old key shape, so read it untyped.
          const v1 = tx.objectStore('cycles' as never) as unknown as { getAll(): Promise<LevelCycle[]> };
          old = await v1.getAll();
          d.deleteObjectStore('cycles');
        }
        const cycles = d.createObjectStore('cycles', { keyPath: ['profileId', 'lang', 'level'] });
        for (const c of old) await cycles.put({ ...c, lang: c.lang ?? 'en' });
      },
      blocked() {
        console.warn('Storage upgrade is waiting for another open tab of the app to close');
      },
      // Another tab (e.g. a newer version) needs to upgrade: let go so it isn't stuck waiting on us.
      blocking() {
        void dbPromise?.then((d) => d.close());
        dbPromise = undefined;
      },
      // The browser closed the connection (e.g. storage cleared): reopen on next use.
      terminated() {
        dbPromise = undefined;
      },
    }));

  return {
    async listProfiles() {
      const all = await (await db()).getAll('profiles');
      return all.sort((a, b) => a.createdAt - b.createdAt);
    },
    async createProfileWithStarter(profile, starter) {
      const tx = (await db()).transaction(['profiles', 'pandas'], 'readwrite');
      await Promise.all([tx.objectStore('profiles').put(profile), tx.objectStore('pandas').put(starter), tx.done]);
    },
    async deleteProfile(profileId) {
      const tx = (await db()).transaction(['profiles', 'pandas', 'progress', 'cycles'], 'readwrite');
      const ops: Promise<unknown>[] = [tx.objectStore('profiles').delete(profileId)];
      const pandaKeys = await tx.objectStore('pandas').index('profileId').getAllKeys(profileId);
      for (const k of pandaKeys) ops.push(tx.objectStore('pandas').delete(k));
      const range = IDBKeyRange.bound([profileId, ''], [profileId, '￿']);
      ops.push(tx.objectStore('progress').delete(range));
      ops.push(tx.objectStore('cycles').delete(IDBKeyRange.bound([profileId], [profileId, []])));
      ops.push(tx.done);
      await Promise.all(ops);
    },
    async saveWorld(profile, pandas) {
      const tx = (await db()).transaction(['profiles', 'pandas'], 'readwrite');
      await Promise.all([
        tx.objectStore('profiles').put(profile),
        ...pandas.map((p) => tx.objectStore('pandas').put(p)),
        tx.done,
      ]);
    },
    async listPandas(profileId) {
      const all = await (await db()).getAllFromIndex('pandas', 'profileId', profileId);
      return all.sort((a, b) => a.earnedAt - b.earnedAt);
    },
    async putPandas(pandas: Panda[]) {
      const tx = (await db()).transaction('pandas', 'readwrite');
      await Promise.all([...pandas.map((p) => tx.store.put(p)), tx.done]);
    },
    async listWordProgress(profileId: string, level: Level) {
      return (await db()).getAllFromIndex('progress', 'profileId-level', [profileId, level]);
    },
    async getLevelCycle(profileId: string, lang: Language, level: Level) {
      return (await (await db()).get('cycles', [profileId, lang, level])) ?? { profileId, lang, level, cycle: 1 };
    },
    async commitLesson({ progress, cycle, pandas }) {
      const tx = (await db()).transaction(['progress', 'cycles', 'pandas'], 'readwrite');
      const ops: Promise<unknown>[] = progress.map((p) => tx.objectStore('progress').put(p));
      if (cycle) ops.push(tx.objectStore('cycles').put(cycle));
      for (const p of pandas ?? []) ops.push(tx.objectStore('pandas').put(p));
      ops.push(tx.done);
      await Promise.all(ops);
    },
    async getSettings() {
      const s = await (await db()).get('settings', SETTINGS_KEY);
      return { ...DEFAULT_SETTINGS, ...s };
    },
    async putSettings(settings) {
      await (await db()).put('settings', settings, SETTINGS_KEY);
    },
  };
}
