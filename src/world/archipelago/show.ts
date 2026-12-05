/** Phases of a world show and the progress the renderers read (see Director.tsx). */
import type { WorldShow } from '../types';

export type Phase = 'rise' | 'return' | 'arrival' | 'complete' | 'done';
export const PHASES: readonly Phase[] = ['rise', 'return', 'arrival', 'complete', 'done'];

export interface ShowProgress {
  /** Islet rise (0 below the clouds … 1 in place); islets not listed are in place. */
  rise: Map<number, number>;
  /** Bridge build progress per islet (missing = built). */
  build: Map<number, number>;
  /** Rainbow 0 … 1. */
  rainbow: number;
}

export function firstPhase(show: WorldShow | undefined): Phase {
  if (!show) return 'done';
  if (show.rise?.length) return 'rise';
  if (show.returning?.length) return 'return';
  if (show.arrivalPandaId) return 'arrival';
  if (show.complete) return 'complete';
  return 'done';
}

export function nextPhase(show: WorldShow, after: Phase): Phase {
  const order = PHASES.slice(PHASES.indexOf(after) + 1);
  for (const p of order) {
    if (p === 'return' && show.returning?.length) return p;
    if (p === 'arrival' && show.arrivalPandaId) return p;
    if (p === 'complete' && show.complete) return p;
    if (p === 'done') return p;
  }
  return 'done';
}

