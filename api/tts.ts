/**
 * Server-side ElevenLabs text-to-speech endpoint: GET /api/tts?id=<wordId>&kind=word|sentence, or ?kind=test.
 *
 * Runs as a Vercel function in production and as Vite dev/preview middleware locally (see vite.config.ts).
 * The API key stays on the server: the SDK reads ELEVENLABS_API_KEY from the environment.
 *
 * Only text from the word library (or the fixed parent test phrase) can be spoken, so the public
 * endpoint can't be used to spend credits on arbitrary text. Responses are cacheable by the CDN and
 * the service worker, so each word is normally generated once.
 */
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import enEasy from '../src/data/words/en/easy.json' with { type: 'json' };
import enHard from '../src/data/words/en/hard.json' with { type: 'json' };
import enMedium from '../src/data/words/en/medium.json' with { type: 'json' };
import esEasy from '../src/data/words/es/easy.json' with { type: 'json' };
import esHard from '../src/data/words/es/hard.json' with { type: 'json' };
import esMedium from '../src/data/words/es/medium.json' with { type: 'json' };
import frEasy from '../src/data/words/fr/easy.json' with { type: 'json' };
import frHard from '../src/data/words/fr/hard.json' with { type: 'json' };
import frMedium from '../src/data/words/fr/medium.json' with { type: 'json' };
import ptEasy from '../src/data/words/pt/easy.json' with { type: 'json' };
import ptHard from '../src/data/words/pt/hard.json' with { type: 'json' };
import ptMedium from '../src/data/words/pt/medium.json' with { type: 'json' };

type Lang = 'en' | 'pt' | 'fr' | 'es';

/**
 * Pre-made voices (they work on free plans), each verified by ElevenLabs for its language.
 * Override with ELEVENLABS_VOICE_ID (English), ELEVENLABS_VOICE_ID_PT, ELEVENLABS_VOICE_ID_FR and
 * ELEVENLABS_VOICE_ID_ES. Native library voices (for example Carla for pt-BR, Jeanne for fr-FR or a
 * Castilian voice for es-ES) need a paid plan.
 */
const VOICES: Record<Lang, { env: string; fallback: string }> = {
  en: { env: 'ELEVENLABS_VOICE_ID', fallback: 'JBFqnCBsd6RMkjVDRZzb' }, // George
  pt: { env: 'ELEVENLABS_VOICE_ID_PT', fallback: 'nPczCjzI2devNBz1zQrb' }, // Brian
  fr: { env: 'ELEVENLABS_VOICE_ID_FR', fallback: 'XrExE9yKIg1WjnnlVkGX' }, // Matilda
  es: { env: 'ELEVENLABS_VOICE_ID_ES', fallback: 'EXAVITQu4vr4xnSDxMaL' }, // Sarah
};
const MODEL_ID = 'eleven_v4';
export const TEST_PHRASES: Record<Lang, string> = {
  en: 'Hello! Can you spell panda?',
  pt: 'Olá! Você sabe soletrar panda?',
  fr: 'Bonjour ! Sais-tu écrire panda ?',
  es: '¡Hola! ¿Sabes escribir panda?',
};

interface Entry {
  id: string;
  word: string;
  sentence: string;
  spoken?: string;
  meaning?: string;
}
const library: [Lang, unknown[]][] = [
  ['en', [...enEasy, ...enMedium, ...enHard]],
  ['pt', [...ptEasy, ...ptMedium, ...ptHard]],
  ['fr', [...frEasy, ...frMedium, ...frHard]],
  ['es', [...esEasy, ...esMedium, ...esHard]],
];
const byId = new Map<string, Entry & { lang: Lang }>(
  library.flatMap(([lang, list]) => (list as Entry[]).map((w) => [w.id, { ...w, lang }] as const)),
);

const isLang = (v: string | null): v is Lang => v === 'en' || v === 'pt' || v === 'fr' || v === 'es';

/** Only library text (or a fixed test phrase) is ever spoken. */
export function lookupText(url: URL): { text: string; lang: Lang } | undefined {
  const kind = url.searchParams.get('kind');
  if (kind === 'test') {
    const l = url.searchParams.get('lang');
    const lang = isLang(l) ? l : 'en';
    return { text: TEST_PHRASES[lang], lang };
  }
  const entry = byId.get(url.searchParams.get('id') ?? '');
  if (!entry) return undefined;
  if (kind === 'word') return { text: entry.spoken ?? entry.word, lang: entry.lang };
  if (kind === 'sentence') return { text: entry.sentence, lang: entry.lang };
  // The English meaning is read by the English voice.
  if (kind === 'meaning' && entry.meaning) return { text: entry.meaning, lang: 'en' };
  return undefined;
}

let client: ElevenLabsClient | undefined;

export async function GET(request: Request): Promise<Response> {
  if (!process.env.ELEVENLABS_API_KEY)
    return new Response('ElevenLabs is not configured', { status: 503 });
  const found = lookupText(new URL(request.url));
  if (!found) return new Response('Unknown text', { status: 404 });
  const { text, lang } = found;
  const voice = VOICES[lang];

  try {
    client ??= new ElevenLabsClient();
    const audio = await client.textToSpeech.convert(
      process.env[voice.env] || voice.fallback,
      {
        text,
        modelId: MODEL_ID,
        languageCode: lang,
        outputFormat: 'mp3_44100_128',
        // Steady, clear delivery for young spellers.
        voiceSettings: { stability: 0.75, similarityBoost: 0.75 },
      },
    );
    return new Response(audio, {
      headers: {
        'Content-Type': 'audio/mpeg',
        // Same word + voice always sounds the same: let the browser and CDN keep it.
        'Cache-Control': 'public, max-age=2592000, s-maxage=31536000, immutable',
      },
    });
  } catch (err) {
    console.error('[tts] ElevenLabs request failed:', err);
    return new Response('Speech generation failed', { status: 502 });
  }
}
