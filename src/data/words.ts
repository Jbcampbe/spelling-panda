import { LANGUAGES, type Language, type Level, type WordEntry } from '../types';
import enEasy from './words/en/easy.json';
import enMedium from './words/en/medium.json';
import enHard from './words/en/hard.json';
import ptEasy from './words/pt/easy.json';
import ptMedium from './words/pt/medium.json';
import ptHard from './words/pt/hard.json';
import frEasy from './words/fr/easy.json';
import frMedium from './words/fr/medium.json';
import frHard from './words/fr/hard.json';
import esEasy from './words/es/easy.json';
import esMedium from './words/es/medium.json';
import esHard from './words/es/hard.json';

type RawEntry = Omit<WordEntry, 'lang'>;

const withLang = (lang: Language, list: unknown): WordEntry[] =>
  (list as RawEntry[]).map((w) => ({ ...w, lang }));

/** The full static word library (SPEC §14). Validated at build time by scripts/validate-words.ts. */
export const WORDS: Record<Language, Record<Level, WordEntry[]>> = {
  en: { easy: withLang('en', enEasy), medium: withLang('en', enMedium), hard: withLang('en', enHard) },
  pt: { easy: withLang('pt', ptEasy), medium: withLang('pt', ptMedium), hard: withLang('pt', ptHard) },
  fr: { easy: withLang('fr', frEasy), medium: withLang('fr', frMedium), hard: withLang('fr', frHard) },
  es: { easy: withLang('es', esEasy), medium: withLang('es', esMedium), hard: withLang('es', esHard) },
};

/** Languages that have words in every level (a language is offered only once its library exists). */
export const AVAILABLE_LANGUAGES: Language[] = LANGUAGES.filter((l) =>
  Object.values(WORDS[l]).every((list) => list.length > 0),
);

export const ALL_WORDS: WordEntry[] = LANGUAGES.flatMap((l) => [
  ...WORDS[l].easy,
  ...WORDS[l].medium,
  ...WORDS[l].hard,
]);

const byId = new Map(ALL_WORDS.map((w) => [w.id, w]));
export function getWord(id: string): WordEntry | undefined {
  return byId.get(id);
}
