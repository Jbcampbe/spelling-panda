# Notes for Claude

- This project has no automated tests, and none should be added. Do not write unit, component or end-to-end tests.
- Validate every change manually in the browser instead: run `npm run dev`, use `?mockSpeech=1` when speech gets in the way (it exposes `window.__PANDA_DEBUG__.currentWord`), and walk through the screens the change touches.
- Before opening a pull request, run `npm run lint`, `npm run typecheck` and `npm run build` (the build also runs the word validator).
- Attach screenshots of the changed screens to every pull request (`gh pr create --attach 'shot.png#description'`), so the change can be reviewed and merged from the PR alone.
- `SPEC.md` is the source of truth. Keep it, and the README, up to date in the same branch as the change.
- Never commit `.env.local`; it holds the ElevenLabs API key.
