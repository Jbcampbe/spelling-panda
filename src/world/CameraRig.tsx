import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef, type ComponentRef, type RefObject } from 'react';
import * as THREE from 'three';
import type { HerdApi } from './herd/Herd';
import { clamp, damp, easeInOutCubic, smoothstep } from './random';

type Controls = ComponentRef<typeof OrbitControls>;

const TARGET = new THREE.Vector3(0, 0.1, 0);
const POLAR = 1.0; // default view angle from vertical
const IDLE_BEFORE_ROTATE = 6;
const MAX_POLAR = 1.24;
/** Zoom limits: never closer than this many units, never further than the framed view × ZOOM_OUT. */
const MIN_DISTANCE = 5.4;
const ZOOM_IN = 0.3;
const ZOOM_OUT = 1.22;
/** How far the look-at point may wander from an island's centre when fully zoomed in. */
const ROAM = 4.2;
/** The camera never drops below this height, so it can't dip into the ground or the bushes. */
const MIN_CAMERA_HEIGHT = 2.3;
/** Half-extent of one island we want in frame (world units). */
const FRAME_HALF = 7.4;

const minDistance = (fit: number) => Math.max(MIN_DISTANCE, fit * ZOOM_IN);

/** Imperative handle for the on-screen zoom buttons and the world's shows. */
export interface CameraApi {
  /** Smoothly zoom by a factor (< 1 zooms in). */
  zoomBy(factor: number): void;
  /** The child did something: hold off the idle camera drift. */
  poke(): void;
  /**
   * Take over the camera: glide to look at (x, z) from `distance` (the island framing when
   * omitted, `'overview'` for the whole world) over `duration` s, and hold there until release().
   */
  shot(x: number, z: number, opts?: { distance?: number | 'overview' | 'pair'; duration?: number; azimuth?: number }): void;
  /** Give the camera back to the child. */
  release(): void;
  /** Glide back to the default view of the home island, then hand control back. */
  home(): void;
  /** Glide over to an island and frame it (double tap). */
  flyTo(x: number, z: number): void;
  /** Distance that frames one island. */
  islandDistance(): number;
  /** Current camera azimuth around its look-at point. */
  azimuth(): number;
}

const tmpOffset = new THREE.Vector3();
const tmpShift = new THREE.Vector3();
const tmpSph = new THREE.Spherical();

/** Distance that frames `half` world units around the look-at point for an aspect and fov. */
function fitDistance(aspect: number, fovDeg: number, half = FRAME_HALF, max = 30): number {
  const tanV = Math.tan(THREE.MathUtils.degToRad(fovDeg / 2));
  const tanH = tanV * aspect;
  const byWidth = half / Math.max(0.05, tanH);
  const byHeight = (half * 0.82) / tanV;
  // On narrow portrait screens we accept a slight crop rather than a tiny island.
  return clamp(Math.max(byWidth * (aspect < 1 ? 0.74 : 1), byHeight), 15, max);
}

interface ArrivalTimeline {
  inEnd: number;
  holdEnd: number;
  outEnd: number;
}
// The drop lands at ~1.6s (behaviour.ts); hold ~1.5s on the landed panda.
const TIMELINE: ArrivalTimeline = { inEnd: 1.35, holdEnd: 3.15, outEnd: 4.5 };
const TIMELINE_REDUCED: ArrivalTimeline = { inEnd: 0.45, holdEnd: 2.4, outEnd: 2.85 };
/** Give up waiting for an arrival panda that never appears. */
const MISSING_TIMEOUT = 1.2;

interface ArrivalRun {
  id: string;
  t: number;
  missing: number;
  startPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  focus: THREE.Vector3;
  shot: THREE.Vector3;
  haveFocus: boolean;
}

interface Shot {
  fromPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toPos: THREE.Vector3;
  toTarget: THREE.Vector3;
  t: number;
  duration: number;
  /** Hand control back when the glide ends (fly-to). */
  autoRelease: boolean;
}

export interface CameraRigProps {
  herd: RefObject<HerdApi | null>;
  /** Centres of the islands the camera can settle on (home first). */
  islands: readonly { x: number; z: number }[];
  arrivalPandaId?: string;
  onArrivalDone?: () => void;
  reducedMotion: boolean;
  apiRef?: RefObject<CameraApi | null>;
}

export function CameraRig({ herd, islands, arrivalPandaId, onArrivalDone, reducedMotion, apiRef }: CameraRigProps) {
  const controls = useRef<Controls>(null);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const idle = useRef(0);
  const run = useRef<ArrivalRun | null>(null);
  const shot = useRef<Shot | null>(null);
  const doneRef = useRef(onArrivalDone);
  const islandsRef = useRef(islands);
  useEffect(() => {
    doneRef.current = onArrivalDone;
    islandsRef.current = islands;
  }, [onArrivalDone, islands]);
  const base = useRef(fitDistance(aspect, camera.fov));
  /** Half the width of the whole world (0 with only the home island). */
  const worldHalf = () => {
    let h = 0;
    for (const i of islandsRef.current) h = Math.max(h, Math.hypot(i.x, i.z));
    return h > 0 ? h + FRAME_HALF : 0;
  };
  const overview = () => {
    const h = worldHalf();
    return h > 0 ? fitDistance(aspect, camera.fov, h, Infinity) : base.current * ZOOM_OUT;
  };
  const overviewRef = useRef(overview);
  useEffect(() => {
    overviewRef.current = overview;
  });
  const maxDistance = () => Math.max(base.current * ZOOM_OUT, overviewRef.current());
  /** Distance the +/- buttons are easing towards (null when not zooming). */
  const zoomGoal = useRef<number | null>(null);

  const startShot = (target: THREE.Vector3, distance: number, duration: number, azimuth: number | undefined, autoRelease: boolean) => {
    const c = controls.current;
    if (!c) return;
    const fromTarget = c.target.clone();
    tmpSph.setFromVector3(tmpOffset.copy(camera.position).sub(c.target));
    const theta = azimuth ?? tmpSph.theta;
    const toPos = new THREE.Vector3().setFromSphericalCoords(distance, POLAR, theta).add(target);
    shot.current = {
      fromPos: camera.position.clone(),
      fromTarget,
      toPos,
      toTarget: target.clone(),
      t: 0,
      duration: reducedMotion ? Math.min(duration, 0.4) : duration,
      autoRelease,
    };
    zoomGoal.current = null;
    c.enabled = false;
    c.autoRotate = false;
  };

  const release = () => {
    const c = controls.current;
    shot.current = null;
    idle.current = 0;
    if (c && !run.current) {
      c.enabled = true;
      c.update();
    }
  };

  useLayoutEffect(() => {
    if (!apiRef) return;
    apiRef.current = {
      zoomBy(factor) {
        const c = controls.current;
        if (!c || run.current || shot.current) return;
        const from = zoomGoal.current ?? camera.position.distanceTo(c.target);
        zoomGoal.current = clamp(from * factor, minDistance(base.current), maxDistance());
        idle.current = 0;
      },
      poke() {
        idle.current = 0;
      },
      shot(x, z, opts = {}) {
        let d: number;
        if (opts.distance === 'overview') d = overviewRef.current();
        else if (opts.distance === 'pair') d = fitDistance(aspect, camera.fov, Math.hypot(x, z) + FRAME_HALF, Infinity);
        else d = opts.distance ?? base.current;
        startShot(new THREE.Vector3(x, TARGET.y, z), d, opts.duration ?? 1.2, opts.azimuth, false);
      },
      release,
      home() {
        if (run.current) return release();
        startShot(TARGET.clone(), base.current, reducedMotion ? 0.4 : 1.4, undefined, true);
        idle.current = 0;
      },
      flyTo(x, z) {
        if (run.current || shot.current) return;
        startShot(new THREE.Vector3(x, TARGET.y, z), base.current, 1.1, undefined, true);
        idle.current = 0;
      },
      islandDistance: () => base.current,
      azimuth() {
        const c = controls.current;
        if (!c) return 0;
        return tmpSph.setFromVector3(tmpOffset.copy(camera.position).sub(c.target)).theta;
      },
    };
    return () => {
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- helpers only read refs
  }, [apiRef, camera, aspect, reducedMotion]);

  // Fit the view to the canvas aspect.
  useLayoutEffect(() => {
    const d = fitDistance(aspect, camera.fov);
    base.current = d;
    const c = controls.current;
    if (c) {
      c.minDistance = minDistance(d);
      c.maxDistance = maxDistance();
    }
    zoomGoal.current = null;
    if (run.current || shot.current) return;
    const target = c ? c.target.clone() : TARGET.clone();
    const dir = camera.position.clone().sub(target);
    if (dir.lengthSq() < 1e-6 || !c) {
      // Initial placement: front-right three-quarter view.
      dir.setFromSphericalCoords(1, POLAR, 0.55);
    }
    dir.normalize().multiplyScalar(d);
    camera.position.copy(target).add(dir);
    camera.lookAt(target);
    c?.target.copy(target);
    c?.update();
  }, [aspect, camera]);

  // Start / abort arrivals when the prop changes.
  useEffect(() => {
    const c = controls.current;
    if (!arrivalPandaId) {
      if (run.current && c) {
        camera.position.copy(run.current.startPos);
        c.target.copy(run.current.startTarget);
        c.enabled = !shot.current;
      }
      run.current = null;
      return;
    }
    if (run.current?.id === arrivalPandaId) return;
    const prev = run.current;
    run.current = {
      id: arrivalPandaId,
      t: 0,
      missing: 0,
      startPos: prev ? prev.startPos : camera.position.clone(),
      startTarget: prev ? prev.startTarget : (c?.target.clone() ?? TARGET.clone()),
      focus: new THREE.Vector3(),
      shot: new THREE.Vector3(),
      haveFocus: false,
    };
    idle.current = 0;
  }, [arrivalPandaId, camera]);

  useFrame((_, delta) => {
    const c = controls.current;
    if (!c) return;
    const dt = Math.min(delta, 0.1);
    c.minDistance = minDistance(base.current);
    c.maxDistance = maxDistance();
    const r = run.current;
    const s = shot.current;
    if (s && !r) {
      // A directed glide (new islet, overview, fly-to), then hold.
      s.t += dt;
      const w = easeInOutCubic(Math.min(1, s.t / Math.max(1e-3, s.duration)));
      camera.position.lerpVectors(s.fromPos, s.toPos, w);
      c.target.lerpVectors(s.fromTarget, s.toTarget, w);
      camera.lookAt(c.target);
      c.autoRotate = false;
      if (s.t >= s.duration && s.autoRelease) release();
      return;
    }
    if (!r) {
      idle.current += dt;
      c.autoRotate = !reducedMotion && idle.current > IDLE_BEFORE_ROTATE;

      // Button zoom: ease the distance towards the goal along the current view direction.
      tmpOffset.copy(camera.position).sub(c.target);
      let dist = tmpOffset.length();
      const goal = zoomGoal.current;
      if (goal !== null && dist > 1e-3) {
        const next = Math.abs(goal - dist) < 0.02 ? goal : damp(dist, goal, reducedMotion ? 30 : 7, dt);
        camera.position.copy(c.target).addScaledVector(tmpOffset, next / dist);
        dist = next;
        if (next === goal) zoomGoal.current = null;
      }

      // Up close, the look-at point stays over the island nearest it (zooming in may pull the
      // view towards a panda). Zoomed out, it slides to the middle of the whole world; in
      // between it may wander, so pinching in towards an islet settles the view on that islet.
      const list = islandsRef.current;
      let nx = 0;
      let nz = 0;
      let nd = Infinity;
      for (const i of list) {
        const d = Math.hypot(c.target.x - i.x, c.target.z - i.z);
        if (d < nd) {
          nd = d;
          nx = i.x;
          nz = i.z;
        }
      }
      const half = worldHalf();
      const ov = overviewRef.current();
      const blend = half > 0 ? smoothstep(base.current * 1.05, ov, dist) : 0;
      const ax = nx * (1 - blend);
      const az = nz * (1 - blend);
      const min = c.minDistance;
      const near = 1 - smoothstep(min, Math.max(min + 0.1, base.current), dist);
      const roam = ROAM * near + 4 * blend * (1 - blend) * half * 0.7;
      const ox = c.target.x - ax;
      const oz = c.target.z - az;
      const off = Math.hypot(ox, oz);
      const k = 1 - Math.exp(-6 * dt);
      const pull = off > roam ? (1 - roam / off) * k : 0;
      tmpShift.set(-ox * pull, (TARGET.y - c.target.y) * k, -oz * pull);
      if (tmpShift.lengthSq() > 1e-10) {
        c.target.add(tmpShift);
        camera.position.add(tmpShift);
      }
      // Up close, keep the camera above the meadow.
      c.maxPolarAngle = Math.min(MAX_POLAR, Math.acos(clamp(MIN_CAMERA_HEIGHT / Math.max(dist, 0.1), 0, 1)));
      return;
    }

    zoomGoal.current = null;
    c.autoRotate = false;
    c.enabled = false;
    const tl = reducedMotion ? TIMELINE_REDUCED : TIMELINE;
    r.t += dt;

    const p = new THREE.Vector3();
    if (herd.current?.getPandaPosition(r.id, p)) {
      r.focus.set(p.x, p.y + 0.62, p.z);
      // Approach along the current viewing direction, a little lower than the overview.
      const dir = r.startPos.clone().sub(r.focus);
      dir.y = 0;
      if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
      dir.normalize();
      r.shot.copy(r.focus).addScaledVector(dir, 4.4);
      r.shot.y += 1.9;
      r.haveFocus = true;
    } else if (!r.haveFocus) {
      r.missing += dt;
      if (r.missing > MISSING_TIMEOUT) {
        finish(r, c);
      }
      return;
    }

    let w: number;
    if (r.t < tl.inEnd) w = easeInOutCubic(r.t / tl.inEnd);
    else if (r.t < tl.holdEnd) w = 1;
    else if (r.t < tl.outEnd) w = 1 - easeInOutCubic((r.t - tl.holdEnd) / (tl.outEnd - tl.holdEnd));
    else {
      finish(r, c);
      return;
    }
    camera.position.lerpVectors(r.startPos, r.shot, w);
    c.target.lerpVectors(r.startTarget, r.focus, w);
    camera.lookAt(c.target);
  });

  function finish(r: ArrivalRun, c: Controls) {
    camera.position.copy(r.startPos);
    c.target.copy(r.startTarget);
    run.current = null;
    if (shot.current) {
      // Still directed: hold where the show left the camera.
      shot.current.fromPos.copy(r.startPos);
      shot.current.toPos.copy(r.startPos);
      shot.current.fromTarget.copy(r.startTarget);
      shot.current.toTarget.copy(r.startTarget);
    } else {
      c.enabled = true;
      c.update();
    }
    idle.current = 0;
    doneRef.current?.();
  }

  const d = base.current;
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.55}
      zoomSpeed={0.8}
      zoomToCursor
      minDistance={minDistance(d)}
      maxDistance={d * ZOOM_OUT}
      minPolarAngle={0.5}
      autoRotateSpeed={0.35}
      onStart={() => {
        idle.current = 0;
        zoomGoal.current = null;
      }}
    />
  );
}
