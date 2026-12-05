import { useMemo } from 'react';
import * as THREE from 'three';
import { worldUniforms } from '../materials';
import { mulberry32 } from '../random';

const VERT = /* glsl */ `
attribute vec4 aSource; // crown x, y, z, radius
attribute vec3 aSeed;   // offset angle, offset radius, phase
attribute float aGround;
uniform float uTime;
uniform float uScale;
varying float vA;
varying float vSpin;
void main() {
  float u = fract(uTime * 0.09 + aSeed.z);
  float a = aSeed.x;
  float r = aSource.w * aSeed.y;
  vec3 p = vec3(aSource.x + cos(a) * r, aSource.y - 0.2, aSource.z + sin(a) * r);
  p.y = mix(p.y, aGround + 0.02, u);
  p.x += sin(u * 9.0 + a * 3.0) * 0.18 * u;
  p.z += cos(u * 7.0 + a * 2.0) * 0.18 * u;
  vA = smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.9, 1.0, u));
  vSpin = u * 12.0 + a;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uScale / max(0.1, -mv.z);
}
`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vA;
varying float vSpin;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float s = sin(vSpin);
  float k = cos(vSpin);
  c = vec2(c.x * k - c.y * s, c.x * s + c.y * k);
  float d = length(c * vec2(1.0, 1.9));
  float a = (1.0 - smoothstep(0.3, 0.42, d)) * vA;
  if (a < 0.02) discard;
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
}
`;

const PER_TREE = 22;

/** Blossom petals drifting down from the tree crowns (all animated on the GPU). */
export function Petals({
  sources,
  heightAt,
}: {
  sources: readonly { x: number; y: number; z: number; r: number }[];
  heightAt: (x: number, z: number) => number;
}) {
  const points = useMemo(() => {
    const n = sources.length * PER_TREE;
    const src = new Float32Array(n * 4);
    const seed = new Float32Array(n * 3);
    const ground = new Float32Array(n);
    const pos = new Float32Array(n * 3);
    const rnd = mulberry32(515);
    sources.forEach((s, t) => {
      for (let k = 0; k < PER_TREE; k++) {
        const i = t * PER_TREE + k;
        src.set([s.x, s.y, s.z, s.r], i * 4);
        const a = rnd() * Math.PI * 2;
        const r = Math.sqrt(rnd());
        seed.set([a, r, rnd()], i * 3);
        ground[i] = heightAt(s.x + Math.cos(a) * s.r * r, s.z + Math.sin(a) * s.r * r);
        pos.set([s.x, s.y, s.z], i * 3);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSource', new THREE.BufferAttribute(src, 4));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    g.setAttribute('aGround', new THREE.BufferAttribute(ground, 1));
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uTime: worldUniforms.uTime, uScale: { value: 70 }, uColor: { value: new THREE.Color('#ffc4d4') } },
      transparent: true,
      depthWrite: false,
    });
    const p = new THREE.Points(g, mat);
    p.frustumCulled = false;
    return p;
  }, [sources, heightAt]);
  return <primitive object={points} dispose={null} />;
}
