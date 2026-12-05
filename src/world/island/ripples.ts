/** Shared state for each pond's swimmer ripples (read by the water shaders). */
import * as THREE from 'three';

export const MAX_SWIMMERS = 4;

const ponds = new Map<string, THREE.Vector3[]>();

/**
 * Swimmer slots of one pond, written by the herd every frame: x, y = position in the water
 * plane's own space (local x - pond x, pond z - local z), z = ripple strength 0..1.
 */
export function pondSwimmers(key: string): THREE.Vector3[] {
  let s = ponds.get(key);
  if (!s) {
    s = Array.from({ length: MAX_SWIMMERS }, () => new THREE.Vector3());
    ponds.set(key, s);
  }
  return s;
}

/** Clear every pond's swimmers (start of a herd frame). */
export function clearSwimmers(): void {
  for (const s of ponds.values()) for (const v of s) v.z = 0;
}
