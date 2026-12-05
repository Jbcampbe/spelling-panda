# Notes for Claude

- This project has no automated tests, and none should be added. Do not write unit, component or end-to-end tests.
- Validate every change manually in the browser instead: run `npm run dev`, use `?mockSpeech=1` when speech gets in the way (it exposes `window.__PANDA_DEBUG__.currentWord`), and walk through the screens the change touches.
- Before opening a pull request, run `npm run lint`, `npm run typecheck` and `npm run build` (the build also runs the word validator).
- Attach screenshots of the changed screens to every pull request (`gh pr create --attach 'shot.png#description'`), so the change can be reviewed and merged from the PR alone.
- Keep the README up to date in the same branch as the change.
- Never commit `.env.local`; it holds the ElevenLabs API key.

## Product rules

The original spec has been retired. These rules from it still apply:

- Performance: smooth 60 fps on roughly iPhone 11 / 2020 mid-range Android phones. Quality steps down automatically on weaker devices (pixel ratio, shadows, decor density, and how many pandas animate at full rate). Weaker devices never hide pandas.
- First load stays under about 3 MB gzipped, not counting the word library. The 3D scene is lazy-loaded after the profile picker.
- Kids' UI is icon-only: a child must be able to get around without reading. Text appears only as learning content, as names, or in the parent area. Touch targets are at least 48 px, and primary actions (Play, Enter, Next) are at least 64 px.
- Never a blank screen: the root error boundary and the startup safety net in `index.html` catch render crashes, failed script loads and an app that has drawn nothing after 8 s, and show a large reload button with the error details.
- Rewards: a lesson scoring 8/10 or 9/10 earns a panda; 10/10 earns a sparkly panda (any colour, with sparkles).
- World capacity: the home island holds 12 pandas. When a panda is earned and the world is full, a new islet (one of 7 terrains, random order, no repeats) rises with its bridge and holds 8 more, up to 7 islets (68 pandas). After that the world-complete celebration plays once, and from then on the panda that has been out longest goes back to the Book.
- Code comments still cite the old spec's requirement ids (for example `R-BOOK-3`, `SPEC §14`). Treat them as labels for the rule the code implements; the spec itself is gone.
