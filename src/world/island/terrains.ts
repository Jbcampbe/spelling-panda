/**
 * The seven islet terrains. Each is a fixed, hand-tuned layout (seeded where it scatters
 * decor), so every child's forest looks the same — only the order islets arrive in is random.
 * Islets are laid out with their bridge on the local -x side, which is kept clear.
 */
import type { IsletTerrain } from '../../types';
import { mulberry32, smoothstep } from '../random';
import { snoise } from '../geom';
import {
  BRIDGE_PAD,
  PANDA_RADIUS,
  clearOfBridges,
  makeBase,
  makeEdge,
  obstaclesFor,
  pondCarve,
  type BushSpot,
  type Circle,
  type GiantMushroom,
  type IslandLayout,
  type LocalPlan,
  type MushroomSpot,
  type Pond,
  type RockSpot,
  type TreeKind,
  type TreeSpot,
} from './layout';

const BRIDGE_SIDE = [Math.PI];

/** Keeps decor off the walkway to the bridge (local -x side). */
function inBridgeZone(x: number, z: number, r: number): boolean {
  return x < -2.2 && Math.abs(z) < 1.45 + r;
}

/** Seeded rejection sampling of spots on the island. */
function scatter(
  rand: () => number,
  count: number,
  opts: { rMin: number; rMax: number; gap: number; size: (i: number) => number; taken: Circle[] },
): Circle[] {
  const out: Circle[] = [];
  for (let guard = 0; out.length < count && guard < count * 200; guard++) {
    const a = rand() * Math.PI * 2;
    const rr = opts.rMin + Math.sqrt(rand()) * (opts.rMax - opts.rMin);
    const x = Math.cos(a) * rr;
    const z = Math.sin(a) * rr;
    const r = opts.size(out.length);
    if (inBridgeZone(x, z, r)) continue;
    if (opts.taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + r + opts.gap)) continue;
    const c = { x, z, r };
    out.push(c);
    opts.taken.push(c);
  }
  return out;
}

const pick = <T>(rand: () => number, list: readonly T[]): T => list[Math.floor(rand() * list.length) % list.length];

/** A point `d` from (x, z) in a random direction. */
function around(rand: () => number, x: number, z: number, d: number) {
  const a = rand() * Math.PI * 2;
  return { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d };
}

const headingTo = (fx: number, fz: number, tx: number, tz: number) => Math.atan2(tx - fx, tz - fz);

function bump(x: number, z: number, cx: number, cz: number, h: number, s: number): number {
  const d2 = (x - cx) ** 2 + (z - cz) ** 2;
  return h * Math.exp(-d2 / (2 * s * s));
}

interface Parts {
  ponds?: Pond[];
  trees?: TreeSpot[];
  rocks?: RockSpot[];
  bushes?: BushSpot[];
  mushrooms?: MushroomSpot[];
  extraObstacles?: Circle[];
}

/** Fill in the derived fields of a layout and keep its decor clear of the bridge. */
function finish(l: Omit<IslandLayout, 'obstacles' | 'trees' | 'bamboo' | 'rocks' | 'bushes' | 'mushrooms' | 'ponds'> & Parts): IslandLayout {
  const ponds = l.ponds ?? [];
  const trees = clearOfBridges(l.trees ?? [], BRIDGE_SIDE, BRIDGE_PAD + 0.35);
  const rocks = clearOfBridges(l.rocks ?? [], BRIDGE_SIDE, BRIDGE_PAD);
  const bushes = clearOfBridges(l.bushes ?? [], BRIDGE_SIDE, BRIDGE_PAD);
  const mushrooms = clearOfBridges(l.mushrooms ?? [], BRIDGE_SIDE, 0.6);
  return {
    ...l,
    ponds,
    trees,
    bamboo: [],
    rocks,
    bushes,
    mushrooms,
    obstacles: obstaclesFor({ ponds, trees, bamboo: [], rocks, bushes }, l.extraObstacles ?? []),
  };
}

function smallMushrooms(rand: () => number, n: number, near: readonly Circle[], spread = 0.5): MushroomSpot[] {
  const out: MushroomSpot[] = [];
  for (let i = 0; i < n && near.length; i++) {
    const t = pick(rand, near);
    const p = around(rand, t.x, t.z, t.r + 0.15 + rand() * spread);
    out.push({ x: p.x, z: p.z, s: 0.65 + rand() * 0.5 });
  }
  return out;
}

// ---------------------------------------------------------------- forest
function forest(): IslandLayout {
  const seed = 1;
  const rand = mulberry32(1001);
  const base = makeBase(seed);
  const taken: Circle[] = [{ x: 0.3, z: 0.2, r: 1.1 }]; // a sunny clearing in the middle
  const kinds: TreeKind[] = ['pine', 'green', 'pine', 'mint', 'pine', 'green'];
  const trees: TreeSpot[] = scatter(rand, 12, { rMin: 1.4, rMax: 4.6, gap: 0.75, size: () => 0.5, taken }).map((c, i) => ({
    ...c,
    s: 0.95 + rand() * 0.4,
    kind: kinds[i % kinds.length],
  }));
  const logs = [
    { x: 1.6, z: -0.9, len: 1.5, r: 0.17, rot: 0.6 },
    { x: -1.2, z: 2.9, len: 1.2, r: 0.15, rot: -0.4 },
  ].filter((g) => !taken.slice(1).some((t) => Math.hypot(t.x - g.x, t.z - g.z) < t.r + 0.9));
  const logObstacles = logs.flatMap((g) => {
    const dx = (Math.cos(g.rot) * g.len) / 4;
    const dz = (-Math.sin(g.rot) * g.len) / 4;
    return [
      { x: g.x - dx, z: g.z - dz, r: 0.3 },
      { x: g.x + dx, z: g.z + dz, r: 0.3 },
    ];
  });
  const bushes: BushSpot[] = scatter(rand, 7, { rMin: 1, rMax: 4.9, gap: 0.3, size: () => 0.3 + rand() * 0.12, taken }).map(
    (c, i) => ({ ...c, seed: 30 + i, tint: i % 3 === 0 ? 'berry' : i % 2 ? 'sage' : 'green' }),
  );
  const rocks: RockSpot[] = scatter(rand, 4, { rMin: 1, rMax: 4.8, gap: 0.3, size: () => 0.2 + rand() * 0.15, taken }).map(
    (c, i) => ({ ...c, h: c.r * 0.75, seed: 40 + i }),
  );
  const layout = finish({
    kind: 'forest',
    edgeRadius: makeEdge(seed),
    heightAt: base,
    trees,
    bushes,
    rocks,
    mushrooms: smallMushrooms(rand, 10, trees, 0.4),
    extraObstacles: logObstacles,
    palette: { a: '#8fcb7e', b: '#7cbc6f', light: '#a9d991', edge: '#72ac68' },
    surface(x, z) {
      let moss = 0;
      for (const t of layout.trees) moss = Math.max(moss, 1 - smoothstep(t.r, t.r + 1.4, Math.hypot(x - t.x, z - t.z)));
      return { moss: moss * 0.8 };
    },
    grassCount: 420,
    flowerCount: 70,
    flowerColors: ['#ffffff', '#fff3b0', '#ffe08f', '#d9f0ff'],
    features: { logs },
  });
  layout.plan = (_x, _z, r) => {
    const t = pick(r, layout.trees);
    if (r() < 0.55) {
      const s = around(r, t.x, t.z, t.r + PANDA_RADIUS + 0.12);
      return { path: [s], act: 'peek', face: headingTo(s.x, s.z, t.x, t.z) };
    }
    const s = around(r, t.x, t.z, t.r + PANDA_RADIUS + 0.35);
    return { path: [s], act: 'nap', face: r() * Math.PI * 2 };
  };
  return layout;
}

// ---------------------------------------------------------------- hills
function hills(): IslandLayout {
  const seed = 2;
  const rand = mulberry32(2002);
  const base = makeBase(seed);
  const peak = { x: 1.3, z: 0.4 };
  const height = (x: number, z: number) =>
    base(x, z) +
    bump(x, z, peak.x, peak.z, 1.75, 1.75) +
    bump(x, z, -0.6, -3.0, 0.75, 1.2) +
    bump(x, z, 0.5, 3.4, 0.62, 1.15) +
    bump(x, z, 3.9, -2.4, 0.5, 1.0) +
    bump(x, z, -1.9, 2.0, 0.32, 0.85);
  const taken: Circle[] = [{ x: peak.x, z: peak.z, r: 1.35 }];
  const rocks: RockSpot[] = scatter(rand, 7, { rMin: 1.2, rMax: 4.8, gap: 0.6, size: () => 0.22 + rand() * 0.22, taken }).map(
    (c, i) => ({ ...c, h: c.r * 0.8, seed: 50 + i }),
  );
  const bushes: BushSpot[] = scatter(rand, 5, { rMin: 1.5, rMax: 4.8, gap: 0.6, size: () => 0.32 + rand() * 0.1, taken }).map(
    (c, i) => ({ ...c, seed: 60 + i, tint: i % 2 ? 'green' : 'sage' }),
  );
  const trees: TreeSpot[] = scatter(rand, 3, { rMin: 3, rMax: 4.6, gap: 1, size: () => 0.45, taken }).map((c) => ({
    ...c,
    s: 0.85 + rand() * 0.2,
    kind: 'green',
  }));
  const flag = { x: peak.x + 0.55, z: peak.z - 0.4 };
  const layout = finish({
    kind: 'hills',
    edgeRadius: makeEdge(seed),
    heightAt: height,
    trees,
    rocks,
    bushes,
    mushrooms: smallMushrooms(rand, 3, rocks),
    extraObstacles: [{ x: flag.x, z: flag.z, r: 0.1 }],
    palette: { a: '#b0dc8d', b: '#9ad07e', light: '#cdeaa5', edge: '#8bc479' },
    grassCount: 480,
    flowerCount: 160,
    flowerColors: ['#ffe08f', '#ffffff', '#c9b5f2', '#ffd0a8'],
    features: { peak },
  });
  layout.plan = (_x, _z, r) => {
    const top = around(r, peak.x, peak.z, 0.22);
    const a = r() * Math.PI * 2;
    const foot = { x: top.x + Math.cos(a) * 2.9, z: top.z + Math.sin(a) * 2.9 };
    return {
      path: [top],
      act: 'summit',
      face: headingTo(top.x, top.z, foot.x, foot.z),
      aux: { x: foot.x, z: foot.z, y: 0 },
    };
  };
  return layout;
}

// ---------------------------------------------------------------- waterfall
function waterfall(): IslandLayout {
  const seed = 3;
  const rand = mulberry32(3003);
  const base = makeBase(seed);
  const poolBase = { x: 1.25, z: -0.3, r: 1.1 };
  const pool: Pond = { ...poolBase, depth: 0.2, level: base(poolBase.x, poolBase.z) - 0.07, swim: false, lilies: 0 };
  const stream = [
    { x: 1.05, z: 0.65 },
    { x: 0.95, z: 1.75 },
    { x: 1.3, z: 2.9 },
    { x: 1.8, z: 4.1 },
    { x: 2.2, z: 5.6 },
  ];
  const streamDist = (x: number, z: number) => {
    let d = 99;
    for (let i = 0; i < stream.length - 1; i++) {
      const a = stream[i];
      const b = stream[i + 1];
      const vx = b.x - a.x;
      const vz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)));
      d = Math.min(d, Math.hypot(x - a.x - vx * t, z - a.z - vz * t));
    }
    return d;
  };
  const ponds = [pool];
  const height = (x: number, z: number) =>
    base(x, z) - pondCarve(ponds, x, z) - (1 - smoothstep(0.12, 0.38, streamDist(x, z))) * 0.09;
  // The cliff: a ridge of big boulders on the outer side, the falls pour off its inner face.
  const cliff: RockSpot[] = [
    { x: 3.25, z: -0.25, r: 1.15, h: 1.7, seed: 71 },
    { x: 3.55, z: -1.85, r: 1.0, h: 1.4, seed: 72 },
    { x: 3.45, z: 1.35, r: 1.0, h: 1.5, seed: 73 },
    { x: 4.35, z: 0.45, r: 0.85, h: 1.2, seed: 74 },
    { x: 2.95, z: -3.05, r: 0.7, h: 0.85, seed: 75 },
    { x: 3.05, z: 2.55, r: 0.62, h: 0.8, seed: 76 },
  ];
  const taken: Circle[] = [
    ...cliff,
    { x: pool.x, z: pool.z, r: pool.r + 0.3 },
    ...stream.map((p) => ({ x: p.x, z: p.z, r: 0.55 })),
  ];
  const rocks: RockSpot[] = [
    ...cliff,
    ...scatter(rand, 4, { rMin: 1, rMax: 4.8, gap: 0.4, size: () => 0.18 + rand() * 0.15, taken }).map((c, i) => ({
      ...c,
      h: c.r * 0.7,
      seed: 80 + i,
    })),
  ];
  const trees: TreeSpot[] = scatter(rand, 3, { rMin: 2.2, rMax: 4.5, gap: 0.9, size: () => 0.45, taken }).map((c, i) => ({
    ...c,
    s: 0.9 + rand() * 0.2,
    kind: i % 2 ? 'mint' : 'green',
  }));
  const bushes: BushSpot[] = scatter(rand, 5, { rMin: 1.2, rMax: 4.9, gap: 0.4, size: () => 0.3 + rand() * 0.12, taken }).map(
    (c, i) => ({ ...c, seed: 90 + i, tint: i % 2 ? 'sage' : 'green' }),
  );
  const layout = finish({
    kind: 'waterfall',
    edgeRadius: makeEdge(seed),
    heightAt: height,
    ponds,
    trees,
    rocks,
    bushes,
    mushrooms: smallMushrooms(rand, 4, cliff, 0.3),
    palette: { a: '#a3d98f', b: '#89cb80', light: '#bfe8a6', edge: '#7ebf78' },
    surface(x, z) {
      const wet = Math.max(1 - smoothstep(0.2, 0.5, streamDist(x, z)), 1 - smoothstep(pool.r * 1.05, pool.r * 1.4, Math.hypot(x - pool.x, z - pool.z)));
      return { sand: wet * 0.75 };
    },
    grassCount: 460,
    flowerCount: 120,
    flowerColors: ['#b8d8ff', '#ffffff', '#d9e8ff', '#c9b5f2'],
    features: { falls: { top: { x: 2.3, y: 2.05, z: -0.25 }, pool, stream, edgeAngle: Math.atan2(5.6, 2.2) } },
  });
  layout.plan = (_x, _z, r) => {
    const s = around(r, pool.x, pool.z, Math.sqrt(r()) * pool.r * 0.5);
    return { path: [s], act: 'splash', face: headingTo(s.x, s.z, 2.2, -0.3) };
  };
  return layout;
}

// ---------------------------------------------------------------- pond
function lilyPond(): IslandLayout {
  const seed = 4;
  const rand = mulberry32(4004);
  const base = makeBase(seed);
  const pond: Pond = { x: 0.9, z: 0.25, r: 2.45, depth: 0.75, level: -0.13, swim: true, lilies: 10 };
  const ponds = [pond];
  const taken: Circle[] = [{ x: pond.x, z: pond.z, r: pond.r + 0.7 }];
  const reeds = [];
  for (let i = 0; i < 26; i++) {
    const a = Math.floor(i / 5) * 1.25 + 0.9 + (rand() - 0.5) * 0.35;
    const d = pond.r * (0.97 + rand() * 0.12);
    reeds.push({ x: pond.x + Math.cos(a) * d, z: pond.z + Math.sin(a) * d });
  }
  const trees: TreeSpot[] = scatter(rand, 3, { rMin: 3.6, rMax: 4.7, gap: 1, size: () => 0.5, taken }).map((c) => ({
    ...c,
    s: 1.05 + rand() * 0.2,
    kind: 'mint',
  }));
  const bushes: BushSpot[] = scatter(rand, 5, { rMin: 3, rMax: 4.9, gap: 0.4, size: () => 0.3 + rand() * 0.12, taken }).map(
    (c, i) => ({ ...c, seed: 100 + i, tint: i % 3 === 1 ? 'berry' : 'green' }),
  );
  const rocks: RockSpot[] = scatter(rand, 4, { rMin: 3, rMax: 4.9, gap: 0.3, size: () => 0.2 + rand() * 0.15, taken }).map(
    (c, i) => ({ ...c, h: c.r * 0.7, seed: 110 + i }),
  );
  const layout = finish({
    kind: 'pond',
    edgeRadius: makeEdge(seed),
    heightAt: (x, z) => base(x, z) - pondCarve(ponds, x, z),
    ponds,
    trees,
    rocks,
    bushes,
    mushrooms: smallMushrooms(rand, 3, trees),
    palette: { a: '#a6d98c', b: '#8fcb7e', light: '#bfe6a0', edge: '#86c078' },
    grassCount: 420,
    flowerCount: 110,
    flowerColors: ['#ffb3c7', '#ffffff', '#f9c3d2', '#ffe08f'],
    features: { reeds },
  });
  layout.plan = (_x, _z, r) => {
    const a = r() * Math.PI * 2;
    const shore = { x: pond.x + Math.cos(a) * (pond.r * 1.02 + 0.62), z: pond.z + Math.sin(a) * (pond.r * 1.02 + 0.62) };
    const dive = { x: pond.x + Math.cos(a) * pond.r * 0.4, z: pond.z + Math.sin(a) * pond.r * 0.4 };
    return { path: [shore], act: 'swim', face: headingTo(shore.x, shore.z, pond.x, pond.z), aux: { ...dive, y: 0 } };
  };
  return layout;
}

// ---------------------------------------------------------------- blossom
function blossom(): IslandLayout {
  const seed = 5;
  const rand = mulberry32(5005);
  const base = makeBase(seed);
  const taken: Circle[] = [];
  const trees: TreeSpot[] = scatter(rand, 7, { rMin: 1.2, rMax: 4.5, gap: 1.15, size: () => 0.55, taken }).map((c) => ({
    ...c,
    s: 1.2 + rand() * 0.25,
    kind: 'blossom',
  }));
  const bushes: BushSpot[] = scatter(rand, 4, { rMin: 1.5, rMax: 4.9, gap: 0.4, size: () => 0.3 + rand() * 0.1, taken }).map(
    (c, i) => ({ ...c, seed: 120 + i, tint: 'sage' }),
  );
  const rocks: RockSpot[] = scatter(rand, 3, { rMin: 1.5, rMax: 4.9, gap: 0.3, size: () => 0.2 + rand() * 0.12, taken }).map(
    (c, i) => ({ ...c, h: c.r * 0.7, seed: 130 + i }),
  );
  const layout = finish({
    kind: 'blossom',
    edgeRadius: makeEdge(seed),
    heightAt: base,
    trees,
    rocks,
    bushes,
    palette: { a: '#acd98f', b: '#98cd82', light: '#c6e7a6', edge: '#88c07a' },
    surface(x, z) {
      let petals = 0;
      for (const t of layout.trees) petals = Math.max(petals, 1 - smoothstep(t.r * 0.5, t.r + 1.5 * t.s, Math.hypot(x - t.x, z - t.z)));
      return { petals: petals * (0.55 + 0.25 * snoise(x * 2.3, 0.4, z * 2.3)) };
    },
    grassCount: 420,
    flowerCount: 170,
    flowerColors: ['#ffb3c7', '#f7a6b8', '#ffd9e2', '#ffffff', '#f9c3d2'],
    features: {},
  });
  layout.features.petalSources = layout.trees.map((t) => ({
    x: t.x,
    y: base(t.x, t.z) + 1.05 * t.s + 0.35 * t.s,
    z: t.z,
    r: 0.95 * t.s,
  }));
  layout.plan = (_x, _z, r) => {
    const t = pick(r, layout.trees);
    const s = around(r, t.x, t.z, t.r + PANDA_RADIUS + 0.3 + r() * 0.3);
    return { path: [s], act: 'petals', face: r() * Math.PI * 2 };
  };
  return layout;
}

// ---------------------------------------------------------------- beach
function beach(): IslandLayout {
  const seed = 6;
  const rand = mulberry32(6006);
  const base = makeBase(seed);
  const sandAt = (x: number, z: number) =>
    smoothstep(-3.1, -1.6, x + 0.35 * snoise(x * 0.9, 1.3, z * 0.9) + 0.25 * Math.sin(z * 1.3));
  const height = (x: number, z: number) => base(x, z) * 0.7 + 0.03 + 0.07 * Math.sin(x * 0.9 + 0.4) * Math.sin(z * 0.8 - 0.7) * sandAt(x, z);
  const palms = [
    { x: 2.0, z: -2.7, lean: 0.32, rot: 0.8, s: 1.05 },
    { x: 3.75, z: 1.3, lean: 0.38, rot: -0.4, s: 1.15 },
    { x: -0.3, z: 3.6, lean: 0.3, rot: 2.3, s: 0.95 },
  ];
  const castle = { x: 1.05, z: 0.9 };
  const logs = [{ x: -0.6, z: -2.9, len: 1.4, r: 0.14, rot: 0.3 }];
  const taken: Circle[] = [
    ...palms.map((p) => ({ x: p.x, z: p.z, r: 0.5 })),
    { x: castle.x, z: castle.z, r: 0.7 },
    ...logs.map((g) => ({ x: g.x, z: g.z, r: 0.8 })),
  ];
  const shellColors = ['#ffd6c9', '#fff1dc', '#ffc2b5', '#f9e1b8', '#ffd0dd'];
  const shells = scatter(rand, 16, { rMin: 0.6, rMax: 4.9, gap: 0.2, size: () => 0.08, taken })
    .filter((c) => sandAt(c.x, c.z) > 0.7)
    .map((c, i) => ({
      x: c.x,
      z: c.z,
      rot: rand() * Math.PI * 2,
      kind: (i % 4 === 0 ? 'star' : 'shell') as 'star' | 'shell',
      color: i % 4 === 0 ? (i % 8 === 0 ? '#ff9e80' : '#ffb870') : shellColors[i % shellColors.length],
    }));
  const rocks: RockSpot[] = scatter(rand, 4, { rMin: 4, rMax: 5, gap: 0.4, size: () => 0.22 + rand() * 0.18, taken }).map(
    (c, i) => ({ ...c, h: c.r * 0.7, seed: 140 + i }),
  );
  const bushes: BushSpot[] = [
    { x: -3.6, z: 2.4, r: 0.36, seed: 150, tint: 'green' },
    { x: -3.4, z: -2.5, r: 0.32, seed: 151, tint: 'sage' },
  ];
  const sandSpot = (r: () => number) => {
    for (let i = 0; i < 12; i++) {
      const p = around(r, 1.3, 0, 0.6 + Math.sqrt(r()) * 3.3);
      if (sandAt(p.x, p.z) > 0.85 && !taken.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < t.r + 0.5)) return p;
    }
    return null;
  };
  const layout = finish({
    kind: 'beach',
    edgeRadius: makeEdge(seed),
    heightAt: height,
    rocks,
    bushes,
    extraObstacles: [
      ...palms.map((p) => ({ x: p.x, z: p.z, r: 0.28 })),
      { x: castle.x, z: castle.z, r: 0.5 },
      ...logs.map((g) => ({ x: g.x, z: g.z, r: 0.45 })),
    ],
    palette: { a: '#a6d98c', b: '#8fcb7e', light: '#bfe6a0', edge: '#86c078' },
    surface: (x, z) => ({ sand: sandAt(x, z) }),
    grassCount: 230,
    flowerCount: 30,
    flowerColors: ['#ffe08f', '#ffffff', '#ffc8a2'],
    strata: ['#d9b48a', '#e8c79c', '#efd5ab', '#e7c9a0', '#c9ab94', '#ad958c'],
    features: { palms, shells, castle, logs },
  });
  layout.plan = (_x, _z, r) => {
    const s = sandSpot(r);
    if (!s) return null;
    return { path: [s], act: r() < 0.5 ? 'dig' : 'bask', face: r() * Math.PI * 2 };
  };
  return layout;
}

// ---------------------------------------------------------------- mushroom glade
function mushroomGlade(): IslandLayout {
  const seed = 7;
  const rand = mulberry32(7007);
  const base = makeBase(seed);
  const giants: GiantMushroom[] = [
    { x: 1.95, z: -1.6, stemH: 1.15, stemR: 0.26, capR: 1.05, cap: '#ee7f72', spots: '#fff6ea' },
    { x: -0.45, z: 2.45, stemH: 0.95, stemR: 0.24, capR: 0.92, cap: '#c4a0ea', spots: '#fbf3ff' },
    { x: 3.3, z: 1.75, stemH: 1.35, stemR: 0.28, capR: 1.12, cap: '#f6aa62', spots: '#fff4e0' },
    { x: -1.45, z: -2.45, stemH: 0.85, stemR: 0.22, capR: 0.82, cap: '#7fcfc0', spots: '#effffb' },
    { x: 1.15, z: 3.95, stemH: 0.9, stemR: 0.22, capR: 0.8, cap: '#f291b4', spots: '#fff0f5' },
  ];
  const giantR = (g: GiantMushroom) => g.capR * 0.82;
  const taken: Circle[] = giants.map((g) => ({ x: g.x, z: g.z, r: giantR(g) + 0.55 }));
  const bushes: BushSpot[] = scatter(rand, 4, { rMin: 1.5, rMax: 4.9, gap: 0.4, size: () => 0.3 + rand() * 0.1, taken }).map(
    (c, i) => ({ ...c, seed: 160 + i, tint: i % 2 ? 'sage' : 'green' }),
  );
  const rocks: RockSpot[] = scatter(rand, 4, { rMin: 1.5, rMax: 4.9, gap: 0.3, size: () => 0.18 + rand() * 0.14, taken }).map(
    (c, i) => ({ ...c, h: c.r * 0.7, seed: 170 + i }),
  );
  const trees: TreeSpot[] = scatter(rand, 2, { rMin: 3.6, rMax: 4.6, gap: 0.8, size: () => 0.45, taken }).map((c) => ({
    ...c,
    s: 0.95,
    kind: 'pine',
  }));
  const giantCircles = giants.map((g) => ({ x: g.x, z: g.z, r: giantR(g) }));
  const layout = finish({
    kind: 'mushroom',
    edgeRadius: makeEdge(seed),
    heightAt: base,
    trees,
    rocks,
    bushes,
    mushrooms: [...smallMushrooms(rand, 22, giantCircles, 0.7), ...smallMushrooms(rand, 6, rocks, 0.3)],
    extraObstacles: giantCircles,
    palette: { a: '#97cb8a', b: '#80bb7c', light: '#acd99b', edge: '#70ae70' },
    surface(x, z) {
      return { moss: smoothstep(0.1, 0.8, snoise(x * 0.8, 2.1, z * 0.8)) * 0.6 };
    },
    grassCount: 420,
    flowerCount: 90,
    flowerColors: ['#c9b5f2', '#b8d8ff', '#ffffff', '#e2c6ff'],
    features: { giants },
  });
  layout.plan = (_x, _z, r) => {
    const g = pick(r, giants);
    const s = around(r, g.x, g.z, giantR(g) + PANDA_RADIUS + 0.15);
    const plan: LocalPlan = {
      path: [s],
      act: 'bounce',
      face: headingTo(s.x, s.z, g.x, g.z),
      aux: { x: g.x, z: g.z, y: g.stemH + g.capR * 0.58 },
    };
    return plan;
  };
  return layout;
}

const BUILDERS: Record<IsletTerrain, () => IslandLayout> = {
  forest,
  hills,
  waterfall,
  pond: lilyPond,
  blossom,
  beach,
  mushroom: mushroomGlade,
};

const cache = new Map<IsletTerrain, IslandLayout>();

/** The (cached) layout for an islet terrain. */
export function isletLayout(kind: IsletTerrain): IslandLayout {
  let l = cache.get(kind);
  if (!l) {
    l = BUILDERS[kind]();
    cache.set(kind, l);
  }
  return l;
}
