import type { Language, Level } from '../types.ts';

/**
 * Accented letters offered by long-pressing a base key (SPEC R-KEY-7), per language.
 * English has none. Order is the order shown in the pop-up.
 */
export const ACCENTS: Record<Language, Readonly<Record<string, readonly string[]>>> = {
  en: {},
  pt: {
    a: ['á', 'â', 'ã'],
    e: ['é', 'ê'],
    i: ['í'],
    o: ['ó', 'ô', 'õ'],
    u: ['ú'],
    c: ['ç'],
  },
  fr: {
    a: ['à', 'â'],
    e: ['é', 'è', 'ê', 'ë'],
    i: ['î', 'ï'],
    o: ['ô', 'œ'],
    u: ['ù', 'û'],
    c: ['ç'],
  },
  es: {
    a: ['á'],
    e: ['é'],
    i: ['í'],
    o: ['ó'],
    u: ['ú', 'ü'],
    n: ['ñ'],
  },
};

const BASE = 'abcdefghijklmnopqrstuvwxyz';

/** Every letter a word in `lang` may contain. */
export function alphabet(lang: Language): string {
  return BASE + Object.values(ACCENTS[lang]).flat().join('');
}

/** True if `ch` is a single letter that can be typed for `lang` (physical keyboards, R-KEY-3). */
export function isTypable(lang: Language, ch: string): boolean {
  const c = ch.normalize('NFC').toLowerCase();
  return c.length === 1 && alphabet(lang).includes(c);
}

/** The ligature counts as its two letters everywhere: "coeur" = "cœur" (SPEC R-LSN-6). */
function unligature(s: string): string {
  return s.replace(/œ/g, 'oe');
}

function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
}

/**
 * French: since the 1990 spelling reform the circumflex on i and u is optional ("boîte" and
 * "boite" are both correct), so it never counts against the child. The library leaves out the
 * few words where it changes the meaning (mûr, sûr, dû).
 */
function optionalCircumflex(s: string): string {
  return s.replace(/î/g, 'i').replace(/û/g, 'u');
}

/** Accents are ignored on Easy and must be exact on Medium and Hard (SPEC R-LSN-6). */
export function accentsRequired(level: Level): boolean {
  return level !== 'easy';
}

/** R-LSN-6: case-insensitive, trimmed, exact — except the ligature, circumflex and Easy-level rules. */
export function answersMatch(input: string, word: string, level: Level, lang: Language): boolean {
  const norm = (s: string) => {
    let t = unligature(s.trim().normalize('NFC').toLowerCase());
    if (lang === 'fr') t = optionalCircumflex(t);
    return accentsRequired(level) ? t : stripAccents(t);
  };
  return norm(input) === norm(word);
}
