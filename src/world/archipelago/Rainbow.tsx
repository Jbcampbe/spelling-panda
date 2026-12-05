import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';

const BANDS = ['#ff9aa8', '#ffc38a', '#ffe58f', '#a8e29a', '#9fd3f5', '#b9a8f0', '#e3a8ef'];

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const FRAG = /* glsl */ `
uniform vec3 uBands[7];
uniform float uOpacity;
uniform float uGrow;
varying vec2 vUv;
void main() {
  // vUv.x: 0 → 1 along the arc, vUv.y: 0 (inner) → 1 (outer).
  if (vUv.x > uGrow) discard;
  float f = vUv.y * 7.0;
  int i = int(clamp(floor(f), 0.0, 6.0));
  vec3 c = uBands[0];
  for (int k = 1; k < 7; k++) if (k == i) c = uBands[k];
  float edge = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
  float ends = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
  float a = uOpacity * edge * ends * 0.62;
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}
`;

/** A soft pastel rainbow arching over the whole world (the world-complete trophy). */
export function Rainbow({ radius, progress }: { radius: number; progress: () => number }) {
  const mesh = useMemo(() => {
    const segs = 96;
    const width = radius * 0.16;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const a = Math.PI * (1 - t);
      for (const [k, r] of [
        [0, radius - width],
        [1, radius],
      ]) {
        pos.push(Math.cos(a) * r, Math.sin(a) * r, 0);
        uv.push(t, k);
      }
      if (i > 0) {
        const b = (i - 1) * 2;
        idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uBands: { value: BANDS.map((c) => new THREE.Color(c)) },
        uOpacity: { value: 0 },
        uGrow: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    m.renderOrder = -1;
    return m;
  }, [radius]);
  const group = useRef<THREE.Group>(null);

  useFrame((state) => {
    const p = Math.max(0, Math.min(1, progress()));
    const mat = mesh.material as THREE.ShaderMaterial;
    mat.uniforms.uGrow.value = Math.min(1, p * 1.25);
    mat.uniforms.uOpacity.value = Math.min(1, p * 1.6);
    mesh.visible = p > 0;
    // Always face the camera's side of the world, so it is never seen edge-on.
    const g = group.current;
    if (g) g.rotation.y = Math.atan2(state.camera.position.x, state.camera.position.z);
  });

  return (
    <group ref={group} position={[0, -radius * 0.32, 0]}>
      <group position={[0, 0, -radius * 0.35]}>
        <primitive object={mesh} dispose={null} />
      </group>
    </group>
  );
}
