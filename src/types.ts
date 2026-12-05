// Shared data model (SPEC §3.1, §14.2). This file is the contract between modules —
// change it only deliberately.

export type Level = 'easy' | 'medium' | 'hard';
export const LEVELS: readonly Level[] = ['easy', 'medium', 'hard'] as const;

/** Lesson languages: US English, Brazilian Portuguese, France French, Spain Spanish. */
export type Language = 'en' | 'pt' | 'fr' | 'es';
export const LANGUAGES: readonly Language[] = ['en', 'pt', 'fr', 'es'] as const;

/** BCP 47 tag for each language's speech and spelling variant. */
export const LANGUAGE_TAG: Record<Language, string> = { en: 'en-US', pt: 'pt-BR', fr: 'fr-FR', es: 'es-ES' };

/**
 * School year a word belongs to, per language (SPEC §14.1):
 * en: US grades K–5; pt: Brazilian "ano" 1–5; fr: CP, CE1, CE2, CM1, CM2; es: Spanish primaria 1º–5º.
 */
export type Grade = 'K' | '1' | '2' | '3' | '4' | '5' | 'CP' | 'CE1' | 'CE2' | 'CM1' | 'CM2';

export type PandaColor =
  | 'classic'
  | 'chocolate'
  | 'rose'
  | 'sky'
  | 'mint'
  | 'lavender'
  | 'coral'
  | 'slate'
  | 'forest'
  | 'plum'
  | 'golden'; // legacy perfect-score reward: never user-selectable, no longer awarded

/** The ten user-selectable colours, in display order. */
export const SELECTABLE_COLORS: readonly Exclude<PandaColor, 'golden'>[] = [
  'classic',
  'chocolate',
  'rose',
  'sky',
  'mint',
  'lavender',
  'coral',
  'slate',
  'forest',
  'plum',
] as const;

/** Terrain of an islet that joins the world when the island fills up. Each appears at most once. */
export type IsletTerrain = 'forest' | 'hills' | 'waterfall' | 'pond' | 'blossom' | 'beach' | 'mushroom';
export const ISLET_TERRAINS: readonly IsletTerrain[] = [
  'forest',
  'hills',
  'waterfall',
  'pond',
  'blossom',
  'beach',
  'mushroom',
] as const;

export interface Profile {
  id: string; // uuid
  name: string; // 1–12 letters as typed
  avatarPandaId: string;
  createdAt: number;
  /**
   * Islets unlocked so far, in unlock order (index = ring slot). Unset on profiles saved before
   * the world could grow: they are migrated when the profile is next opened.
   */
  islets?: IsletTerrain[];
  /** When every islet was unlocked and full for the first time (the rainbow stays for good). */
  worldCompleteAt?: number;
}

export interface Panda {
  id: string;
  profileId: string;
  name: string; // 1–12 letters
  color: PandaColor;
  earnedAt: number;
  onIsland: boolean;
  isStarter: boolean;
  /** Earned with a perfect score: sparkles around the panda (any colour). */
  sparkly?: boolean;
  /** When the panda was last placed on the island (used for "longest on island" eviction, R-BOOK-3). */
  islandSince?: number;
}

export interface WordProgress {
  profileId: string;
  wordId: string;
  level: Level;
  state: 'mastered' | 'missed';
  lastSeenAt: number;
  missedAt?: number;
  cycle: number;
}

export interface LevelCycle {
  profileId: string;
  lang: Language;
  level: Level;
  cycle: number; // starts at 1
}

export interface DeviceSettings {
  voiceURI?: string;
  sfxEnabled: boolean; // default true
  ambientEnabled: boolean; // default false
  /** Language of the parent area. Unset = follow the browser language. */
  uiLang?: Language;
}

export const DEFAULT_SETTINGS: DeviceSettings = { sfxEnabled: true, ambientEnabled: false };

export interface WordEntry {
  id: string; // e.g. "easy-cat" (English) or "pt-easy-gato"
  /** Added when the library loads; not stored in the JSON files. */
  lang: Language;
  word: string; // lowercase letters of the language's alphabet
  level: Level;
  grade: Grade;
  sentence: string;
  homophoneGroup?: string;
  /** What speech reads in place of `word`, e.g. a noun with its article ("le chat"). */
  spoken?: string;
  /** Short English description, read aloud by the English-meaning button (pt and fr only). */
  meaning?: string;
}

/** Outcome of a single word within a lesson. */
export type WordOutcome = 'correct' | 'missed';

export interface WordResult {
  wordId: string;
  outcome: WordOutcome;
  firstTry: boolean; // spelled right on try 1 (earns a star)
}

export type Reward = { kind: 'none' } | { kind: 'panda' } | { kind: 'sparkly' };
