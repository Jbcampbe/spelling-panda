import { PerformanceMonitor } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import * as THREE from 'three';
import { sfx } from '../audio/sfxEngine';
import { Bridges } from './archipelago/Bridges';
import { Director, type DirectorApi } from './archipelago/Director';
import { PHASES, firstPhase, type Phase, type ShowProgress } from './archipelago/show';
import { createWorldEnv, type WorldEnv } from './archipelago/env';
import { Rainbow } from './archipelago/Rainbow';
import { RING_RADIUS } from './archipelago/slots';
import { CameraRig, type CameraApi } from './CameraRig';
import { Herd, type HerdApi } from './herd/Herd';
import { Clouds } from './island/Clouds';
import { Island } from './island/Island';
import { Lights } from './Lights';
import { tickWorldTime } from './materials';
import { MAX_TIER, QUALITY_TIERS, clampTier, initialTierIndex, tierDpr } from './quality';
import type { WorldProps, WorldShow } from './types';
import './world.css';

export type { WorldProps } from './types';

const CLOUD_COUNT = [7, 6, 5, 4];

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden);
  useEffect(() => {
    const on = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return visible;
}

/** Drives shared shader time and enforces our tone mapping. */
function FrameSetup() {
  const gl = useThree((s) => s.gl);
  useFrame(() => {
    tickWorldTime();
    if (gl.toneMapping !== THREE.NeutralToneMapping) {
      gl.toneMapping = THREE.NeutralToneMapping;
      gl.toneMappingExposure = 1.0;
    }
  }, -2);
  return null;
}

/** Gentle floating bob for the whole diorama. */
function Bob({ amount, children }: { amount: number; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    const g = ref.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    g.position.y = Math.sin(t * 0.42) * 0.09 * amount;
    g.rotation.z = Math.sin(t * 0.31 + 1.1) * 0.006 * amount;
    g.rotation.x = Math.sin(t * 0.27) * 0.005 * amount;
  });
  return <group ref={ref}>{children}</group>;
}

function BambooIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <g transform="rotate(24 24 24)">
        <path d="M33 13c7-5 12-3 13-2-2 5-7 7-13 5z" fill="#8ed06c" />
        <path d="M15 20C8 16 3 18 2 20c3 4 8 5 13 3z" fill="#74bf58" />
        <rect x="19" y="3" width="10" height="42" rx="5" fill="#7cc35c" />
        <rect x="19" y="3" width="4" height="42" rx="2" fill="#a4dc7f" />
        <rect x="18" y="15" width="12" height="3.4" rx="1.7" fill="#4f9a45" />
        <rect x="18" y="29" width="12" height="3.4" rx="1.7" fill="#4f9a45" />
      </g>
    </svg>
  );
}

/** How far (px) the finger must travel before a press on the bamboo button becomes a drag. */
const FOOD_DRAG_PX = 10;

/**
 * Child controls drawn over the island: a bamboo snack (tap to feed a panda, or drag it
 * onto the one you want) and +/- zoom buttons.
 */
function Controls({ herd, rig }: { herd: RefObject<HerdApi | null>; rig: RefObject<CameraApi | null> }) {
  const ghost = useRef<HTMLDivElement>(null);
  const press = useRef<{ id: number; x: number; y: number; dragging: boolean } | null>(null);
  const [miss, setMiss] = useState(0);

  const place = (x: number, y: number) => {
    const g = ghost.current;
    if (g) g.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -70%)`;
  };
  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (press.current) return;
    sfx.unlock();
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dragging: false };
  };
  const move = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    if (!p.dragging && Math.hypot(e.clientX - p.x, e.clientY - p.y) > FOOD_DRAG_PX) {
      p.dragging = true;
      ghost.current?.classList.add('is-on');
      rig.current?.poke();
    }
    if (p.dragging) place(e.clientX, e.clientY);
  };
  const end = (e: ReactPointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    press.current = null;
    ghost.current?.classList.remove('is-on');
    if (cancelled) return;
    const fed = p.dragging ? herd.current?.feedAt(e.clientX, e.clientY) : herd.current?.feedAny();
    if (!fed) {
      sfx.play('tap');
      setMiss((n) => n + 1);
    }
  };
  const zoom = (factor: number) => {
    sfx.play('tap');
    rig.current?.zoomBy(factor);
  };

  return (
    <div className="pw-controls">
      <button
        key={miss}
        type="button"
        className={miss ? 'pw-btn pw-food pw-food--miss' : 'pw-btn pw-food'}
        aria-label="Feed a panda"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => end(e, false)}
        onPointerCancel={(e) => end(e, true)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <BambooIcon size={40} />
      </button>
      <div className="pw-zoom">
        <button type="button" className="pw-btn" aria-label="Zoom in" onClick={() => zoom(0.7)}>
          <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
          </svg>
        </button>
        <button type="button" className="pw-btn" aria-label="Zoom out" onClick={() => zoom(1 / 0.7)}>
          <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div ref={ghost} className="pw-food-ghost">
        <BambooIcon size={64} />
      </div>
    </div>
  );
}

/** Double-tap an island to fly the camera over to it. */
function DoubleTapFly({ env, rig, enabled }: { env: WorldEnv; rig: RefObject<CameraApi | null>; enabled: boolean }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const enabledRef = useRef(enabled);
  useLayoutEffect(() => {
    enabledRef.current = enabled;
  });
  useEffect(() => {
    const el = gl.domElement;
    let down: { x: number; y: number; t: number } | null = null;
    let last: { x: number; y: number; t: number } | null = null;
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
    };
    const onUp = (e: PointerEvent) => {
      const d = down;
      down = null;
      if (!d || !enabledRef.current) return;
      const now = performance.now();
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10 || now - d.t > 350) return;
      const tap = { x: e.clientX, y: e.clientY, t: now };
      if (last && now - last.t < 380 && Math.hypot(tap.x - last.x, tap.y - last.y) < 40) {
        last = null;
        const rect = el.getBoundingClientRect();
        ndc.set(((tap.x - rect.left) / rect.width) * 2 - 1, -((tap.y - rect.top) / rect.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        if (!ray.ray.intersectPlane(plane, hit)) return;
        const island = env.islandAt(hit.x, hit.z);
        if (island && Math.hypot(hit.x - island.x, hit.z - island.z) < 7.2) rig.current?.flyTo(island.x, island.z);
        return;
      }
      last = tap;
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
    };
  }, [gl, camera, env, rig]);
  return null;
}

/** Pixel scale for point sprites (sparkles, fireworks), tracked from the canvas size. */
function usePxScale(): number {
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  return size.height * gl.getPixelRatio() * 0.5;
}

function PxScale({ children }: { children: (px: number) => ReactNode }) {
  return <>{children(usePxScale())}</>;
}

const showRises = (show: WorldShow | undefined) => show?.rise ?? [];

export default function World(props: WorldProps) {
  const { pandas, islets, worldComplete = false, paused, dimmed = false, show, onShowDone, onPandaTap, forceQualityTier } = props;
  const prefersReduced = usePrefersReducedMotion();
  const reducedMotion = props.reducedMotion ?? prefersReduced;
  const visible = usePageVisible();

  const forced = forceQualityTier === undefined ? null : clampTier(forceQualityTier);
  const [startTier] = useState(initialTierIndex);
  const [adaptiveTier, setAdaptiveTier] = useState(startTier);
  const tierIndex = forced ?? adaptiveTier;
  const tier = QUALITY_TIERS[tierIndex];
  // Grass/flower density is fixed at the starting tier: changing it mid-session makes a chunk of
  // the foliage pop out of view, and the instanced draw cost it saves is tiny (DPR and shadows do
  // the real work when the adaptive tier drops).
  const decorDensity = QUALITY_TIERS[forced ?? startTier].decorDensity;

  // The world as pandas see it. Islets rising in this show start out of reach.
  const isletKey = islets.join(',');
  const showKey = show?.key ?? '';
  const env = useMemo(() => {
    const e = createWorldEnv(islets);
    for (const i of showRises(show)) e.setSolid(i, false);
    return e;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuilt per islet list / show
  }, [isletKey, showKey]);

  // Show progress, read every frame by the islands, bridges and rainbow.
  const progress = useMemo<ShowProgress>(() => {
    const p: ShowProgress = { rise: new Map(), build: new Map(), rainbow: worldComplete && !show?.complete ? 1 : 0 };
    for (const i of showRises(show)) {
      p.rise.set(i, 0);
      p.build.set(i, 0);
    }
    return p;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset per show only
  }, [showKey]);
  useEffect(() => {
    if (worldComplete && !show?.complete) progress.rainbow = 1;
  }, [worldComplete, show, progress]);

  const [phaseState, setPhase] = useState<{ key: string; phase: Phase }>({ key: '', phase: 'done' });
  const phase: Phase = phaseState.key === showKey ? phaseState.phase : firstPhase(show);
  const setPhaseForShow = (p: Phase) => setPhase({ key: showKey, phase: p });
  const at = PHASES.indexOf(phase);

  // Pandas still waiting for their moment in the show stay out of the world.
  const shown = useMemo(() => {
    if (!show || phase === 'done') return pandas;
    const hidden = new Set<string>();
    if (at < PHASES.indexOf('return')) for (const id of show.returning ?? []) hidden.add(id);
    if (at < PHASES.indexOf('arrival') && show.arrivalPandaId) hidden.add(show.arrivalPandaId);
    return pandas.filter((p) => !hidden.has(p.id));
  }, [pandas, show, phase, at]);

  const herd = useRef<HerdApi | null>(null);
  const rig = useRef<CameraApi | null>(null);
  const director = useRef<DirectorApi | null>(null);
  const showing = !!show && phase !== 'done';
  // Play controls only while the island is the thing on screen.
  const playable = !paused && !dimmed && !showing;
  const frameloop = paused || !visible ? 'never' : 'always';

  const islandCentres = useMemo(
    () => env.islands.filter((i) => i.index < 0 || !showRises(show).includes(i.index) || phase !== 'rise').map((i) => ({ x: i.x, z: i.z })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- show is keyed by env
    [env, phase],
  );

  return (
    <div className={dimmed ? 'pw-world pw-world--dimmed' : 'pw-world'}>
      <Canvas
        frameloop={frameloop}
        dpr={tierDpr(tier)}
        shadows="percentage"
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', premultipliedAlpha: true }}
        camera={{ fov: 36, near: 0.5, far: 320, position: [9, 9, 13] }}
        style={{ position: 'absolute', inset: 0 }}
      >
        {forced === null && (
          <PerformanceMonitor
            flipflops={3}
            bounds={(refresh) => (refresh > 90 ? [50, 90] : [42, 58])}
            onDecline={() => setAdaptiveTier((t) => clampTier(t + 1))}
            onIncline={() => setAdaptiveTier((t) => clampTier(t - 1))}
            onFallback={() => setAdaptiveTier(MAX_TIER - 1)}
          />
        )}
        <FrameSetup />
        <Lights shadows={tier.shadows} mapSize={tier.shadowMapSize} />
        <Bob amount={reducedMotion ? 0.3 : 1}>
          {env.islands.map((i) => (
            <Island
              key={i.index}
              island={i}
              decorDensity={decorDensity}
              shadows={tier.shadows}
              animate={!reducedMotion}
              rise={i.index < 0 ? undefined : () => progress.rise.get(i.index) ?? 1}
            />
          ))}
          <Bridges
            env={env}
            build={(i) => progress.build.get(i) ?? 1}
            onPlank={() => sfx.play('plank')}
          />
          <Herd
            pandas={shown}
            env={env}
            arrivalPandaId={phase === 'arrival' ? show?.arrivalPandaId : undefined}
            arrivalIslet={show?.arrivalIslet}
            returningPandaIds={show && at >= PHASES.indexOf('return') && phase !== 'done' ? show.returning : undefined}
            evictedPandaIds={show?.evicted}
            animBudget={tier.animBudget}
            onPandaTap={onPandaTap}
            pandaShadows={tier.pandaShadows}
            apiRef={herd}
            onInteract={() => rig.current?.poke()}
          />
          {(islets.length > 0 || worldComplete) && <Rainbow radius={RING_RADIUS + 9} progress={() => progress.rainbow} />}
          <PxScale>
            {(px) => (
              <Director
                show={show}
                env={env}
                progress={progress}
                phase={phase}
                setPhase={setPhaseForShow}
                rig={rig}
                herd={herd}
                reducedMotion={reducedMotion}
                onDone={onShowDone}
                apiRef={director}
                pxScale={px}
              />
            )}
          </PxScale>
        </Bob>
        <Clouds count={CLOUD_COUNT[tierIndex]} animate={!reducedMotion} spread={islets.length > 0 ? 2.7 : 1} />
        <CameraRig
          herd={herd}
          islands={islandCentres}
          arrivalPandaId={phase === 'arrival' ? show?.arrivalPandaId : undefined}
          onArrivalDone={() => director.current?.arrivalDone()}
          reducedMotion={reducedMotion}
          apiRef={rig}
        />
        <DoubleTapFly env={env} rig={rig} enabled={playable} />
      </Canvas>
      {playable && <Controls herd={herd} rig={rig} />}
      {showing && !paused && (
        <button
          type="button"
          className="pw-skip"
          aria-label="Skip"
          onPointerDown={(e) => {
            e.preventDefault();
            director.current?.skip();
          }}
        >
          <span className="pw-skip-icon" aria-hidden="true">
            <svg width="30" height="30" viewBox="0 0 24 24">
              <path d="M5 6l7 6-7 6zM12 6l7 6-7 6z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            </svg>
          </span>
        </button>
      )}
    </div>
  );
}
