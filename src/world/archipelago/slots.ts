/**
 * Where islets sit: a fixed ring around the home island. Islets are unlocked in SLOT_ORDER, so
 * the first ones appear behind the home island (seen from the default camera) and the world
 * stays balanced as it grows. Pure data, shared by the layout, environment and renderers.
 */

/** Distance from the home island's centre to each islet's centre (world units). */
export const RING_RADIUS = 18.5;
const SLOTS = 7;
/** Default camera azimuth sits at about +58°; the first slot is opposite it. */
const FIRST_SLOT = (-121.5 * Math.PI) / 180;
/** Unlock order: alternate around the ring, starting behind the home island. */
const SLOT_ORDER = [0, 6, 1, 5, 2, 4, 3];

/** World angle (atan2(z, x)) of each islet in unlock order. */
export const ISLET_ANGLES: readonly number[] = SLOT_ORDER.map((k) => FIRST_SLOT + (k * Math.PI * 2) / SLOTS);

export interface IsletPlacement {
  /** World position of the islet centre. */
  x: number;
  z: number;
  /** World angle from the home island to the islet; also its rotation (local +x points outward). */
  angle: number;
}

export function isletPlacement(index: number): IsletPlacement {
  const angle = ISLET_ANGLES[index % ISLET_ANGLES.length];
  return { x: Math.cos(angle) * RING_RADIUS, z: Math.sin(angle) * RING_RADIUS, angle };
}

/** Half the width of the bridge deck. */
export const BRIDGE_HALF_WIDTH = 0.62;
/** Pandas' centres stay this close to a bridge's centre line. */
export const BRIDGE_WALK_HALF = 0.2;
