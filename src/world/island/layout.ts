/**
 * Island layouts: terrain height field, outline, obstacle circles, decor placements and the
 * terrain's signature activity, in island-local space. Pure data + math so the behaviour module
 * and the renderers agree on the world. The home island is HOME_LAYOUT; islets are built in
 * terrains.ts. Islets are laid out with their bridge on the local -x side.
 */
import { ISLET_ANGLES } from '../archipelago/slots';
import { smoothstep } from '../random';
import type { IsletTerrain } from '../../types';

export const ISLAND_RADIUS = 6.2;
/** Thickness of the rounded grassy rim. */
export const RIM = 0.38;
/** How far pandas keep from the rim (island units). */
export const EDGE_MARGIN = 1.05;
export const PANDA_RADIUS = 0.36;
export const WATER_LEVEL = -0.13;

export type IslandKind = 'home' | IsletTerrain;

export interface Circle {
  x: number;
  z: number;
  r: number;
}

export interface Pond extends Circle {
  /** Depth of the bowl under the water. */
  depth: number;
  /** Height of the water surface. */
  level: number;
  /** Deep enough for pandas to swim in (else a shallow, walkable splash pool). */
  swim: boolean;
  /** Lily pads floating on it. */
  lilies: number;
}

export type TreeKind = 'green' | 'blossom' | 'mint' | 'pine';
export interface TreeSpot extends Circle {
  s: number;
  kind: TreeKind;
}
export interface BambooSpot extends Circle {
  stalks: number;
  seed: number;
}
export interface RockSpot extends Circle {
  h: number;
  seed: number;
}
export interface BushSpot extends Circle {
  seed: number;
  tint: 'green' | 'sage' | 'berry';
}
export interface MushroomSpot {
  x: number;
  z: number;
  s: number;
}

/** Grass colours: two base tones, a light highlight and the darker rim. */
export interface Palette {
  a: string;
  b: string;
  light: string;
  edge: string;
}

/** Extra ground paint (0..1 weights) at a point: sandy beach, pink petal carpet, dark moss. */
export interface Surface {
  sand?: number;
  petals?: number;
  moss?: number;
}

/** Terrain-specific activities pandas walk off to do on an islet. */
export type SignatureAct = 'swim' | 'summit' | 'splash' | 'petals' | 'dig' | 'bask' | 'bounce' | 'peek' | 'nap';

export interface LocalPoint {
  x: number;
  z: number;
}

/** A panda's outing in island-local space: walk the path, then do `act`. */
export interface LocalPlan {
  path: LocalPoint[];
  act: SignatureAct;
  /** Heading to face when the act starts (local; 0 faces +z). */
  face?: number;
  /** Act-specific point (local): the pond spot to dive to, the hill foot to roll to, the cap to bounce on (with its height). */
  aux?: { x: number; z: number; y: number };
}

export interface GiantMushroom {
  x: number;
  z: number;
  stemH: number;
  stemR: number;
  capR: number;
  cap: string;
  spots: string;
}

/** Kind-specific features the renderers draw. */
export interface Features {
  /** Hills: the summit pandas climb to, and the flag beside it. */
  peak?: { x: number; z: number };
  /** Waterfall: the rock cliff, where the falls leave it, and the stream to the rim. */
  falls?: {
    top: { x: number; y: number; z: number };
    pool: Pond;
    stream: LocalPoint[];
    /** Where the stream pours off the island (angle around the rim). */
    edgeAngle: number;
  };
  giants?: GiantMushroom[];
  logs?: { x: number; z: number; len: number; r: number; rot: number }[];
  reeds?: LocalPoint[];
  palms?: { x: number; z: number; lean: number; rot: number; s: number }[];
  shells?: { x: number; z: number; rot: number; kind: 'shell' | 'star'; color: string }[];
  castle?: { x: number; z: number };
  /** Blossom: where petals drift down from (tree crowns). */
  petalSources?: { x: number; y: number; z: number; r: number }[];
}

export interface IslandLayout {
  kind: IslandKind;
  edgeRadius(theta: number): number;
  /** Terrain height of the grassy top (island-local space). */
  heightAt(x: number, z: number): number;
  ponds: readonly Pond[];
  trees: readonly TreeSpot[];
  bamboo: readonly BambooSpot[];
  rocks: readonly RockSpot[];
  bushes: readonly BushSpot[];
  mushrooms: readonly MushroomSpot[];
  /** Everything pandas must walk around (swimming ponds are big obstacles). */
  obstacles: readonly Circle[];
  palette: Palette;
  surface?(x: number, z: number): Surface;
  grassCount: number;
  flowerCount: number;
  flowerColors: readonly string[];
  /** Earth strata colours from the grass lip down to the tip. */
  strata?: readonly string[];
  features: Features;
  /** The terrain's signature outing for a panda standing at (x, z), or null. */
  plan?(x: number, z: number, rand: () => number): LocalPlan | null;
}

// ---------------------------------------------------------------- shared helpers

/** Organic outline: radius multiplier as a function of angle (phase-shifted per island). */
export function makeEdge(seed: number): (theta: number) => number {
  const p = seed * 1.37;
  return (theta) =>
    ISLAND_RADIUS *
    (1 +
      0.055 * Math.sin(3 * theta + 1.1 + p) +
      0.035 * Math.sin(5 * theta + 2.3 + p * 2.1) +
      0.02 * Math.sin(8 * theta + 0.4 + p * 0.7));
}

/** Gentle rolling meadow. */
export function makeBase(seed: number): (x: number, z: number) => number {
  const p = seed * 0.91;
  return (x, z) => {
    const r2 = x * x + z * z;
    return (
      0.07 * Math.sin(0.62 * x + 0.4 + p) * Math.cos(0.55 * z - 0.3 + p) +
      0.045 * Math.sin(1.1 * x + 0.9 * z + 1.7 + p) +
      0.12 -
      0.004 * r2
    );
  };
}

/** Depth carved by the ponds at a point (0 away from them). */
export function pondCarve(ponds: readonly Pond[], x: number, z: number): number {
  let carve = 0;
  for (const p of ponds) {
    const d = Math.hypot(x - p.x, z - p.z);
    carve = Math.max(carve, (1 - smoothstep(p.r * 0.45, p.r * 1.12, d)) * p.depth);
  }
  return carve;
}

/** Obstacle circles for a layout's decor (swimming ponds count as one big obstacle each). */
export function obstaclesFor(l: Pick<IslandLayout, 'ponds' | 'trees' | 'bamboo' | 'rocks' | 'bushes'>, extra: Circle[] = []): Circle[] {
  return [
    ...l.ponds.filter((p) => p.swim).map((p) => ({ x: p.x, z: p.z, r: p.r * 1.02 })),
    ...l.trees.map((t) => ({ x: t.x, z: t.z, r: t.r })),
    ...l.bamboo.map((b) => ({ x: b.x, z: b.z, r: b.r })),
    ...l.rocks.map((r) => ({ x: r.x, z: r.z, r: r.r + 0.05 })),
    ...l.bushes.map((b) => ({ x: b.x, z: b.z, r: b.r })),
    ...extra,
  ];
}

/**
 * Rotate decor near the rim out of the way of bridges at `angles`, so every bridge head has a
 * clear path onto the island. `pad` is extra room the item needs beside the walkway.
 */
export function clearOfBridges<T extends { x: number; z: number; r?: number }>(
  items: readonly T[],
  angles: readonly number[],
  pad: number,
): T[] {
  return items.map((it) => {
    const r = Math.hypot(it.x, it.z);
    if (r < 3.2) return it;
    let a = Math.atan2(it.z, it.x);
    const need = (it.r ?? 0.15) + pad;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const b of angles) {
        let d = a - b;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        if (Math.abs(d) > Math.PI / 2) continue;
        if (Math.abs(r * Math.sin(d)) >= need) continue;
        const dir = d >= 0 ? 1 : -1;
        a = b + dir * Math.asin(Math.min(1, (need + 0.05) / r));
        moved = true;
      }
      if (!moved) break;
    }
    return { ...it, x: Math.cos(a) * r, z: Math.sin(a) * r };
  });
}

/** Room decor keeps from a bridge walkway (panda width + a little). */
export const BRIDGE_PAD = 1.0;

// ---------------------------------------------------------------- home island

const homeEdge = makeEdge(0);
const homeBase = makeBase(0);

export const POND: Pond = { x: 1.95, z: 1.45, r: 1.25, depth: 0.55, level: WATER_LEVEL, swim: true, lilies: 3 };

const HOME_TREES: TreeSpot[] = [
  { x: -3.55, z: -1.55, r: 0.55, s: 1.12, kind: 'green' },
  { x: -0.95, z: -4.05, r: 0.5, s: 0.95, kind: 'blossom' },
  { x: 3.65, z: -2.35, r: 0.5, s: 1.02, kind: 'mint' },
  { x: -3.85, z: 2.55, r: 0.45, s: 0.86, kind: 'blossom' },
];

const HOME_BAMBOO: BambooSpot[] = [
  { x: -2.05, z: -3.25, r: 0.55, stalks: 7, seed: 11 },
  { x: 4.35, z: 0.15, r: 0.5, stalks: 6, seed: 23 },
  { x: 1.45, z: -4.25, r: 0.5, stalks: 6, seed: 37 },
  { x: -4.7, z: 0.45, r: 0.5, stalks: 5, seed: 41 },
];

const HOME_ROCKS: RockSpot[] = [
  { x: 3.35, z: 2.95, r: 0.42, h: 0.32, seed: 1 },
  { x: 3.85, z: 2.55, r: 0.22, h: 0.18, seed: 2 },
  { x: 0.55, z: 2.75, r: 0.24, h: 0.16, seed: 3 },
  { x: -1.9, z: 3.75, r: 0.46, h: 0.34, seed: 4 },
  { x: 2.85, z: -0.55, r: 0.26, h: 0.2, seed: 5 },
  { x: -0.55, z: -2.35, r: 0.2, h: 0.14, seed: 6 },
  { x: -4.6, z: -2.75, r: 0.3, h: 0.24, seed: 7 },
];

const HOME_BUSHES: BushSpot[] = [
  { x: -0.25, z: 4.7, r: 0.5, seed: 1, tint: 'green' },
  { x: 4.75, z: 2.0, r: 0.42, seed: 2, tint: 'sage' },
  { x: -4.85, z: -1.0, r: 0.4, seed: 3, tint: 'berry' },
  { x: 2.45, z: -3.6, r: 0.38, seed: 4, tint: 'green' },
  { x: -2.85, z: 4.25, r: 0.36, seed: 5, tint: 'sage' },
  { x: 0.4, z: -4.95, r: 0.34, seed: 6, tint: 'sage' },
];

const HOME_MUSHROOMS: MushroomSpot[] = [
  { x: -3.0, z: -1.05, s: 1 },
  { x: -3.15, z: -0.8, s: 0.7 },
  { x: 3.1, z: -2.0, s: 0.85 },
  { x: -3.35, z: 2.95, s: 0.8 },
];

function buildHome(): IslandLayout {
  const ponds = [POND];
  const trees = clearOfBridges(HOME_TREES, ISLET_ANGLES, BRIDGE_PAD + 0.35);
  const bamboo = clearOfBridges(HOME_BAMBOO, ISLET_ANGLES, BRIDGE_PAD + 0.1);
  const rocks = clearOfBridges(HOME_ROCKS, ISLET_ANGLES, BRIDGE_PAD);
  const bushes = clearOfBridges(HOME_BUSHES, ISLET_ANGLES, BRIDGE_PAD);
  const mushrooms = clearOfBridges(HOME_MUSHROOMS, ISLET_ANGLES, 0.6);
  return {
    kind: 'home',
    edgeRadius: homeEdge,
    heightAt: (x, z) => homeBase(x, z) - pondCarve(ponds, x, z),
    ponds,
    trees,
    bamboo,
    rocks,
    bushes,
    mushrooms,
    obstacles: obstaclesFor({ ponds, trees, bamboo, rocks, bushes }),
    palette: { a: '#a6d98c', b: '#8fcb7e', light: '#bfe6a0', edge: '#86c078' },
    grassCount: 560,
    flowerCount: 190,
    flowerColors: ['#ffb3c7', '#f7a6b8', '#c9b5f2', '#ffe08f', '#ffffff', '#ffc8a2', '#b8d8ff'],
    features: {},
  };
}

export const HOME_LAYOUT: IslandLayout = buildHome();
