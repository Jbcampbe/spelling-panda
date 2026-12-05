import { ISLET_TERRAINS, type IsletTerrain, type Panda } from '../types';

/** Pandas the home island holds. */
export const HOME_CAP = 12;
/** Pandas each islet adds. */
export const ISLET_CAP = 8;
/** Islets in the ring around the home island. */
export const MAX_ISLETS = ISLET_TERRAINS.length;
/** Pandas the whole world holds once every islet is unlocked. */
export const WORLD_CAP = HOME_CAP + MAX_ISLETS * ISLET_CAP;

/** Pandas the world holds with `islets` islets unlocked. The same on every device. */
export function capacityFor(islets: number): number {
  return HOME_CAP + Math.max(0, Math.min(MAX_ISLETS, islets)) * ISLET_CAP;
}

const since = (p: Panda): number => p.islandSince ?? p.earnedAt;

/** A random terrain that is not in the world yet (each terrain appears once). */
export function nextTerrain(have: readonly IsletTerrain[], random: () => number = Math.random): IsletTerrain | null {
  const left = ISLET_TERRAINS.filter((t) => !have.includes(t));
  if (left.length === 0) return null;
  return left[Math.min(left.length - 1, Math.floor(random() * left.length))];
}

export interface Placement {
  /** Panda rows to write: the new panda first, then any panda sent back to the Book. */
  rows: Panda[];
  /** The islet unlocked to make room, if the world grew. */
  newIslet: IsletTerrain | null;
  /** Ids of pandas sent back to the Book. */
  evicted: string[];
}

/**
 * A new panda always arrives in the world. When the world is full, a new islet is unlocked to
 * make room; only once every islet is unlocked does the panda that has been out longest return
 * to the Book.
 */
export function placeNewPanda(
  pandas: readonly Panda[],
  newPanda: Panda,
  islets: readonly IsletTerrain[],
  now: number,
  random: () => number = Math.random,
): Placement {
  const placed: Panda = { ...newPanda, onIsland: true, islandSince: now };
  const rows: Panda[] = [placed];
  const onIsland = pandas.filter((p) => p.onIsland && p.id !== newPanda.id);
  let newIslet: IsletTerrain | null = null;
  let cap = capacityFor(islets.length);
  if (onIsland.length + 1 > cap) {
    newIslet = nextTerrain(islets, random);
    if (newIslet) cap = capacityFor(islets.length + 1);
  }
  let excess = onIsland.length + 1 - cap;
  const oldestFirst = [...onIsland].sort((a, b) => since(a) - since(b));
  const evicted: string[] = [];
  for (const p of oldestFirst) {
    if (excess <= 0) break;
    rows.push({ ...p, onIsland: false });
    evicted.push(p.id);
    excess--;
  }
  return { rows, newIslet, evicted };
}

export type ToggleResult = { ok: true; changed: Panda[] } | { ok: false; reason: 'full' };

/** Toggle a panda between the world and the Book; refuses to add when the world is full. */
export function togglePanda(
  pandas: readonly Panda[],
  id: string,
  cap: number,
  now: number,
): ToggleResult {
  const p = pandas.find((x) => x.id === id);
  if (!p) return { ok: true, changed: [] };
  if (p.onIsland) return { ok: true, changed: [{ ...p, onIsland: false }] };
  const count = pandas.filter((x) => x.onIsland).length;
  if (count >= cap) return { ok: false, reason: 'full' };
  return { ok: true, changed: [{ ...p, onIsland: true, islandSince: now }] };
}

/** True the first time every islet is unlocked and the world is full. */
export function completesWorld(onIsland: number, islets: number, alreadyComplete: boolean): boolean {
  return !alreadyComplete && islets >= MAX_ISLETS && onIsland >= WORLD_CAP;
}

export interface Migration {
  islets: IsletTerrain[];
  /** Pandas brought back from the Book (rows to write, already marked onIsland). */
  returned: Panda[];
}

/**
 * Profiles from before the world could grow: unlock as many islets as the pandas earned so far
 * need, and bring pandas back from the Book (newest first) until the world is full.
 */
export function migrateWorld(pandas: readonly Panda[], now: number, random: () => number = Math.random): Migration {
  const need = Math.ceil(Math.max(0, pandas.length - HOME_CAP) / ISLET_CAP);
  const islets: IsletTerrain[] = [];
  for (let i = 0; i < Math.min(MAX_ISLETS, need); i++) {
    const t = nextTerrain(islets, random);
    if (t) islets.push(t);
  }
  let room = capacityFor(islets.length) - pandas.filter((p) => p.onIsland).length;
  const returned: Panda[] = [];
  const inBook = pandas.filter((p) => !p.onIsland).sort((a, b) => b.earnedAt - a.earnedAt);
  for (const p of inBook) {
    if (room <= 0) break;
    // Staggered so "longest in the world" stays well defined.
    returned.push({ ...p, onIsland: true, islandSince: now - returned.length });
    room--;
  }
  return { islets, returned };
}

/** Pandas in the world, most recently placed first (at most `cap`). */
export function islandPandas(pandas: readonly Panda[], cap: number): Panda[] {
  return pandas
    .filter((p) => p.onIsland)
    .sort((a, b) => since(b) - since(a))
    .slice(0, Math.max(0, cap));
}
