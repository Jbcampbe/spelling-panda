import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { merge, piece, trs } from '../geom';
import { getDecorMaterial } from '../materials';
import { mulberry32 } from '../random';
import type { Bridge, WorldEnv } from './env';
import { BRIDGE_HALF_WIDTH } from './slots';

const PLANK_GAP = 0.3;
const ROPE_H = 0.56;
const POST_H = 0.78;
const ROPE_SEGS = 40;
const ROPE_RADIAL = 6;

interface BuiltBridge {
  bridge: Bridge;
  planks: THREE.InstancedMesh;
  matrices: THREE.Matrix4[];
  ropes: THREE.Mesh;
  homePosts: THREE.Mesh;
  isletPosts: THREE.Mesh;
}

let plankGeo: THREE.BufferGeometry | null = null;
function getPlankGeometry(): THREE.BufferGeometry {
  if (!plankGeo) {
    const box = new THREE.BoxGeometry(0.24, 0.07, BRIDGE_HALF_WIDTH * 2, 2, 1, 3);
    plankGeo = merge([
      piece(box, trs(0, 0, 0), (p) => new THREE.Color(p.y > 0 ? '#d8b08a' : '#a98366')),
    ]);
  }
  return plankGeo;
}

function postsAt(b: Bridge, s: number, heightAt: (x: number, z: number) => number): THREE.BufferGeometry {
  const post = new THREE.CylinderGeometry(0.06, 0.075, POST_H, 10);
  const cap = new THREE.SphereGeometry(0.085, 10, 8);
  const parts: THREE.BufferGeometry[] = [];
  const nx = -b.dz;
  const nz = b.dx;
  for (const side of [-1, 1]) {
    const x = b.ax + b.dx * s + nx * side * (BRIDGE_HALF_WIDTH + 0.02);
    const z = b.az + b.dz * s + nz * side * (BRIDGE_HALF_WIDTH + 0.02);
    const y = heightAt(x, z);
    parts.push(piece(post, trs(x, y + POST_H / 2 - 0.08, z), '#9c7863'));
    parts.push(piece(cap, trs(x, y + POST_H - 0.05, z), '#b8917a'));
  }
  post.dispose();
  cap.dispose();
  return merge(parts);
}

function buildBridge(b: Bridge, env: WorldEnv): BuiltBridge {
  const rnd = mulberry32(Math.round(b.ax * 1000) ^ 0x5a5a);
  const heightAt = env.heightAt;
  const start = -0.45;
  const end = b.deckLen + 0.45;
  const count = Math.ceil((end - start) / PLANK_GAP);
  const yaw = Math.atan2(-b.dz, b.dx);
  const matrices: THREE.Matrix4[] = [];
  const colors: THREE.Color[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (let i = 0; i <= count; i++) {
    const s = start + (i / count) * (end - start);
    const x = b.ax + b.dx * s;
    const z = b.az + b.dz * s;
    const y = heightAt(x, z) + 0.04;
    const y2 = heightAt(x + b.dx * 0.1, z + b.dz * 0.1) + 0.04;
    const slope = Math.atan2(y2 - y, 0.1);
    q.setFromEuler(e.set(0, yaw + (rnd() - 0.5) * 0.06, slope + (rnd() - 0.5) * 0.04, 'YXZ'));
    matrices.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.clone(), new THREE.Vector3(1, 1, 1)));
    const k = 0.9 + rnd() * 0.18;
    colors.push(new THREE.Color(k, k * 0.98, k * 0.95));
  }
  const planks = new THREE.InstancedMesh(getPlankGeometry(), getDecorMaterial(), matrices.length);
  matrices.forEach((m, i) => {
    planks.setMatrixAt(i, m);
    planks.setColorAt(i, colors[i]);
  });
  planks.castShadow = true;
  planks.receiveShadow = true;
  planks.computeBoundingSphere();

  // Rope rails on both sides, sagging between the end posts.
  const ropeParts: THREE.BufferGeometry[] = [];
  const nx = -b.dz;
  const nz = b.dx;
  for (const side of [-1, 1]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const s = -0.25 + t * (b.deckLen + 0.5);
      const x = b.ax + b.dx * s + nx * side * (BRIDGE_HALF_WIDTH + 0.02);
      const z = b.az + b.dz * s + nz * side * (BRIDGE_HALF_WIDTH + 0.02);
      const deck = heightAt(b.ax + b.dx * s, b.az + b.dz * s);
      pts.push(new THREE.Vector3(x, deck + ROPE_H + 0.12 - Math.sin(Math.PI * t) * 0.12, z));
    }
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), ROPE_SEGS, 0.028, ROPE_RADIAL, false);
    ropeParts.push(piece(tube, new THREE.Matrix4(), '#e6cfae'));
    tube.dispose();
  }
  // Keep both ropes in one index buffer ordered along the bridge so a draw range "grows" them.
  const ropeGeo = interleaveRopes(ropeParts);
  const ropes = new THREE.Mesh(ropeGeo, getDecorMaterial());
  ropes.castShadow = true;

  const homePosts = new THREE.Mesh(postsAt(b, -0.25, heightAt), getDecorMaterial());
  const isletPosts = new THREE.Mesh(postsAt(b, b.deckLen + 0.25, heightAt), getDecorMaterial());
  homePosts.castShadow = isletPosts.castShadow = true;
  return { bridge: b, planks, matrices, ropes, homePosts, isletPosts };
}

/** Merge two ropes so that index i of the result walks both ropes from start to end together. */
function interleaveRopes(ropes: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = merge(ropes);
  const index = merged.index!;
  const per = index.count / ropes.length;
  const perSeg = ROPE_RADIAL * 6;
  const out: number[] = [];
  for (let s = 0; s < ROPE_SEGS; s++) {
    for (let r = 0; r < ropes.length; r++) {
      for (let k = 0; k < perSeg; k++) out.push(index.getX(r * per + s * perSeg + k));
    }
  }
  merged.setIndex(out);
  return merged;
}

const tmpM = new THREE.Matrix4();
const tmpP = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3();

export interface BridgesProps {
  env: WorldEnv;
  /** 0..1 build progress of the bridge to islet `i` (1 = finished), read every frame. */
  build: (islet: number) => number;
  /** Called once per plank as it is laid. */
  onPlank?: () => void;
}

/** The wooden rope bridges joining each islet to the home island. */
export function Bridges({ env, build, onPlank }: BridgesProps) {
  const built = useMemo(() => env.bridges.map((b) => buildBridge(b, env)), [env]);
  const laid = useMemo(() => new Map<number, number>(), []);

  useFrame(() => {
    for (const bb of built) {
      const p = Math.max(0, Math.min(1, build(bb.bridge.islet)));
      const total = bb.matrices.length;
      const exact = p * total;
      const n = Math.min(total, Math.ceil(exact));
      const before = laid.get(bb.bridge.islet) ?? -1;
      if (before !== n) {
        if (before >= 0 && n > before && p < 1) onPlank?.();
        laid.set(bb.bridge.islet, n);
      }
      bb.planks.count = n;
      if (p < 1) {
        for (let i = Math.max(0, n - 4); i < n; i++) {
          // The newest planks drop into place.
          const k = Math.max(0, Math.min(1, exact - i));
          bb.matrices[i].decompose(tmpP, tmpQ, tmpS);
          tmpP.y += (1 - k) * 0.6;
          tmpS.setScalar(0.3 + 0.7 * k);
          bb.planks.setMatrixAt(i, tmpM.compose(tmpP, tmpQ, tmpS));
        }
      } else if (bb.planks.userData.done !== true) {
        bb.matrices.forEach((m, i) => bb.planks.setMatrixAt(i, m));
      }
      bb.planks.userData.done = p >= 1;
      bb.planks.instanceMatrix.needsUpdate = true;
      bb.homePosts.visible = p > 0;
      bb.isletPosts.visible = p > 0.97;
      bb.ropes.visible = p > 0;
      bb.ropes.geometry.setDrawRange(0, Math.ceil(p * ROPE_SEGS) * 2 * ROPE_RADIAL * 6);
    }
  });

  return (
    <group>
      {built.map((bb) => (
        <group key={bb.bridge.islet}>
          <primitive object={bb.planks} dispose={null} />
          <primitive object={bb.ropes} dispose={null} />
          <primitive object={bb.homePosts} dispose={null} />
          <primitive object={bb.isletPosts} dispose={null} />
        </group>
      ))}
    </group>
  );
}
