import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { PlacedIsland } from '../archipelago/env';
import { getDecorMaterial, getWindMaterial, type WindMode } from '../materials';
import { buildStaticDecor } from './decor';
import { buildBamboo, buildFlowers, buildGrass, type InstanceSet } from './foliage';
import type { IslandKind, IslandLayout } from './layout';
import { Petals } from './Petals';
import { buildTerrain } from './terrain';
import { Water } from './Water';
import { Waterfall } from './Waterfall';

interface IslandData {
  terrain: THREE.BufferGeometry;
  decor: THREE.BufferGeometry;
  grass: InstanceSet;
  flowers: InstanceSet;
  bamboo: ReturnType<typeof buildBamboo>;
}

// Built lazily once per kind per page; the World may remount but geometry is reused.
const built = new Map<IslandKind, IslandData>();

function getIslandData(layout: IslandLayout): IslandData {
  let d = built.get(layout.kind);
  if (!d) {
    d = {
      terrain: buildTerrain(layout),
      decor: buildStaticDecor(layout),
      grass: buildGrass(layout),
      flowers: buildFlowers(layout),
      bamboo: buildBamboo(layout),
    };
    built.set(layout.kind, d);
  }
  return d;
}

function Instanced({
  set,
  mode,
  density,
  castShadow,
}: {
  set: InstanceSet;
  mode: WindMode;
  density: number;
  castShadow: boolean;
}) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(set.geometry, getWindMaterial(mode), set.matrices.length);
    set.matrices.forEach((mat, i) => {
      m.setMatrixAt(i, mat);
      m.setColorAt(i, set.colors[i]);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    m.receiveShadow = true;
    return m;
  }, [set, mode]);
  useLayoutEffect(() => {
    mesh.count = Math.max(1, Math.floor(set.matrices.length * density));
    mesh.castShadow = castShadow;
  }, [mesh, set, density, castShadow]);
  if (set.matrices.length === 0) return null;
  return <primitive object={mesh} dispose={null} />;
}

/** Islets rise from this far below. */
export const RISE_DEPTH = 17;
/** Beyond this camera distance an island's grass and flowers are hidden (too small to see). */
const FOLIAGE_RANGE = 40;

const easeOutBack = (t: number) => {
  const c = 1.25;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

export interface IslandProps {
  island: PlacedIsland;
  decorDensity: number;
  shadows: boolean;
  /** 0..1 rise progress of a new islet (1 = in place), read every frame. */
  rise?: () => number;
  animate: boolean;
}

/** One floating island of the world (terrain, decor, water, foliage, terrain features). */
export function Island({ island, decorDensity, shadows, rise, animate }: IslandProps) {
  const { layout } = island;
  const data = getIslandData(layout);
  const mat = getDecorMaterial();
  const group = useRef<THREE.Group>(null);
  const foliage = useRef<THREE.Group>(null);
  const centre = useMemo(() => new THREE.Vector3(island.x, 0, island.z), [island]);

  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const k = rise ? Math.max(0, Math.min(1, rise())) : 1;
    g.visible = k > 0;
    g.position.y = k >= 1 ? 0 : -RISE_DEPTH * (1 - easeOutBack(k));
    if (foliage.current) foliage.current.visible = state.camera.position.distanceTo(centre) < FOLIAGE_RANGE;
  });

  return (
    <group ref={group} position={[island.x, 0, island.z]} rotation={[0, -island.angle, 0]}>
      <mesh geometry={data.terrain} material={mat} receiveShadow dispose={null} />
      <mesh geometry={data.decor} material={mat} castShadow={shadows} receiveShadow dispose={null} />
      {layout.ponds.map((p, i) => (
        <Water key={i} pond={p} pondKey={`${island.index}:${i}`} />
      ))}
      <group ref={foliage}>
        <Instanced set={data.grass} mode="tuft" density={decorDensity} castShadow={false} />
        <Instanced set={data.flowers} mode="flower" density={Math.min(1, decorDensity * 1.2)} castShadow={false} />
        {layout.features.petalSources && <Petals sources={layout.features.petalSources} heightAt={layout.heightAt} />}
      </group>
      <Instanced set={data.bamboo.segments} mode="stalk" density={1} castShadow={shadows} />
      <Instanced set={data.bamboo.leaves} mode="stalk" density={1} castShadow={shadows} />
      {layout.features.falls && <Waterfall layout={layout} animate={animate} />}
    </group>
  );
}
