/** Web Audio synthesised sound effects. Implementation in sfxEngine.ts. */
export type SfxName =
  | 'correct'
  | 'tryAgain'
  | 'squeak'
  | 'tap'
  | 'key'
  | 'fanfare'
  | 'fanfareGolden'
  | 'reveal'
  | 'pickup'
  | 'drop'
  | 'splash'
  | 'munch'
  /** A new islet rising through the clouds. */
  | 'rise'
  /** One bridge plank laid. */
  | 'plank'
  /** The bridge is finished. */
  | 'tada'
  | 'firework';

export interface SfxEngine {
  /** Must be called from a user gesture once to unlock audio on iOS. Safe to call repeatedly. */
  unlock(): void;
  play(name: SfxName): void;
  setSfxEnabled(enabled: boolean): void;
  setAmbientEnabled(enabled: boolean): void;
  /** Duck ambient while speech is playing. */
  setDucked(ducked: boolean): void;
}
