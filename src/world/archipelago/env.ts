/**
 * The whole world as panda brains see it: the home island, the islets that have joined it and
 * the bridges between them, in world space (the herd's space). Islands are laid out in their
 * own local space (layout.ts / terrains.ts) and placed here by translation + rotation.
 */
import type { IsletTerrain } from '../../types';
import { EDGE_MARGIN, HOME_LAYOUT, PANDA_RADIUS, RIM, type IslandLayout, type LocalPlan, type Pond } from '../island/layout';
import { isletLayout } from '../island/terrains';
import type { Environment, Plan, Waypoint } from '../panda/behaviour';
import { BRIDGE_HALF_WIDTH, BRIDGE_WALK_HALF, isletPlacement } from './slots';

export interface PlacedIsland {
  /** -1 for the home island, else the islet index. */
  index: number;
  layout: IslandLayout;
  x: number;
  z: number;
  /** Rotation: local +x points along this world angle. */
  angle: number;
  cos: number;
  sin: number;
  /** Walkable (an islet still rising is not). */
  solid: boolean;
}

export interface Bridge {
  islet: number;
  /** Deck ends at the grassy lip of each island (world). */
  ax: number;
  az: number;
  bx: number;
  bz: number;
  ya: number;
  yb: number;
  /** Walkway ends, a little way onto each island. */
  e1x: number;
  e1z: number;
  e2x: number;
  e2z: number;
  /** Unit direction home → islet and the walkway length. */
  dx: number;
  dz: number;
  walkLen: number;
  deckLen: number;
  solid: boolean;
}

export interface PondHit {
  key: string;
  island: PlacedIsland;
  pond: Pond;
  /** World centre. */
  x: number;
  z: number;
  r: number;
}

const BRIDGE_SAG = 0.32;
/** How far onto each island a bridge walkway reaches. */
const WALK_INSET = EDGE_MARGIN + 0.45;

const tmp = { x: 0, z: 0 };

function place(index: number, layout: IslandLayout): PlacedIsland {
  if (index < 0) return { index, layout, x: 0, z: 0, angle: 0, cos: 1, sin: 0, solid: true };
  const p = isletPlacement(index);
  return { index, layout, x: p.x, z: p.z, angle: p.angle, cos: Math.cos(p.angle), sin: Math.sin(p.angle), solid: true };
}

export function toLocal(i: PlacedIsland, x: number, z: number, out: { x: number; z: number }) {
  const dx = x - i.x;
  const dz = z - i.z;
  out.x = dx * i.cos + dz * i.sin;
  out.z = -dx * i.sin + dz * i.cos;
  return out;
}

export function toWorld(i: PlacedIsland, lx: number, lz: number, out: { x: number; z: number }) {
  out.x = i.x + lx * i.cos - lz * i.sin;
  out.z = i.z + lx * i.sin + lz * i.cos;
  return out;
}

/** Island-local heading → world heading (headings: 0 faces +z). */
function headingToWorld(i: PlacedIsland, h: number): number {
  const lx = Math.sin(h);
  const lz = Math.cos(h);
  return Math.atan2(lx * i.cos - lz * i.sin, lx * i.sin + lz * i.cos);
}

function makeBridge(home: PlacedIsland, islet: PlacedIsland): Bridge {
  const a = islet.angle;
  const dx = Math.cos(a);
  const dz = Math.sin(a);
  const hl = home.layout;
  const il = islet.layout;
  const ra = hl.edgeRadius(a) - RIM;
  const rb = il.edgeRadius(Math.PI) - RIM;
  const A = toWorld(home, Math.cos(a) * ra, Math.sin(a) * ra, { x: 0, z: 0 });
  const B = toWorld(islet, -rb, 0, { x: 0, z: 0 });
  const ya = hl.heightAt(Math.cos(a) * ra, Math.sin(a) * ra);
  const yb = il.heightAt(-rb, 0);
  const wa = hl.edgeRadius(a) - WALK_INSET;
  const wb = il.edgeRadius(Math.PI) - WALK_INSET;
  const E1 = toWorld(home, Math.cos(a) * wa, Math.sin(a) * wa, { x: 0, z: 0 });
  const E2 = toWorld(islet, -wb, 0, { x: 0, z: 0 });
  return {
    islet: islet.index,
    ax: A.x,
    az: A.z,
    bx: B.x,
    bz: B.z,
    ya,
    yb,
    e1x: E1.x,
    e1z: E1.z,
    e2x: E2.x,
    e2z: E2.z,
    dx,
    dz,
    walkLen: Math.hypot(E2.x - E1.x, E2.z - E1.z),
    deckLen: Math.hypot(B.x - A.x, B.z - A.z),
    solid: true,
  };
}

/** Deck height along a bridge at fraction t of the deck (0 = home lip, 1 = islet lip). */
export function deckHeight(b: Bridge, t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return b.ya + (b.yb - b.ya) * u - BRIDGE_SAG * Math.sin(Math.PI * u);
}

export interface WorldEnv extends Environment {
  islands: readonly PlacedIsland[];
  bridges: readonly Bridge[];
  /** Make an islet (and its bridge) walkable or not. */
  setSolid(islet: number, solid: boolean): void;
  heightAt(x: number, z: number): number;
  islandAt(x: number, z: number): PlacedIsland | null;
  /** The swimming pond (x, z) is in, if any. */
  pondAt(x: number, z: number): PondHit | null;
  /** The shallow splash pool (x, z) stands in, if any. */
  poolAt(x: number, z: number): PondHit | null;
  /** Pull a point into the part of a pond deep enough to swim in. */
  clampToPond(hit: PondHit, x: number, z: number, out: { x: number; z: number }): void;
  /** Nearest spot to (x, z) where a panda can stand (the point itself when it is fine). */
  nearestWalkable(x: number, z: number, out: { x: number; z: number }): void;
  /** Keep a carried panda over land (an island or a bridge). */
  clampToLand(x: number, z: number, out: { x: number; z: number }): void;
  /** Spawn spot seeded by `rand`, kept apart from `taken`, on `islet` (or anywhere). */
  spawnPoint(rand: () => number, taken: readonly { x: number; z: number }[], islet?: number): { x: number; z: number };
}

export function createWorldEnv(islets: readonly IsletTerrain[]): WorldEnv {
  const home = place(-1, HOME_LAYOUT);
  const islands: PlacedIsland[] = [home, ...islets.map((k, i) => place(i, isletLayout(k)))];
  const bridges: Bridge[] = islands.slice(1).map((i) => makeBridge(home, i));
  const solidIslands = () => islands.filter((i) => i.solid);

  /** Walkway coordinates of (x, z): distance along from the home end, and signed offset. */
  const along = (b: Bridge, x: number, z: number) => {
    const rx = x - b.e1x;
    const rz = z - b.e1z;
    return { s: rx * b.dx + rz * b.dz, lat: -rx * b.dz + rz * b.dx };
  };
  const onWalkway = (x: number, z: number, margin: number): Bridge | null => {
    for (const b of bridges) {
      if (!b.solid) continue;
      const { s, lat } = along(b, x, z);
      if (s >= -0.05 && s <= b.walkLen + 0.05 && Math.abs(lat) < BRIDGE_WALK_HALF - margin) return b;
    }
    return null;
  };

  const nearestIsland = (x: number, z: number, solidOnly: boolean): PlacedIsland | null => {
    let best: PlacedIsland | null = null;
    let bestD = Infinity;
    for (const i of islands) {
      if (solidOnly && !i.solid) continue;
      const d = Math.hypot(x - i.x, z - i.z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best && bestD < 8 ? best : null;
  };
  const islandAt = (x: number, z: number) => nearestIsland(x, z, true);

  const edgeLimit = (i: PlacedIsland, lx: number, lz: number) => i.layout.edgeRadius(Math.atan2(lz, lx)) - EDGE_MARGIN;

  const walkableOnIsland = (i: PlacedIsland, x: number, z: number, margin: number) => {
    const p = toLocal(i, x, z, tmp);
    const lx = p.x;
    const lz = p.z;
    if (Math.hypot(lx, lz) > edgeLimit(i, lx, lz) - margin) return false;
    for (const o of i.layout.obstacles) {
      if (Math.hypot(lx - o.x, lz - o.z) < o.r + PANDA_RADIUS + margin) return false;
    }
    return true;
  };

  const pondHit = (x: number, z: number, swim: boolean, reach: number): PondHit | null => {
    const i = islandAt(x, z);
    if (!i) return null;
    const p = toLocal(i, x, z, { x: 0, z: 0 });
    for (const [k, pond] of i.layout.ponds.entries()) {
      if (pond.swim !== swim) continue;
      if (Math.hypot(p.x - pond.x, p.z - pond.z) < pond.r * reach) {
        const c = toWorld(i, pond.x, pond.z, { x: 0, z: 0 });
        return { key: `${i.index}:${k}`, island: i, pond, x: c.x, z: c.z, r: pond.r };
      }
    }
    return null;
  };

  const env: WorldEnv = {
    islands,
    bridges,
    setSolid(islet, solid) {
      const i = islands.find((x) => x.index === islet);
      if (i) i.solid = solid;
      const b = bridges.find((x) => x.islet === islet);
      if (b) b.solid = solid;
    },
    islandAt,
    heightAt(x, z) {
      // Every island, walkable or not: bridges are built while their islet is still settling.
      const i = nearestIsland(x, z, false);
      if (i) {
        const p = toLocal(i, x, z, tmp);
        const lip = i.layout.edgeRadius(Math.atan2(p.z, p.x)) - RIM;
        if (Math.hypot(p.x, p.z) <= lip) return i.layout.heightAt(p.x, p.z);
      }
      for (const b of bridges) {
        const rx = x - b.ax;
        const rz = z - b.az;
        const s = rx * b.dx + rz * b.dz;
        const lat = -rx * b.dz + rz * b.dx;
        if (Math.abs(lat) < BRIDGE_HALF_WIDTH + 0.3 && s > -0.3 && s < b.deckLen + 0.3) return deckHeight(b, s / b.deckLen);
      }
      if (i) {
        const p = toLocal(i, x, z, tmp);
        const lip = i.layout.edgeRadius(Math.atan2(p.z, p.x)) - RIM;
        const k = lip / Math.max(lip, Math.hypot(p.x, p.z));
        return i.layout.heightAt(p.x * k, p.z * k);
      }
      return 0;
    },
    isWalkable(x, z, margin) {
      if (onWalkway(x, z, margin)) return true;
      const i = islandAt(x, z);
      return !!i && walkableOnIsland(i, x, z, margin);
    },
    obstaclePush(x, z) {
      // On (or right beside) a walkway: steer back to its centre line, nothing else.
      for (const b of bridges) {
        if (!b.solid) continue;
        const { s, lat } = along(b, x, z);
        if (s >= -0.2 && s <= b.walkLen + 0.2 && Math.abs(lat) < 0.75) {
          const over = Math.abs(lat) - BRIDGE_WALK_HALF * 0.4;
          if (over <= 0) return { x: 0, z: 0 };
          const k = -Math.sign(lat) * Math.min(1.5, over * 4);
          return { x: -b.dz * k, z: b.dx * k };
        }
      }
      const i = islandAt(x, z);
      if (!i) return { x: 0, z: 0 };
      const p = toLocal(i, x, z, tmp);
      const lx = p.x;
      const lz = p.z;
      let px = 0;
      let pz = 0;
      const influence = 0.55;
      for (const o of i.layout.obstacles) {
        const dx = lx - o.x;
        const dz = lz - o.z;
        const d = Math.hypot(dx, dz);
        const reach = o.r + PANDA_RADIUS + influence;
        if (d < reach && d > 1e-4) {
          const k = (1 - d / reach) ** 1.5 * 1.4;
          px += (dx / d) * k;
          pz += (dz / d) * k;
        }
      }
      const r = Math.hypot(lx, lz);
      const lim = edgeLimit(i, lx, lz);
      if (r > lim - influence && r > 1e-4) {
        const k = Math.min(1.5, (r - (lim - influence)) / influence) * 1.2;
        px -= (lx / r) * k;
        pz -= (lz / r) * k;
      }
      return { x: px * i.cos - pz * i.sin, z: px * i.sin + pz * i.cos };
    },
    segmentClear(ax, az, bx, bz, margin) {
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25);
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        if (!env.isWalkable(ax + (bx - ax) * t, az + (bz - az) * t, margin)) return false;
      }
      return true;
    },
    randomPoint(rand, near) {
      let i = near ? islandAt(near.x, near.z) : null;
      if (!i) {
        const s = solidIslands();
        i = s[Math.floor(rand() * s.length) % s.length];
      }
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 5;
      return toWorld(i, Math.cos(a) * r, Math.sin(a) * r, { x: 0, z: 0 });
    },
    waterAt(x, z) {
      const hit = pondHit(x, z, true, 1.6);
      return hit ? { x: hit.x, z: hit.z, r: hit.r } : undefined;
    },
    pondAt: (x, z) => pondHit(x, z, true, 0.92),
    poolAt: (x, z) => pondHit(x, z, false, 1.0),
    clampToPond(hit, x, z, out) {
      const d = Math.hypot(x - hit.x, z - hit.z);
      const lim = hit.r * 0.62;
      const k = d > lim ? lim / d : 1;
      out.x = hit.x + (x - hit.x) * k;
      out.z = hit.z + (z - hit.z) * k;
    },
    nearestWalkable(x, z, out) {
      out.x = x;
      out.z = z;
      if (env.isWalkable(x, z, 0)) return;
      for (let r = 0.12; r < 7; r += 0.12) {
        const n = Math.max(8, Math.ceil(r * 14));
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2;
          const px = x + Math.cos(a) * r;
          const pz = z + Math.sin(a) * r;
          if (env.isWalkable(px, pz, 0.04)) {
            out.x = px;
            out.z = pz;
            return;
          }
        }
      }
      out.x = 0;
      out.z = 0.5;
    },
    clampToLand(x, z, out) {
      out.x = x;
      out.z = z;
      if (onWalkway(x, z, -0.4)) return;
      let best = home;
      let bestD = Infinity;
      for (const i of islands) {
        if (!i.solid) continue;
        const d = Math.hypot(x - i.x, z - i.z);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      const p = toLocal(best, x, z, { x: 0, z: 0 });
      const lim = best.layout.edgeRadius(Math.atan2(p.z, p.x)) - 0.6;
      const r = Math.hypot(p.x, p.z);
      if (r <= lim) return;
      toWorld(best, (p.x * lim) / r, (p.z * lim) / r, out);
    },
    spawnPoint(rand, taken, islet) {
      const target = islet === undefined ? null : islands.find((i) => i.index === islet && i.solid) ?? null;
      let best = { x: 0, z: 0.5 };
      let bestScore = -Infinity;
      for (let k = 0; k < 40; k++) {
        const p = env.randomPoint(rand, target ?? undefined);
        if (!env.isWalkable(p.x, p.z, 0.2)) continue;
        let nearest = 99;
        for (const t of taken) nearest = Math.min(nearest, Math.hypot(p.x - t.x, p.z - t.z));
        const i = islandAt(p.x, p.z);
        const fromCentre = i ? Math.hypot(p.x - i.x, p.z - i.z) : 0;
        // Prefer spots with room, slightly toward the island's centre so they read well.
        const score = Math.min(nearest, 2.2) - fromCentre * 0.08;
        if (score > bestScore) {
          bestScore = score;
          best = p;
          if (nearest > 1.8 && k > 6) break;
        }
      }
      return best;
    },
    bridgeRoute(x, z, rand) {
      const i = islandAt(x, z);
      if (!i) return null;
      const mine = bridges.filter((b) => b.solid && (i.index < 0 || b.islet === i.index));
      if (mine.length === 0) return null;
      const b = mine[Math.floor(rand() * mine.length) % mine.length];
      const fromHome = i.index < 0;
      const near = fromHome ? { x: b.e1x, z: b.e1z } : { x: b.e2x, z: b.e2z };
      const far = fromHome ? { x: b.e2x, z: b.e2z } : { x: b.e1x, z: b.e1z };
      if (Math.hypot(near.x - x, near.z - z) > 6.5) return null;
      if (!env.segmentClear(x, z, near.x, near.z, 0.05)) return null;
      const dir = fromHome ? 1 : -1;
      const inside = { x: far.x + b.dx * dir * 1.6, z: far.z + b.dz * dir * 1.6 };
      if (!env.isWalkable(inside.x, inside.z, 0.1)) return null;
      return [near, far, inside];
    },
    offBridge(x, z) {
      for (const b of bridges) {
        if (!b.solid) continue;
        const { s, lat } = along(b, x, z);
        if (Math.abs(lat) > 0.6 || s < 0.6 || s > b.walkLen - 0.6) continue;
        const toHome = s < b.walkLen / 2;
        const end = toHome ? { x: b.e1x, z: b.e1z } : { x: b.e2x, z: b.e2z };
        const dir = toHome ? -1 : 1;
        return [
          { x: b.e1x + b.dx * s, z: b.e1z + b.dz * s },
          end,
          { x: end.x + b.dx * dir * 1.4, z: end.z + b.dz * dir * 1.4 },
        ];
      }
      return null;
    },
    signature(x, z, rand) {
      const i = islandAt(x, z);
      if (!i?.layout.plan) return null;
      const p = toLocal(i, x, z, { x: 0, z: 0 });
      const lp: LocalPlan | null = i.layout.plan(p.x, p.z, rand);
      if (!lp) return null;
      const path: Waypoint[] = lp.path.map((q) => toWorld(i, q.x, q.z, { x: 0, z: 0 }));
      let fx = x;
      let fz = z;
      for (const q of path) {
        if (!env.isWalkable(q.x, q.z, 0.02)) return null;
        if (!env.segmentClear(fx, fz, q.x, q.z, 0.02)) return null;
        fx = q.x;
        fz = q.z;
      }
      const plan: Plan = { path, act: lp.act, face: lp.face === undefined ? undefined : headingToWorld(i, lp.face) };
      if (lp.aux) {
        const a = toWorld(i, lp.aux.x, lp.aux.z, { x: 0, z: 0 });
        plan.aux = { x: a.x, z: a.z, y: lp.aux.y };
        if (lp.act === 'summit') {
          if (!env.isWalkable(a.x, a.z, 0.1) || !env.segmentClear(fx, fz, a.x, a.z, 0.05)) return null;
        }
      }
      return plan;
    },
  };
  return env;
}
