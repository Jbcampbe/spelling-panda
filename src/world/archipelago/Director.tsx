/**
 * Plays a WorldShow inside the canvas: the camera glides out, new islets rise through the
 * clouds and their bridges are laid plank by plank, pandas come back from the Book, the new
 * panda drops in, and the world-complete fireworks. Progress lives in a shared mutable object
 * (read every frame by the islands, bridges and rainbow), so the show never re-renders React
 * except when the phase changes. A tap skips straight to the end.
 */
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { sfx } from '../../audio/sfxEngine';
import type { CameraApi } from '../CameraRig';
import { createFireworks, createPuffs } from '../herd/effects';
import type { HerdApi } from '../herd/Herd';
import type { WorldShow } from '../types';
import type { WorldEnv } from './env';
import { nextPhase, type Phase, type ShowProgress } from './show';

const FIREWORK_COLORS = ['#ff3d6e', '#ffb300', '#1e9bff', '#3fcf4a', '#9b4dff', '#ff7417'];

export interface DirectorApi {
  skip(): void;
  /** The camera finished the new panda's arrival. */
  arrivalDone(): void;
}

export interface DirectorProps {
  show: WorldShow | undefined;
  env: WorldEnv;
  progress: ShowProgress;
  phase: Phase;
  setPhase: (p: Phase) => void;
  rig: RefObject<CameraApi | null>;
  herd: RefObject<HerdApi | null>;
  reducedMotion: boolean;
  onDone?: () => void;
  apiRef: RefObject<DirectorApi | null>;
  pxScale: number;
}

interface Timeline {
  /** Seconds into the current phase. */
  t: number;
  /** Rise step: which of show.rise is rising, and when it started. */
  k: number;
  kStart: number;
  shotDone: boolean;
  nextBurst: number;
  cheered: number;
}

export function Director({ show, env, progress, phase, setPhase, rig, herd, reducedMotion, onDone, apiRef, pxScale }: DirectorProps) {
  const tl = useRef<Timeline>({ t: 0, k: 0, kStart: 0, shotDone: false, nextBurst: 0, cheered: 0 });
  const fx = useMemo(() => ({ clouds: createPuffs(90), fireworks: createFireworks() }), []);
  const doneRef = useRef(onDone);
  const stateRef = useRef({ show, phase });
  useLayoutEffect(() => {
    doneRef.current = onDone;
    stateRef.current = { show, phase };
  });

  // Each phase starts its own clock; reaching 'done' ends the show (once per show).
  const endedKey = useRef<string | null>(null);
  useLayoutEffect(() => {
    const t = tl.current;
    t.t = 0;
    t.k = 0;
    t.kStart = 0;
    t.shotDone = false;
    t.nextBurst = 0;
    t.cheered = 0;
    if (phase === 'done' && show && endedKey.current !== show.key) {
      endedKey.current = show.key;
      rig.current?.home();
      doneRef.current?.();
    }
  }, [phase, show, rig]);

  const finishAll = () => {
    const { show: s } = stateRef.current;
    for (const i of s?.rise ?? []) {
      progress.rise.set(i, 1);
      progress.build.set(i, 1);
      env.setSolid(i, true);
    }
    if (s?.complete) progress.rainbow = 1;
  };

  useLayoutEffect(() => {
    apiRef.current = {
      skip() {
        const { show: s, phase: p } = stateRef.current;
        if (!s || p === 'done') return;
        finishAll();
        setPhase('done');
      },
      arrivalDone() {
        const { show: s, phase: p } = stateRef.current;
        if (s && p === 'arrival') setPhase(nextPhase(s, 'arrival'));
      },
    };
    return () => {
      apiRef.current = null;
    };
  });

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);
    const now = state.clock.elapsedTime;
    fx.clouds.update(dt);
    fx.fireworks.update(now, pxScale);
    if (!show || phase === 'done') return;
    const t = tl.current;
    t.t += dt;
    const fast = reducedMotion ? 3 : 1;

    if (phase === 'rise') {
      const rising = show.rise ?? [];
      const many = rising.length > 1;
      const shotTime = 1.2 / fast;
      if (!t.shotDone) {
        t.shotDone = true;
        if (many) rig.current?.shot(0, 0, { distance: 'overview', duration: shotTime });
        else {
          const p = env.islands.find((i) => i.index === rising[0]);
          if (p) {
            // Side-on to the line from home to the new islet, so both are in view.
            const cur = rig.current?.azimuth() ?? 0;
            const choices = [-p.angle, Math.PI - p.angle];
            const az = choices.reduce((a, b) => (Math.abs(Math.sin((b - cur) / 2)) < Math.abs(Math.sin((a - cur) / 2)) ? b : a));
            rig.current?.shot(p.x / 2, p.z / 2, { distance: 'pair', duration: shotTime, azimuth: az + 0.35 });
          }
        }
        t.kStart = shotTime;
      }
      const riseTime = (many ? 1.1 : 1.8) / fast;
      const buildTime = (many ? 0.7 : 1.3) / fast;
      const k = t.k;
      if (k >= rising.length) {
        if (t.t - t.kStart > 0.5 / fast) setPhase(nextPhase(show, 'rise'));
        return;
      }
      const islet = rising[k];
      const local = t.t - t.kStart;
      if (local < 0) return;
      const p = env.islands.find((i) => i.index === islet);
      const before = progress.rise.get(islet) ?? 1;
      const r = Math.min(1, local / riseTime);
      if (before === 0 && r > 0 && p) {
        sfx.play('rise');
        fx.clouds.burst(p.x, -2.5, p.z, 16, 5, 1.2, 9);
      }
      progress.rise.set(islet, r);
      if (p && r > 0.35 && r < 0.5 && (state.clock.elapsedTime * 10) % 2 < 1) {
        fx.clouds.burst(p.x + (Math.random() - 0.5) * 6, -1.5, p.z + (Math.random() - 0.5) * 6, 2, 2, 1, 6);
      }
      const b = Math.max(0, Math.min(1, (local - riseTime) / buildTime));
      progress.build.set(islet, b);
      if (b >= 1) {
        env.setSolid(islet, true);
        if (p) fx.fireworks.burst(p.x, 2.6, p.z, '#ffd36b', now, 60);
        sfx.play('tada');
        t.k++;
        t.kStart = t.t + 0.25 / fast;
      }
      return;
    }

    if (phase === 'return') {
      const n = show.returning?.length ?? 0;
      if (!t.shotDone) {
        t.shotDone = true;
        rig.current?.shot(0, 0, { distance: 'overview', duration: 1.0 / fast });
      }
      if (t.t > Math.min(2.4, n * 0.12) + 2.6 / fast) setPhase(nextPhase(show, 'return'));
      return;
    }

    if (phase === 'complete') {
      if (!t.shotDone) {
        t.shotDone = true;
        rig.current?.shot(0, 0, { distance: 'overview', duration: 1.2 / fast });
      }
      const len = reducedMotion ? 3 : 6;
      progress.rainbow = Math.min(1, Math.max(progress.rainbow, (t.t - 1) / 3));
      if (t.t > 1 && t.t < len - 1 && t.t >= t.nextBurst) {
        t.nextBurst = t.t + 0.32 + Math.random() * 0.25;
        const isl = env.islands[Math.floor(Math.random() * env.islands.length)];
        const color = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
        fx.fireworks.burst(isl.x + (Math.random() - 0.5) * 6, 7 + Math.random() * 4, isl.z + (Math.random() - 0.5) * 6, color, now);
        sfx.play('firework');
      }
      if ((t.cheered === 0 && t.t > 1.2) || (t.cheered === 1 && t.t > 3.4)) {
        t.cheered++;
        herd.current?.cheerAll();
        if (t.cheered === 1) sfx.play('fanfareGolden');
      }
      if (t.t > len) {
        progress.rainbow = 1;
        setPhase('done');
      }
    }
  });

  return (
    <group>
      <primitive object={fx.clouds.mesh} dispose={null} />
      <primitive object={fx.fireworks.points} dispose={null} />
    </group>
  );
}
