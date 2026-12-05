# Panda World Spelling

Panda World Spelling is a spelling game for young children. A child hears a word, types it on an on-screen keyboard, and gets a sentence hint if they need one. Lessons are in US English, Brazilian Portuguese, French or Spanish from Spain; the child picks a flag before each lesson. Each lesson has 10 words across three levels: Easy, Medium and Hard. A lesson with 8 or more correct answers earns a panda for the child's world. The app is a Progressive Web App (PWA). It works offline after the first load and can be added to a home screen.

## Local development

Requirements: Node.js 20 or later.

```sh
npm install
npm run dev
```

Open the URL that Vite prints (usually http://localhost:5173).

## Scripts

| Script                   | What it does                                                  |
| ------------------------ | ------------------------------------------------------------- |
| `npm run dev`            | Start the Vite dev server with hot reload.                    |
| `npm run build`          | Validate the word library, type-check, then build to `dist/`. |
| `npm run preview`        | Serve the built `dist/` folder locally.                       |
| `npm run lint`           | Run ESLint.                                                   |
| `npm run format`         | Format the project with Prettier.                             |
| `npm run typecheck`      | Run the TypeScript compiler in build mode.                    |
| `npm run validate:words` | Check the word library files. Add `-- --lang pt` or `-- --level easy` to check one part. |

## Editing the word library

Words live in one folder per language, with one file per level:

- `src/data/words/en/{easy,medium,hard}.json` (US English)
- `src/data/words/pt/{easy,medium,hard}.json` (Brazilian Portuguese)
- `src/data/words/fr/{easy,medium,hard}.json` (French)
- `src/data/words/es/{easy,medium,hard}.json` (Spanish from Spain)

Each file is a JSON array of entries. An English entry looks like this:

```json
{
  "id": "easy-cat",
  "word": "cat",
  "level": "easy",
  "grade": "K",
  "sentence": "The cat sleeps on the soft green rug.",
  "homophoneGroup": "optional-tag"
}
```

A Portuguese, French or Spanish entry has two more fields:

```json
{
  "id": "fr-hard-chœur",
  "word": "chœur",
  "spoken": "le chœur",
  "level": "hard",
  "grade": "CM2",
  "sentence": "Le chœur de l'école chante au concert.",
  "meaning": "choir",
  "homophoneGroup": "chœur-cœur"
}
```

- `id` must be unique and never reused for a different word. Portuguese, French and Spanish ids start with the language and level, such as `pt-easy-`, `fr-hard-` or `es-medium-`.
- `word` is lowercase. English uses a to z only. Portuguese, French and Spanish also allow their accented letters (Spanish: á é í ó ú ü ñ) (the ones on the keyboard's long-press pop-ups). No capitals, names, contractions, hyphens or apostrophes.
- `level` is `easy`, `medium` or `hard`. `grade` must match the level:
  - English: Easy uses K or 1, Medium uses 2 or 3, Hard uses 4 or 5.
  - Portuguese (school year, 1º–5º ano): Easy uses 1 or 2, Medium uses 3 or 4, Hard uses 5.
  - French: Easy uses CP or CE1, Medium uses CE2 or CM1, Hard uses CM2.
  - Spanish (Spain, 1º–5º de primaria): Easy uses 1 or 2, Medium uses 3 or 4, Hard uses 5.
- `spoken` is optional. It is what the voice says instead of the word. Use it for nouns with their article (`o pão`, `l'arbre`) so words that sound alike can be told apart. It must contain the word once and have at most 3 words.
- `meaning` is required for Portuguese, French and Spanish. It is a short English meaning (16 words or fewer), spoken when the child presses the US flag button.
- `sentence` has 5 to 14 words. It must use the word exactly once, in the same form.
- `homophoneGroup` is optional. Words that sound the same (for example bear and bare) share a tag. Each tag needs at least two words, and their sentences must make the meaning clear.

Content rules:

- Use family-friendly words and sentences only.
- Do not use heteronyms (words spelled the same but said differently, such as read, lead or wind).
- Do not include words with two accepted spellings (such as gray and grey, or French clé and clef). French words where the 1990 reform only drops a circumflex on i or u (boîte, boite) are fine: the app accepts both. Spanish uses the vocabulary of Spain (coche, zumo, ordenador, deberes) and avoids words that are rude in other Spanish-speaking countries.
- Each level should hold about 500 words in each language.

After you edit a file, run:

```sh
npm run validate:words
```

The script fails if a rule is broken. It also prints a list of words that may need a human check. Check those by hand.

## Project structure

```
src/
  game/     Game logic: scoring, tries, word queue, rewards
  speech/   Text-to-speech providers and voice choice
  storage/  Saved profiles and progress (IndexedDB)
  world/    3D world, islets and pandas (react-three-fiber)
  ui/       Screens and the on-screen keyboard
  data/     Word library and name lists
  audio/    Sound effects (Web Audio)
public/     Icons and other static files
scripts/    Build-time checks (word validator)
```

## The panda world

Pandas live on a floating home island that holds 12. When a child earns a panda and the world is full, a new islet rises from the clouds, a rope bridge is built to it, and the new panda arrives there. Each islet holds 8 more pandas. There are 7 islets, each with its own terrain, unlocked in a random order: forest, hills, waterfall, pond, cherry blossom, beach and mushroom glade. Pandas wander across the bridges and do things that suit each terrain, such as swimming in the pond, rolling down the hills or bouncing on the giant mushrooms.

When all 7 islets are unlocked and full (68 pandas), the world-complete celebration plays once and a rainbow stays over the world. After that, each new panda sends the one that has been out longest back to the Panda Book.

Profiles saved before islets existed get the islets they need for every panda they have earned the next time they are opened, with a short welcome show.

In the world, pinch or scroll out to see the whole archipelago, and double-tap an islet to fly to it. Any show (new islet, welcome, celebration) can be skipped with the button in the corner.

To work on the 3D world without playing lessons, open `/world-dev.html` on the dev server. URL options: `islets=N` (or a comma list of terrains), `n=` (number of pandas), `tier=` (quality tier), `rainbow=1`, `still=1` and `ui=0`. In the console, `__pw.grow()`, `__pw.complete()`, `__pw.arrive()` and `__pw.evict()` play the shows.

## Testing without speech

Add `?mockSpeech=1` to the URL, for example `http://localhost:5173/?mockSpeech=1`. The app then uses a mock speech provider instead of the browser's voices. This is useful on desktops or in automated tests.

## Voices

When online, words are spoken by ElevenLabs voices through `/api/tts`. Put `ELEVENLABS_API_KEY` in `.env.local` for local development, or in the Vercel project settings. Each language has a default voice. To use another one, set `ELEVENLABS_VOICE_ID` (English), `ELEVENLABS_VOICE_ID_PT`, `ELEVENLABS_VOICE_ID_FR` or `ELEVENLABS_VOICE_ID_ES`. Voices from the ElevenLabs library, such as native Portuguese, French and Castilian Spanish voices, need a paid ElevenLabs plan. Without a key, or offline, the app uses the device's own voices.

## Deploy to Vercel

1. Push this repository to GitHub.
2. In Vercel, choose **Add New Project** and import the GitHub repository.
3. Set **Framework Preset** to **Vite**.
4. Set **Build Command** to `npm run build`.
5. Set **Output Directory** to `dist`.
6. Click **Deploy**.

The file `vercel.json` already sets the single-page app rewrite and the no-cache header for `sw.js`.

## Install on a phone

**iPhone (Safari):** open the app, tap the Share button, then tap **Add to Home Screen**.

**Android (Chrome):** open the app, tap the menu (three dots), then tap **Install app** or **Add to Home screen**.

Installing the app helps keep the child's progress safe on the device.
