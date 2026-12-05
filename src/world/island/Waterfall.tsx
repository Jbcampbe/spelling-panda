import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { createPuffs } from '../herd/effects';
import { worldUniforms } from '../materials';
import type { IslandLayout } from './layout';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform float uSpeed;
uniform float uFade;
uniform vec3 uWater;
uniform vec3 uFoam;
varying vec2 vUv;
void main() {
  float across = abs(vUv.x - 0.5) * 2.0;
  float flow = vUv.y * 9.0 - uTime * uSpeed;
  float streak = sin(flow * 3.1 + sin(vUv.x * 13.0) * 1.6) * 0.5 + 0.5;
  streak = smoothstep(0.55, 0.95, streak);
  vec3 col = mix(uWater, uFoam, streak * 0.75 + smoothstep(0.6, 1.0, across) * 0.35);
  float a = (1.0 - smoothstep(0.82, 1.0, across)) * 0.88;
  a *= 1.0 - smoothstep(1.0 - uFade, 1.0, vUv.y);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function flowMaterial(speed: number, fade: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uTime: worldUniforms.uTime,
      uSpeed: { value: speed },
      uFade: { value: fade },
      uWater: { value: new THREE.Color('#7fd0e6') },
      uFoam: { value: new THREE.Color('#ffffff') },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/** A ribbon along `points` (uv.y runs along it, 0 at the start), `width` wide, facing `side`. */
function ribbon(points: THREE.Vector3[], width: (t: number) => number, side: (i: number) => THREE.Vector3): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let len = 0;
  const lens = points.map((p, i) => (i === 0 ? 0 : (len += p.distanceTo(points[i - 1]))));
  points.forEach((p, i) => {
    const t = i / (points.length - 1);
    const s = side(i).multiplyScalar(width(t) / 2);
    pos.push(p.x - s.x, p.y - s.y, p.z - s.z, p.x + s.x, p.y + s.y, p.z + s.z);
    const v = lens[i] / Math.max(1e-3, len);
    uv.push(0, v, 1, v);
    if (i > 0) {
      const a = (i - 1) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** The waterfall islet's falls: off the cliff into the pool, the stream, and over the edge. */
export function Waterfall({ layout, animate }: { layout: IslandLayout; animate: boolean }) {
  const falls = layout.features.falls!;
  const { heightAt } = layout;
  const parts = useMemo(() => {
    const up = new THREE.Vector3(0, 1, 0);
    // Off the cliff into the pool, bulging out a little.
    const top = new THREE.Vector3(falls.top.x, falls.top.y, falls.top.z);
    const bottom = new THREE.Vector3(falls.pool.x + falls.pool.r * 0.55, falls.pool.level + 0.01, falls.top.z);
    const fallPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const p = top.clone().lerp(bottom, t);
      p.x -= Math.sin(Math.PI * t) * 0.22 + t * t * 0.05;
      p.y = top.y + (bottom.y - top.y) * (t * 0.35 + t * t * 0.65);
      fallPts.push(p);
    }
    const fall = ribbon(fallPts, (t) => 0.62 + t * 0.25, () => new THREE.Vector3(0, 0, 1));

    // The stream from the pool to the rim, just above its carved bed.
    const src = falls.stream;
    const streamPts: THREE.Vector3[] = [];
    for (let i = 0; i < src.length - 1; i++) {
      for (let k = 0; k < 6; k++) {
        const t = k / 6;
        const x = src[i].x + (src[i + 1].x - src[i].x) * t;
        const z = src[i].z + (src[i + 1].z - src[i].z) * t;
        streamPts.push(new THREE.Vector3(x, heightAt(x, z) + 0.045, z));
      }
    }
    // End right at the lip, where it pours over.
    const ea = falls.edgeAngle;
    const er = layout.edgeRadius(ea);
    const lip = new THREE.Vector3(Math.cos(ea) * (er - 0.05), 0, Math.sin(ea) * (er - 0.05));
    lip.y = heightAt(Math.cos(ea) * (er - 0.4), Math.sin(ea) * (er - 0.4)) + 0.02;
    streamPts.push(lip);
    const streamSide = (i: number) => {
      const a = streamPts[Math.max(0, i - 1)];
      const b = streamPts[Math.min(streamPts.length - 1, i + 1)];
      return b.clone().sub(a).cross(up).normalize();
    };
    const stream = ribbon(streamPts, () => 0.34, streamSide);

    // Over the edge and down into the clouds.
    const out = new THREE.Vector3(Math.cos(ea), 0, Math.sin(ea));
    const dropPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      dropPts.push(lip.clone().addScaledVector(out, Math.sqrt(t) * 0.9 + 0.05).add(new THREE.Vector3(0, -t * t * 2 - t * 8, 0)));
    }
    const side = new THREE.Vector3(-out.z, 0, out.x);
    const drop = ribbon(dropPts, (t) => 0.38 + t * 0.35, () => side.clone());
    return {
      fall,
      stream,
      drop,
      fallMat: flowMaterial(1.6, 0.05),
      streamMat: flowMaterial(0.9, 0.02),
      dropMat: flowMaterial(1.5, 0.45),
      mistAt: bottom,
    };
  }, [falls, heightAt, layout]);

  // Spray where the falls hit the pool.
  const mist = useMemo(() => createPuffs(36), []);
  const next = useRef(0);
  useFrame((state, delta) => {
    if (animate) {
      next.current -= delta;
      if (next.current <= 0) {
        next.current = 0.16;
        const m = parts.mistAt;
        mist.burst(m.x + (Math.random() - 0.5) * 0.3, m.y + 0.05, m.z + (Math.random() - 0.5) * 0.5, 2, 0.5, 0.9);
      }
    }
    mist.update(Math.min(0.1, delta));
    void state;
  });

  return (
    <group>
      <mesh geometry={parts.fall} material={parts.fallMat} renderOrder={2} />
      <mesh geometry={parts.stream} material={parts.streamMat} renderOrder={2} />
      <mesh geometry={parts.drop} material={parts.dropMat} renderOrder={2} />
      <primitive object={mist.mesh} dispose={null} />
    </group>
  );
}
