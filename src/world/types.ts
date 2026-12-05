import type { IsletTerrain, Panda } from '../types';

/**
 * A one-off sequence the world plays (then reports with `onShowDone`). Steps run in order and
 * any of them may be missing: islets rise and their bridges build, pandas come back from the
 * Book, a new panda drops in, and the world-complete celebration. A tap skips the rest.
 */
export interface WorldShow {
  /** Changes for every new show. */
  key: string;
  /** Indices (into `islets`) of the islets rising, in order. */
  rise?: number[];
  /** Pandas dropping back in from the Book (they appear after the islets have risen). */
  returning?: string[];
  /** The newly earned panda: it drops in and the camera zooms to it, then eases back. */
  arrivalPandaId?: string;
  /** Index of the islet the new panda lands on (home island when unset). */
  arrivalIslet?: number;
  /** Pandas just sent back to the Book: they play a brief "poof" as they leave. */
  evicted?: string[];
  /** Fireworks over the world, every panda cheers, and the rainbow appears. */
  complete?: boolean;
}

export interface WorldProps {
  /** The pandas in the world (already filtered by the UI). */
  pandas: Panda[];
  /** Islets unlocked so far, in unlock order (index = ring slot). */
  islets: readonly IsletTerrain[];
  /** Every islet unlocked and filled once: a rainbow arches over the world. */
  worldComplete?: boolean;
  /** When true rendering stops completely (also stops while the tab is hidden). */
  paused: boolean;
  /** Visual dim of the whole world (CSS filter on the canvas wrapper). */
  dimmed?: boolean;
  /** Sequence to play now (new islet, new panda, returning pandas, celebration). */
  show?: WorldShow;
  onShowDone?: () => void;
  /** Called when a panda is tapped (UI plays the squeak sfx). */
  onPandaTap?: (panda: Panda) => void;
  /** Disables idle camera drift and shortens transitions. Defaults to prefers-reduced-motion. */
  reducedMotion?: boolean;
  /** Dev/testing only: lock the quality tier (0 = best … 3 = lowest) and disable adaptive stepping. */
  forceQualityTier?: number;
}
