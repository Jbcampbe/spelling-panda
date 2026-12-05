/**
 * Static decor merged into a single vertex-coloured mesh per island (one draw call): rounded
 * trees, bushes, rocks, mushrooms, pond pebbles and lily pads, plus each terrain's features
 * (giant mushrooms, palms, reeds, logs, shells, a sandcastle, the hilltop flag). Vertex colours
 * carry a soft top-light gradient plus contact darkening near the ground (baked AO feel).
 */
import * as THREE from 'three';
import { merge, piece, snoise, trs } from '../geom';
import { mulberry32, smoothstep } from '../random';
import type { IslandLayout, TreeKind } from './layout';

const FOLIAGE: Record<TreeKind, [string, string]> = {
  green: ['#6fb36d', '#b4e08f'],
  blossom: ['#eea0b6', '#ffd9e2'],
  mint: ['#6fbf9d', '#bdebc9'],
  pine: ['#4f9a68', '#8fcf8c'],
};
const BUSH: Record<string, [string, string]> = {
  green: ['#78b96e', '#b9e293'],
  sage: ['#8fb68a', '#cde2b6'],
  berry: ['#7fb873', '#bfe39a'],
};

/** Gradient paint: dark underside → light crown, with ground contact AO. */
function makeGradient(heightAt: (x: number, z: number) => number) {
  return function gradient(dark: string, light: string, aoStrength = 0.35) {
    const cd = new THREE.Color(dark);
    const cl = new THREE.Color(light);
    return (p: THREE.Vector3, n: THREE.Vector3) => {
      const t = smoothstep(-0.6, 0.9, n.y * 0.8 + 0.15 * snoise(p.x * 3, p.y * 3, p.z * 3));
      const c = cd.clone().lerp(cl, t);
      const h = p.y - heightAt(p.x, p.z);
      return c.multiplyScalar(1 - aoStrength * (1 - smoothstep(0.0, 0.45, h)));
    };
  };
}

function lumpy(detail: number, seed: number, amount: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const merged = new THREE.BufferGeometry();
  // Icosahedron is non-indexed; weld vertices so displacement keeps it watertight.
  const pos = g.attributes.position as THREE.BufferAttribute;
  const map = new Map<string, number>();
  const verts: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
    let j = map.get(key);
    if (j === undefined) {
      const n = snoise(x * 2.1 + seed, y * 2.1 - seed, z * 2.1 + seed * 0.5);
      const k = 1 + n * amount;
      j = verts.length / 3;
      verts.push(x * k, y * k, z * k);
      map.set(key, j);
    }
    idx.push(j);
  }
  merged.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  merged.setIndex(idx);
  merged.computeVertexNormals();
  g.dispose();
  return merged;
}

export function buildStaticDecor(layout: IslandLayout): THREE.BufferGeometry {
  const { heightAt } = layout;
  const gradient = makeGradient(heightAt);
  const parts: THREE.BufferGeometry[] = [];
  const sphere = new THREE.SphereGeometry(1, 22, 16);
  const smallSphere = new THREE.SphereGeometry(1, 14, 10);

  // ---- Trees ----
  for (const [i, t] of layout.trees.entries()) {
    const rnd = mulberry32(100 + i);
    const y0 = heightAt(t.x, t.z);
    const s = t.s;
    const trunkH = 1.05 * s;
    const trunk = new THREE.CylinderGeometry(0.1 * s, 0.17 * s, trunkH, 12, 4);
    parts.push(
      piece(trunk, trs(t.x, y0 + trunkH / 2 - 0.05, t.z), gradient('#8d6a55', '#b8917a', 0.3)),
    );
    // Root flare.
    parts.push(piece(smallSphere, trs(t.x, y0, t.z, 0.24 * s, 0.1 * s, 0.24 * s), '#9c7863'));
    const [dark, light] = FOLIAGE[t.kind];
    if (t.kind === 'pine') {
      // Stacked soft cones.
      const tiers = 3;
      for (let k = 0; k < tiers; k++) {
        const w = (0.78 - k * 0.19) * s;
        const h = (0.85 - k * 0.12) * s;
        const cone = new THREE.ConeGeometry(1, 1, 18, 3);
        parts.push(
          piece(
            cone,
            trs(t.x, y0 + trunkH * 0.55 + k * 0.5 * s + h / 2, t.z, w, h, w, 0, rnd() * 6, 0),
            gradient(dark, light, 0),
          ),
        );
        cone.dispose();
      }
      continue;
    }
    const crownY = y0 + trunkH + 0.35 * s;
    const blobs = [
      [0, 0.2, 0, 0.72],
      [0.42, -0.05, 0.18, 0.52],
      [-0.38, -0.02, -0.12, 0.55],
      [0.05, -0.1, -0.42, 0.5],
      [-0.1, 0.62, 0.08, 0.46],
    ];
    for (const [bx, by, bz, br] of blobs) {
      const j = 0.9 + rnd() * 0.2;
      parts.push(
        piece(
          sphere,
          trs(
            t.x + bx * s,
            crownY + by * s,
            t.z + bz * s,
            br * s * j,
            br * s * j * 0.92,
            br * s * j,
          ),
          gradient(dark, light, 0),
        ),
      );
    }
  }

  // ---- Bushes ----
  for (const b of layout.bushes) {
    const rnd = mulberry32(200 + b.seed);
    const y0 = heightAt(b.x, b.z);
    const [dark, light] = BUSH[b.tint];
    const n = 3 + Math.floor(rnd() * 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd();
      const d = i === 0 ? 0 : b.r * 0.55;
      const r = b.r * (i === 0 ? 0.85 : 0.6 + rnd() * 0.15);
      parts.push(
        piece(
          sphere,
          trs(b.x + Math.cos(a) * d, y0 + r * 0.55, b.z + Math.sin(a) * d, r, r * 0.82, r),
          gradient(dark, light),
        ),
      );
    }
    if (b.tint === 'berry') {
      for (let i = 0; i < 7; i++) {
        const a = rnd() * Math.PI * 2;
        const el = 0.3 + rnd() * 0.8;
        const r = b.r * 0.86;
        parts.push(
          piece(
            smallSphere,
            trs(
              b.x + Math.cos(a) * Math.cos(el) * r,
              y0 + 0.3 + Math.sin(el) * r * 0.7,
              b.z + Math.sin(a) * Math.cos(el) * r,
              0.045,
            ),
            '#f08ea0',
          ),
        );
      }
    }
  }

  // ---- Rocks ----
  for (const r of layout.rocks) {
    const y0 = heightAt(r.x, r.z);
    const g = lumpy(2, r.seed * 1.7, 0.16);
    parts.push(
      piece(
        g,
        trs(r.x, y0 + r.h * 0.35, r.z, r.r, r.h, r.r * 0.85, 0, r.seed, 0),
        gradient('#a9a39f', '#e7e1da', 0.25),
      ),
    );
    g.dispose();
  }

  // ---- Mushrooms ----
  const stem = new THREE.CylinderGeometry(0.035, 0.045, 0.14, 10);
  const cap = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  for (const m of layout.mushrooms) {
    const y0 = heightAt(m.x, m.z);
    parts.push(piece(stem, trs(m.x, y0 + 0.07 * m.s, m.z, m.s), '#fbf1e2'));
    parts.push(
      piece(
        cap,
        trs(m.x, y0 + 0.13 * m.s, m.z, 0.1 * m.s, 0.075 * m.s, 0.1 * m.s),
        gradient('#e8877c', '#f7b2a3', 0),
      ),
    );
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + m.x;
      parts.push(
        piece(
          smallSphere,
          trs(
            m.x + Math.cos(a) * 0.055 * m.s,
            y0 + 0.19 * m.s,
            m.z + Math.sin(a) * 0.055 * m.s,
            0.017 * m.s,
            0.008 * m.s,
            0.017 * m.s,
          ),
          '#fff6ea',
        ),
      );
    }
  }

  // ---- Pond pebbles, lily pads and lotus flowers ----
  const pad = new THREE.CylinderGeometry(1, 1, 1, 24, 1, false, 0.3, Math.PI * 2 - 0.6);
  for (const [pi, pond] of layout.ponds.entries()) {
    const rnd = mulberry32(77 + pi * 13);
    const pebbles = Math.round(26 * (pond.r / 1.25));
    for (let i = 0; i < pebbles; i++) {
      const a = (i / pebbles) * Math.PI * 2 + rnd() * 0.15;
      const d = pond.r * (1.04 + rnd() * 0.12);
      const x = pond.x + Math.cos(a) * d;
      const z = pond.z + Math.sin(a) * d;
      const s = 0.06 + rnd() * 0.07;
      parts.push(
        piece(
          smallSphere,
          trs(x, heightAt(x, z) + s * 0.15, z, s, s * 0.55, s * 0.85, 0, a, 0),
          gradient('#b9b2ad', '#f2ede6', 0.15),
        ),
      );
    }
    for (let i = 0; i < pond.lilies; i++) {
      // The first three match the original home pond exactly.
      const preset = [
        [-0.35, 0.25, 0.22, 0.4],
        [0.4, -0.3, 0.18, 2.2],
        [0.1, 0.55, 0.15, 4.1],
      ][i];
      let x: number;
      let z: number;
      let r: number;
      let rot: number;
      if (preset && pi === 0 && layout.kind === 'home')
        [x, z, r, rot] = [pond.x + preset[0], pond.z + preset[1], preset[2], preset[3]];
      else {
        const a = rnd() * Math.PI * 2;
        const d = Math.sqrt(rnd()) * pond.r * 0.72;
        [x, z, r, rot] = [
          pond.x + Math.cos(a) * d,
          pond.z + Math.sin(a) * d,
          0.15 + rnd() * 0.1,
          rnd() * 6.3,
        ];
      }
      parts.push(
        piece(
          pad,
          trs(x, pond.level + 0.012, z, r, 0.018, r, 0, rot, 0),
          gradient('#6fb779', '#a6dc96', 0),
        ),
      );
      if (i % 3 !== 0) continue;
      const petal = i % 2 ? '#fff4f7' : '#f9c3d2';
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        parts.push(
          piece(
            smallSphere,
            trs(
              x + Math.cos(a) * 0.05,
              pond.level + 0.07,
              z + Math.sin(a) * 0.05,
              0.05,
              0.035,
              0.03,
              0.5,
              -a,
              0,
            ),
            petal,
          ),
        );
      }
      parts.push(piece(smallSphere, trs(x, pond.level + 0.09, z, 0.03), '#ffe08a'));
    }
  }
  pad.dispose();

  buildFeatures(layout, parts, gradient, sphere, smallSphere);
  return merge(parts);
}

type Gradient = ReturnType<typeof makeGradient>;

/** Kind-specific features of an islet. */
function buildFeatures(
  layout: IslandLayout,
  parts: THREE.BufferGeometry[],
  gradient: Gradient,
  sphere: THREE.BufferGeometry,
  smallSphere: THREE.BufferGeometry,
): void {
  const { heightAt, features: f } = layout;
  const rnd = mulberry32(991);

  // Hilltop flag.
  if (f.peak) {
    const x = f.peak.x + 0.55;
    const z = f.peak.z - 0.4;
    const y0 = heightAt(x, z);
    const pole = new THREE.CylinderGeometry(0.025, 0.03, 1.0, 8);
    parts.push(piece(pole, trs(x, y0 + 0.5, z), '#d9c2a8'));
    parts.push(piece(smallSphere, trs(x, y0 + 1.02, z, 0.05), '#ffd36b'));
    const flag = new THREE.ConeGeometry(0.2, 0.42, 3);
    parts.push(
      piece(
        flag,
        trs(x + 0.2, y0 + 0.82, z, 1, 1, 0.22, 0, 0, -Math.PI / 2),
        gradient('#ff8fa3', '#ffb3c1', 0),
      ),
    );
    pole.dispose();
    flag.dispose();
  }

  // Logs (forest, beach driftwood).
  for (const g of f.logs ?? []) {
    const y0 = heightAt(g.x, g.z);
    const log = new THREE.CylinderGeometry(g.r, g.r * 1.05, g.len, 14, 1);
    const drift = layout.kind === 'beach';
    parts.push(
      piece(
        log,
        trs(g.x, y0 + g.r * 0.8, g.z, 1, 1, 1, 0, g.rot, Math.PI / 2),
        drift ? gradient('#bfa58f', '#e6d6c4', 0.2) : gradient('#8d6a55', '#b8917a', 0.3),
      ),
    );
    const ring = new THREE.CylinderGeometry(g.r * 0.92, g.r * 0.92, 0.02, 14);
    for (const side of [-1, 1]) {
      const ex = g.x + Math.cos(g.rot) * (g.len / 2) * side;
      const ez = g.z - Math.sin(g.rot) * (g.len / 2) * side;
      parts.push(
        piece(
          ring,
          trs(ex, y0 + g.r * 0.8, ez, 1, 1, 1, 0, g.rot, Math.PI / 2),
          drift ? '#f1e6d6' : '#e7c9a3',
        ),
      );
    }
    if (!drift) {
      for (let i = 0; i < 3; i++) {
        const t = (i - 1) * 0.3 * g.len;
        parts.push(
          piece(
            smallSphere,
            trs(
              g.x + Math.cos(g.rot) * t,
              y0 + g.r * 1.7,
              g.z - Math.sin(g.rot) * t,
              0.09,
              0.04,
              0.09,
            ),
            gradient('#6f9f5d', '#a6d17f', 0),
          ),
        );
      }
    }
    log.dispose();
    ring.dispose();
  }

  // Giant mushrooms.
  for (const g of f.giants ?? []) {
    const y0 = heightAt(g.x, g.z);
    const stem = new THREE.CylinderGeometry(g.stemR * 0.85, g.stemR * 1.15, g.stemH, 16, 3);
    parts.push(piece(stem, trs(g.x, y0 + g.stemH / 2, g.z), gradient('#efe2cf', '#fff9ef', 0.3)));
    parts.push(
      piece(sphere, trs(g.x, y0 + 0.05, g.z, g.stemR * 1.5, 0.12, g.stemR * 1.5), '#efe2cf'),
    );
    // Gills under the cap.
    parts.push(
      piece(
        sphere,
        trs(g.x, y0 + g.stemH - 0.02, g.z, g.capR * 0.92, 0.06, g.capR * 0.92),
        '#f6e7d5',
      ),
    );
    const cap = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    parts.push(
      piece(
        cap,
        trs(g.x, y0 + g.stemH - 0.04, g.z, g.capR, g.capR * 0.62, g.capR),
        gradient(g.cap, g.cap, 0),
      ),
    );
    cap.dispose();
    const spots = 7;
    for (let i = 0; i < spots; i++) {
      const a = (i / spots) * Math.PI * 2 + rnd() * 0.4;
      const el = 0.35 + rnd() * 0.55;
      const sx = Math.cos(a) * Math.cos(el) * g.capR;
      const sz = Math.sin(a) * Math.cos(el) * g.capR;
      const sy = Math.sin(el) * g.capR * 0.62;
      const r = g.capR * (0.1 + rnd() * 0.06);
      parts.push(
        piece(
          smallSphere,
          trs(g.x + sx, y0 + g.stemH - 0.04 + sy, g.z + sz, r, r * 0.35, r),
          g.spots,
        ),
      );
    }
    parts.push(
      piece(
        smallSphere,
        trs(
          g.x,
          y0 + g.stemH - 0.04 + g.capR * 0.62,
          g.z,
          g.capR * 0.16,
          g.capR * 0.05,
          g.capR * 0.16,
        ),
        g.spots,
      ),
    );
  }

  // Reeds (cattails) around the lily pond.
  for (const [i, r] of (f.reeds ?? []).entries()) {
    const y0 = heightAt(r.x, r.z);
    const h = 0.55 + ((i * 37) % 10) * 0.035;
    const lean = ((i * 53) % 7) * 0.03 - 0.09;
    const stalk = new THREE.CylinderGeometry(0.012, 0.016, h, 5);
    parts.push(piece(stalk, trs(r.x, y0 + h / 2, r.z, 1, 1, 1, lean, 0, -lean), '#6fae62'));
    if (i % 2 === 0)
      parts.push(
        piece(
          smallSphere,
          trs(r.x - lean * h, y0 + h * 0.86, r.z + lean * h, 0.03, 0.09, 0.03),
          '#9a6b4f',
        ),
      );
    stalk.dispose();
  }

  // Palm trees.
  for (const p of f.palms ?? []) {
    const y0 = heightAt(p.x, p.z);
    const segs = 6;
    const seg = new THREE.CylinderGeometry(0.085 * p.s, 0.11 * p.s, 0.36 * p.s, 10, 1);
    let x = p.x;
    let y = y0;
    let z = p.z;
    const dx = Math.cos(p.rot);
    const dz = Math.sin(p.rot);
    for (let i = 0; i < segs; i++) {
      const tilt = p.lean * (0.3 + (i / segs) * 1.1);
      const step = 0.33 * p.s;
      x += dx * Math.sin(tilt) * step;
      z += dz * Math.sin(tilt) * step;
      y += Math.cos(tilt) * step;
      parts.push(
        piece(
          seg,
          trs(x, y - step / 2, z, 1 - i * 0.05, 1, 1 - i * 0.05, dz * tilt, 0, -dx * tilt),
          gradient('#b88f6a', '#dcb98f', 0),
        ),
      );
    }
    const leaf = new THREE.SphereGeometry(1, 12, 6);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + p.rot;
      const lx = Math.cos(a);
      const lz = Math.sin(a);
      parts.push(
        piece(
          leaf,
          trs(
            x + lx * 0.42 * p.s,
            y - 0.08 * p.s,
            z + lz * 0.42 * p.s,
            0.5 * p.s,
            0.045 * p.s,
            0.14 * p.s,
            0,
            -a,
            -0.45,
          ),
          gradient('#4fa860', '#9ad884', 0),
        ),
      );
    }
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + p.rot;
      parts.push(
        piece(
          smallSphere,
          trs(x + Math.cos(a) * 0.09, y - 0.13 * p.s, z + Math.sin(a) * 0.09, 0.075 * p.s),
          '#8a6a4a',
        ),
      );
    }
    seg.dispose();
    leaf.dispose();
  }

  // Shells and starfish.
  const shell = new THREE.ConeGeometry(1, 1, 9, 1);
  for (const s of f.shells ?? []) {
    const y0 = heightAt(s.x, s.z);
    if (s.kind === 'star') {
      for (let k = 0; k < 5; k++) {
        const a = s.rot + (k / 5) * Math.PI * 2;
        parts.push(
          piece(
            smallSphere,
            trs(
              s.x + Math.cos(a) * 0.06,
              y0 + 0.015,
              s.z + Math.sin(a) * 0.06,
              0.07,
              0.022,
              0.03,
              0,
              -a,
              0,
            ),
            s.color,
          ),
        );
      }
      parts.push(piece(smallSphere, trs(s.x, y0 + 0.02, s.z, 0.04, 0.025, 0.04), s.color));
    } else {
      parts.push(
        piece(
          shell,
          trs(s.x, y0 + 0.03, s.z, 0.07, 0.1, 0.05, Math.PI / 2, s.rot, 0),
          gradient(s.color, '#ffffff', 0),
        ),
      );
    }
  }
  shell.dispose();

  // A little sandcastle.
  if (f.castle) {
    const { x, z } = f.castle;
    const y0 = heightAt(x, z);
    const sand = gradient('#e2c18e', '#f8e3ba', 0.25);
    const keep = new THREE.CylinderGeometry(0.26, 0.32, 0.34, 16);
    parts.push(piece(keep, trs(x, y0 + 0.15, z), sand));
    const tower = new THREE.CylinderGeometry(0.1, 0.12, 0.34, 12);
    const roof = new THREE.ConeGeometry(0.12, 0.16, 12);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.4;
      const tx = x + Math.cos(a) * 0.3;
      const tz = z + Math.sin(a) * 0.3;
      parts.push(piece(tower, trs(tx, y0 + 0.17, tz), sand));
      parts.push(piece(roof, trs(tx, y0 + 0.41, tz), sand));
    }
    const pole = new THREE.CylinderGeometry(0.008, 0.008, 0.22, 5);
    parts.push(piece(pole, trs(x, y0 + 0.43, z), '#d9c2a8'));
    const flag = new THREE.ConeGeometry(0.06, 0.12, 3);
    parts.push(piece(flag, trs(x + 0.06, y0 + 0.5, z, 1, 1, 0.2, 0, 0, -Math.PI / 2), '#ff8fa3'));
    for (const g of [keep, tower, roof, pole, flag]) g.dispose();
  }
}
