import { useCallback, useEffect, useRef, useState } from 'react';
import { sfx } from '../audio/sfxEngine';
import { applyResults } from '../game/progress';
import { capacityFor, completesWorld, migrateWorld, placeNewPanda, togglePanda } from '../game/island';
import { normaliseName } from '../game/names';
import { rewardFor, scoreLesson, type LessonScore } from '../game/scoring';
import { createSpeechProvider, type AppSpeechProvider } from '../speech';
import { createIdbRepository } from '../storage/idbRepository';
import { createMemoryRepository } from '../storage/memoryRepository';
import { requestPersistentStorage } from '../storage/persist';
import type { Repository } from '../storage/Repository';
import {
  DEFAULT_SETTINGS,
  type DeviceSettings,
  type Language,
  type Level,
  type Panda,
  type PandaColor,
  type Profile,
  type Reward,
  type WordEntry,
  type WordResult,
} from '../types';
import type { WorldShow } from '../world/types';
import { newId } from './util';

export interface LessonSetup {
  lang: Language;
  level: Level;
  words: WordEntry[];
  /** Cycle the lesson was built in (may be greater than prevCycle, R-SEL-6). */
  cycle: number;
  prevCycle: number;
}

export type Screen =
  | { name: 'loading' }
  | { name: 'profilePicker' }
  | { name: 'createProfile' }
  | { name: 'home' }
  | { name: 'languagePicker' }
  | { name: 'levelPicker'; lang: Language }
  | { name: 'lesson'; setup: LessonSetup }
  | { name: 'results'; lang: Language; level: Level; score: LessonScore; reward: Reward }
  | { name: 'newPandaColor'; sparkly: boolean }
  | { name: 'newPandaName'; color: PandaColor; sparkly: boolean }
  | { name: 'pandaBook' }
  | { name: 'parent' };

function applySettings(s: DeviceSettings, speech: AppSpeechProvider) {
  sfx.setSfxEnabled(s.sfxEnabled);
  sfx.setAmbientEnabled(s.ambientEnabled);
  speech.setVoiceURI(s.voiceURI);
}

export type ToggleOutcome = 'on' | 'off' | 'full';

/**
 * Launch-time storage guard. WebKit can leave the first IndexedDB open of a page load hanging
 * forever (the app sat on the loading panda until a manual refresh), and opens can fail
 * transiently. Each attempt gets a fresh connection; if none answers, reload once, and only then
 * fall back to memory (which shows no profiles and saves nothing).
 */
const BOOT_TIMEOUT_MS = 2500;
const BOOT_ATTEMPTS = 3;
const BOOT_RELOAD_KEY = 'panda-boot-reloaded';

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = window.setTimeout(() => reject(new Error(`Storage did not answer within ${ms} ms`)), ms);
    p.then(
      (v) => {
        window.clearTimeout(t);
        resolve(v);
      },
      (e: unknown) => {
        window.clearTimeout(t);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });
}

function reloadOnce(): boolean {
  try {
    if (sessionStorage.getItem(BOOT_RELOAD_KEY)) return false;
    sessionStorage.setItem(BOOT_RELOAD_KEY, '1');
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

export function useApp() {
  const [repo, setRepo] = useState<Repository>(() => createIdbRepository());
  const [speech] = useState<AppSpeechProvider>(() => createSpeechProvider());
  const [settings, setSettings] = useState<DeviceSettings>(DEFAULT_SETTINGS);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [pandas, setPandas] = useState<Panda[]>([]);
  const [screen, setScreen] = useState<Screen>({ name: 'loading' });
  const [show, setShow] = useState<WorldShow | null>(null);
  const ambientBeforeMute = useRef(false);

  const islets = profile?.islets ?? [];
  /** Pandas the world holds right now (home island plus unlocked islets). */
  const cap = capacityFor(islets.length);

  // Boot: persistent storage (R-PLT-7), settings, profiles.
  useEffect(() => {
    let alive = true;
    void requestPersistentStorage();
    void (async () => {
      let r = repo;
      let s: DeviceSettings = DEFAULT_SETTINGS;
      let list: Profile[] = [];
      let ok = false;
      for (let attempt = 0; attempt < BOOT_ATTEMPTS && !ok; attempt++) {
        if (attempt > 0) r = createIdbRepository();
        try {
          [s, list] = await withTimeout(Promise.all([r.getSettings(), r.listProfiles()]), BOOT_TIMEOUT_MS);
          ok = true;
        } catch (err) {
          console.warn(`Storage attempt ${attempt + 1} of ${BOOT_ATTEMPTS} failed`, err);
        }
        if (!alive) return;
      }
      if (ok) {
        if (r !== repo) setRepo(r);
        try {
          sessionStorage.removeItem(BOOT_RELOAD_KEY);
        } catch {
          // sessionStorage unavailable: nothing to clear.
        }
      } else {
        if (reloadOnce()) return;
        console.warn('Storage unavailable, using memory only');
        r = createMemoryRepository();
        setRepo(r);
      }
      applySettings(s, speech);
      setSettings(s);
      setProfiles(list);
      setScreen({ name: 'profilePicker' });
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- boot once
  }, []);

  // Duck ambient audio while speaking (R-SND-2).
  useEffect(() => speech.onSpeakingChange((s) => sfx.setDucked(s)), [speech]);

  // First gesture unlocks audio (iOS / autoplay rules).
  useEffect(() => {
    const unlock = () => sfx.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  const go = useCallback((s: Screen) => setScreen(s), []);

  const replaceProfile = (p: Profile) => {
    setProfile(p);
    setProfiles((l) => l.map((x) => (x.id === p.id ? p : x)));
  };

  const selectProfile = async (p: Profile) => {
    let list = await repo.listPandas(p.id);
    let next = p;
    let welcome: WorldShow | null = null;
    if (!p.islets) {
      // Saved before the world could grow: unlock the islets its pandas need and bring
      // pandas back from the Book, with a one-time welcome-back sequence.
      const now = Date.now();
      const m = migrateWorld(list, now);
      const onIsland = list.filter((x) => x.onIsland).length + m.returned.length;
      const complete = completesWorld(onIsland, m.islets.length, false);
      next = { ...p, islets: m.islets, ...(complete ? { worldCompleteAt: now } : {}) };
      try {
        await repo.saveWorld(next, m.returned);
        const back = new Map(m.returned.map((r) => [r.id, r]));
        list = list.map((x) => back.get(x.id) ?? x);
        if (m.islets.length > 0 || m.returned.length > 0) {
          welcome = {
            key: `welcome-${now}`,
            rise: m.islets.map((_, i) => i),
            returning: m.returned.map((r) => r.id),
            complete,
          };
        }
      } catch (err) {
        console.error('Could not grow the world', err);
        next = p;
      }
    }
    replaceProfile(next);
    setPandas(list);
    setShow(welcome);
    setScreen({ name: 'home' });
  };

  const switchProfile = () => {
    speech.cancel();
    setProfile(null);
    setPandas([]);
    setShow(null);
    setScreen({ name: 'profilePicker' });
  };

  const createProfile = async (name: string, color: PandaColor, pandaName: string) => {
    const now = Date.now();
    const pandaId = newId();
    const p: Profile = {
      id: newId(),
      name: normaliseName(name),
      avatarPandaId: pandaId,
      createdAt: now,
      islets: [],
    };
    const starter: Panda = {
      id: pandaId,
      profileId: p.id,
      name: normaliseName(pandaName),
      color,
      earnedAt: now,
      onIsland: true,
      isStarter: true,
      islandSince: now,
    };
    await repo.createProfileWithStarter(p, starter);
    setProfiles((l) => [...l, p]);
    setProfile(p);
    setPandas([starter]);
    setShow(null);
    setScreen({ name: 'home' });
  };

  const deleteProfile = async (id: string) => {
    await repo.deleteProfile(id);
    setProfiles((l) => l.filter((p) => p.id !== id));
    setProfile(null);
    setPandas([]);
    setScreen({ name: 'profilePicker' });
  };

  const mergePandas = (rows: Panda[]) =>
    setPandas((cur) => {
      const m = new Map(cur.map((p) => [p.id, p]));
      for (const r of rows) m.set(r.id, r);
      return [...m.values()].sort((a, b) => a.earnedAt - b.earnedAt);
    });

  const commitResults = async (setup: LessonSetup, results: WordResult[]) => {
    if (!profile || results.length === 0) return;
    try {
      const existing = await repo.listWordProgress(profile.id, setup.level);
      const progress = applyResults({
        existing,
        results,
        profileId: profile.id,
        level: setup.level,
        cycle: setup.cycle,
        now: Date.now(),
      });
      await repo.commitLesson({
        progress,
        cycle:
          setup.cycle !== setup.prevCycle
            ? { profileId: profile.id, lang: setup.lang, level: setup.level, cycle: setup.cycle }
            : undefined,
      });
    } catch (err) {
      console.error('Could not save lesson', err);
    }
  };

  const finishLesson = async (setup: LessonSetup, results: WordResult[]) => {
    const score = scoreLesson(results);
    await commitResults(setup, results);
    setScreen({
      name: 'results',
      lang: setup.lang,
      level: setup.level,
      score,
      reward: rewardFor(score.correct, score.total),
    });
  };

  /** R-LSN-13: leave early — answered words are recorded, no reward. */
  const leaveLesson = async (setup: LessonSetup, results: WordResult[]) => {
    speech.cancel();
    await commitResults(setup, results);
    setScreen({ name: 'home' });
  };

  const afterResults = (reward: Reward) => {
    if (reward.kind === 'sparkly' || reward.kind === 'panda') {
      setScreen({ name: 'newPandaColor', sparkly: reward.kind === 'sparkly' });
    } else setScreen({ name: 'home' });
  };

  const createEarnedPanda = async (color: PandaColor, name: string, sparkly: boolean) => {
    if (!profile) return;
    const now = Date.now();
    const panda: Panda = {
      id: newId(),
      profileId: profile.id,
      name: normaliseName(name),
      color,
      earnedAt: now,
      onIsland: true,
      isStarter: false,
      islandSince: now,
      ...(sparkly ? { sparkly: true } : {}),
    };
    const { rows, newIslet, evicted } = placeNewPanda(pandas, panda, islets, now);
    const grown = newIslet ? [...islets, newIslet] : islets;
    const onIsland = pandas.filter((p) => p.onIsland).length + 1 - evicted.length;
    const complete = completesWorld(onIsland, grown.length, !!profile.worldCompleteAt);
    if (newIslet || complete) {
      const next: Profile = { ...profile, islets: grown, ...(complete ? { worldCompleteAt: now } : {}) };
      await repo.saveWorld(next, rows);
      replaceProfile(next);
    } else {
      await repo.putPandas(rows);
    }
    mergePandas(rows);
    setShow({
      key: `arrival-${panda.id}`,
      rise: newIslet ? [grown.length - 1] : undefined,
      arrivalPandaId: panda.id,
      arrivalIslet: newIslet ? grown.length - 1 : undefined,
      evicted,
      complete,
    });
    setScreen({ name: 'home' });
  };

  const toggleIsland = async (id: string): Promise<ToggleOutcome> => {
    if (!profile) return 'off';
    const res = togglePanda(pandas, id, cap, Date.now());
    if (!res.ok) return 'full';
    if (res.changed.length === 0) return 'off';
    const added = res.changed[0].onIsland;
    const onIsland = pandas.filter((p) => p.onIsland).length + (added ? 1 : -1);
    if (added && completesWorld(onIsland, islets.length, !!profile.worldCompleteAt)) {
      const next: Profile = { ...profile, worldCompleteAt: Date.now() };
      await repo.saveWorld(next, res.changed);
      replaceProfile(next);
      setShow({ key: `complete-${next.worldCompleteAt}`, complete: true });
    } else {
      await repo.putPandas(res.changed);
    }
    mergePandas(res.changed);
    return added ? 'on' : 'off';
  };

  const updateSettings = (patch: Partial<DeviceSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    applySettings(next, speech);
    void repo.putSettings(next).catch((err) => console.error('Could not save settings', err));
  };

  const toggleMute = () => {
    const muted = !settings.sfxEnabled && !settings.ambientEnabled;
    if (muted) updateSettings({ sfxEnabled: true, ambientEnabled: ambientBeforeMute.current });
    else {
      ambientBeforeMute.current = settings.ambientEnabled;
      updateSettings({ sfxEnabled: false, ambientEnabled: false });
    }
  };

  return {
    repo,
    speech,
    settings,
    profiles,
    profile,
    pandas,
    screen,
    show,
    islets,
    cap,
    go,
    clearShow: () => setShow(null),
    selectProfile,
    switchProfile,
    createProfile,
    deleteProfile,
    finishLesson,
    leaveLesson,
    afterResults,
    createEarnedPanda,
    toggleIsland,
    updateSettings,
    toggleMute,
  };
}

export type AppApi = ReturnType<typeof useApp>;
