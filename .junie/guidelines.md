# Guidelines for Junie in this repo (Mask Parade)

- Stage named files only. Never `git add -A` and never `git add .`.
- Commit messages are plain: one line that says what changed. No `Co-authored-by` lines and no signatures.
- Write the failing test first, show it fail, then make it pass. Keep old tests green.
- Match data is not used by this game. Never add secrets, keys or logo files.
- Public text: short plain sentences, no dashes between words, no hype.
- Never change dance paths, `src/dance/stage.ts` constants or `src/dance/validate.ts`: the separation audit depends on them.

## Test commands

- `npm test` (Node unit tests, includes QR decode checks with OpenCV when installed).
- `npx tsc --noEmit` must print nothing.
- `npm run build`, then `node scripts/check-stage.mjs` (stage and pixel leak checks) and `node scripts/browser.mjs` (headless Chrome, the whole booth flow with every feature on).
- `npm run test:slow` (a ranked show on a processor six times slower must reach the daily board).
- The browser flow must also check that the stylesheet parses (`document.styleSheets[0].cssRules.length > 0`).
- Run `npm ci` once first. Browser runs are muted and headless; read free memory first (8 GB floor).
