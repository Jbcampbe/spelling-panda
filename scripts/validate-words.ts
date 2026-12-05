/**
 * Word library validator (content rules in the README). Usage:
 *   npm run validate:words                          # validate every language (fails build on error)
 *   npm run validate:words -- --lang pt             # one language only
 *   npm run validate:words -- --lang pt --level easy
 *
 * A language whose three files are all empty is reported as "not included yet" and skipped, so a
 * new language can be added one level at a time.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { alphabet } from '../src/game/language.ts';

type Level = 'easy' | 'medium' | 'hard';
type Lang = 'en' | 'pt' | 'fr' | 'es';
const LEVELS: Level[] = ['easy', 'medium', 'hard'];
const LANGS: Lang[] = ['en', 'pt', 'fr', 'es'];

const GRADES: Record<Lang, Record<Level, string[]>> = {
  en: { easy: ['K', '1'], medium: ['2', '3'], hard: ['4', '5'] },
  pt: { easy: ['1', '2'], medium: ['3', '4'], hard: ['5'] },
  fr: { easy: ['CP', 'CE1'], medium: ['CE2', 'CM1'], hard: ['CM2'] },
  es: { easy: ['1', '2'], medium: ['3', '4'], hard: ['5'] },
};
const TARGET = 500;
const TOLERANCE = 0.15;
const MEANING_MAX_WORDS = 16;

// Terms flagged for human review (report only, does not fail).
const DENYLIST: Record<Lang, string[]> = {
  en: [
    'kill', 'dead', 'death', 'die', 'blood', 'gun', 'knife', 'sword', 'war', 'fight', 'hit',
    'punch', 'bomb', 'shoot', 'scary', 'ghost', 'monster', 'devil', 'hell', 'god', 'church',
    'pray', 'beer', 'wine', 'drunk', 'drug', 'smoke', 'kiss', 'love', 'date', 'poop', 'pee',
    'fart', 'butt', 'vote', 'president', 'hate', 'stupid', 'dumb', 'ugly', 'fat', 'sexy',
    'cigarette', 'pistol', 'weapon', 'grave', 'coffin', 'witch', 'demon', 'angel', 'heaven',
  ],
  pt: [
    'matar', 'morto', 'morte', 'morrer', 'sangue', 'arma', 'faca', 'espada', 'guerra', 'briga',
    'bater', 'soco', 'bomba', 'atirar', 'fantasma', 'monstro', 'diabo', 'inferno', 'deus',
    'igreja', 'rezar', 'cerveja', 'vinho', 'bêbado', 'droga', 'fumar', 'cigarro', 'beijo',
    'namorar', 'cocô', 'xixi', 'pum', 'bunda', 'votar', 'presidente', 'odiar', 'burro', 'feio',
    'gordo', 'bruxa', 'demônio', 'anjo', 'túmulo', 'caixão', 'pistola',
  ],
  fr: [
    'tuer', 'mort', 'mourir', 'sang', 'arme', 'couteau', 'épée', 'guerre', 'bagarre', 'frapper',
    'coup', 'bombe', 'tirer', 'fantôme', 'monstre', 'diable', 'enfer', 'dieu', 'église', 'prier',
    'bière', 'vin', 'ivre', 'drogue', 'fumer', 'cigarette', 'bisou', 'baiser', 'amoureux', 'caca',
    'pipi', 'prout', 'fesses', 'voter', 'président', 'détester', 'bête', 'moche', 'gros',
    'sorcière', 'démon', 'ange', 'paradis', 'cercueil', 'pistolet',
  ],
  es: [
    'matar', 'muerto', 'muerte', 'morir', 'sangre', 'arma', 'cuchillo', 'espada', 'guerra',
    'pelea', 'pegar', 'golpe', 'bomba', 'disparar', 'fantasma', 'monstruo', 'diablo', 'infierno',
    'dios', 'iglesia', 'rezar', 'cerveza', 'vino', 'borracho', 'droga', 'fumar', 'cigarro', 'beso',
    'novio', 'novia', 'caca', 'pipí', 'pedo', 'trasero', 'votar', 'presidente', 'odiar', 'tonto',
    'feo', 'gordo', 'bruja', 'demonio', 'ángel', 'tumba', 'ataúd', 'pistola', 'coger', 'concha',
  ],
};

interface Entry {
  id: unknown;
  word: unknown;
  level: unknown;
  grade: unknown;
  sentence: unknown;
  homophoneGroup?: unknown;
  spoken?: unknown;
  meaning?: unknown;
}

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = join(here, '..', 'src', 'data', 'words');

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Whole-word matches; letters with accents count as letters, so "é" never splits a word. */
export function countWholeWord(sentence: string, word: string): number {
  const re = new RegExp(`(?<!\\p{L})${escapeRe(word)}(?!\\p{L})`, 'giu');
  return (sentence.normalize('NFC').match(re) ?? []).length;
}

export function sentenceWordCount(sentence: string): number {
  // French puts spaces before ? ! : ; — those marks are not words.
  return sentence
    .trim()
    .split(/\s+/)
    .filter((w) => /\p{L}|\d/u.test(w)).length;
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function load(lang: Lang, level: Level): unknown {
  return JSON.parse(readFileSync(join(dataDir, lang, `${level}.json`), 'utf8'));
}

function main(): void {
  const onlyLang = arg('--lang') as Lang | undefined;
  const onlyLevel = arg('--level') as Level | undefined;
  const langs = onlyLang ? [onlyLang] : LANGS;
  const levels = onlyLevel ? [onlyLevel] : LEVELS;
  const errors: string[] = [];
  const flagged: string[] = [];
  const ids = new Set<string>();

  for (const lang of langs) {
    const all = LEVELS.map((l) => load(lang, l));
    if (all.every((r) => Array.isArray(r) && r.length === 0)) {
      console.log(`${lang}: not included yet (all levels empty), skipped`);
      continue;
    }
    const letters = new Set(alphabet(lang));
    const groups = new Map<string, string[]>();

    for (const level of levels) {
      const raw = load(lang, level);
      const file = `${lang}/${level}.json`;
      if (!Array.isArray(raw)) {
        errors.push(`${file}: not an array`);
        continue;
      }
      const words = new Set<string>();
      (raw as Entry[]).forEach((e, i) => {
        const where = `${file}[${i}]${typeof e.word === 'string' ? ` "${e.word}"` : ''}`;
        const allowed = ['id', 'word', 'level', 'grade', 'sentence', 'homophoneGroup'];
        if (lang !== 'en') allowed.push('spoken', 'meaning');
        for (const k of Object.keys(e)) {
          if (!allowed.includes(k)) errors.push(`${where}: unknown key "${k}"`);
        }
        if (typeof e.id !== 'string' || !e.id) errors.push(`${where}: id missing`);
        else if (ids.has(e.id)) errors.push(`${where}: duplicate id ${e.id}`);
        else {
          ids.add(e.id);
          if (lang !== 'en' && !e.id.startsWith(`${lang}-${level}-`))
            errors.push(`${where}: id must start with "${lang}-${level}-"`);
        }
        if (typeof e.word !== 'string' || !e.word) {
          errors.push(`${where}: word missing`);
          return;
        }
        if (e.word !== e.word.normalize('NFC')) errors.push(`${where}: word must be NFC-normalised`);
        const bad = [...e.word].filter((c) => !letters.has(c));
        if (bad.length) errors.push(`${where}: word has letters not in the ${lang} alphabet: ${bad.join(' ')}`);
        if (words.has(e.word)) errors.push(`${where}: duplicate word in level`);
        words.add(e.word);
        if (e.level !== level) errors.push(`${where}: level "${String(e.level)}" != file ${level}`);
        if (typeof e.grade !== 'string' || !GRADES[lang][level].includes(e.grade))
          errors.push(`${where}: grade "${String(e.grade)}" not valid for ${lang} ${level} (${GRADES[lang][level].join(', ')})`);
        if (typeof e.sentence !== 'string') {
          errors.push(`${where}: sentence missing`);
          return;
        }
        const n = sentenceWordCount(e.sentence);
        if (n < 5 || n > 14) errors.push(`${where}: sentence has ${n} words (need 5–14)`);
        const c = countWholeWord(e.sentence, e.word);
        if (c !== 1) errors.push(`${where}: sentence contains word ${c} times (need exactly 1)`);
        if (e.homophoneGroup !== undefined) {
          if (typeof e.homophoneGroup !== 'string' || !e.homophoneGroup)
            errors.push(`${where}: homophoneGroup must be a non-empty string`);
          else groups.set(e.homophoneGroup, [...(groups.get(e.homophoneGroup) ?? []), e.word]);
        }
        if (e.spoken !== undefined) {
          if (typeof e.spoken !== 'string' || countWholeWord(e.spoken, e.word) !== 1)
            errors.push(`${where}: spoken must contain the word once`);
          else if (sentenceWordCount(e.spoken) > 3) errors.push(`${where}: spoken should be the word plus its article`);
        }
        if (lang !== 'en') {
          if (typeof e.meaning !== 'string' || !e.meaning.trim()) errors.push(`${where}: meaning missing`);
          else if (sentenceWordCount(e.meaning) > MEANING_MAX_WORDS)
            errors.push(`${where}: meaning has more than ${MEANING_MAX_WORDS} words`);
        }
        const text = `${e.word} ${e.sentence}`.toLowerCase();
        for (const term of DENYLIST[lang]) {
          if (countWholeWord(text, term) > 0) flagged.push(`${where}: contains "${term}" — "${e.sentence}"`);
        }
      });
      const min = Math.round(TARGET * (1 - TOLERANCE));
      const max = Math.round(TARGET * (1 + TOLERANCE));
      if (raw.length < min || raw.length > max) errors.push(`${file}: ${raw.length} words (need ${min}–${max})`);
      console.log(`${file}: ${raw.length} words`);
    }

    if (!onlyLevel) {
      for (const [g, members] of groups) {
        if (members.length < 2) errors.push(`${lang}: homophoneGroup "${g}" has only ${members.length} member`);
      }
    }
  }

  if (flagged.length) {
    console.log(`\nBlocklist report (${flagged.length}, for human review):`);
    for (const f of flagged) console.log(`  ${f}`);
  }
  if (errors.length) {
    console.error(`\n${errors.length} error(s):`);
    for (const e of errors) console.error(`  ${e}`);
    process.exit(1);
  }
  console.log('\nWord library OK');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
