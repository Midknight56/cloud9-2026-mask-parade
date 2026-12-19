# Task 06: the "Midnight Arena" look for every page and panel (HTML and CSS only)

Repo: Mask Parade (TypeScript, Canvas 2D stage, HTML and CSS interface). The game is getting a new "Midnight Arena" look. This task restyles the whole HTML and CSS interface: `index.html`, `playbill.html`, `src/style.css` and, only where a class hook is needed, the DOM building code in `src/screens.ts`, `src/playbill.ts`, `src/booth/marquee.ts`, `src/main.ts`. The canvas stage drawing (`src/dance/art.ts`, plates) is NOT part of this task.

Reference picture of the look: `docs/design/midnight-arena-mock.html` (a static mock, open it to see the CSS patterns: skewed plates, hex number tags, an ability-bar phase timer, a score bug, a pick bar). Do not link it from the game.

## New files already in the repo
`src/fonts/Teko-500|600|700.woff2`, `src/fonts/Rajdhani-500|600|700.woff2`, `src/fonts/FONT-LICENSES.txt`, `src/art/arena-bg.jpg` (a dark, blurred 1920 by 1080 arena picture for the page background).

## The look (tokens, put them in CSS variables at the top of `style.css`)
- Midnight `#070B1A`, panel `rgba(7,12,30,.90)`, gold `#F2C14E`, bright gold `#FFE08A`, ivory `#F6F1E4`, beam `#BFE9FF`, amber `#FFB347`, dim `#8E9BB8`. No red, no purple.
- Fonts: `Teko` (500, 600, 700) in capitals for titles, numbers, labels and buttons. `Rajdhani` (500, 600, 700) for body text. `@font-face` with the local files, `font-display: block`, no network. Replace the old serif and system font stacks everywhere.
- Panels: dark glass with a 2 px beam coloured edge, a cut corner (`clip-path` polygon, 14 px), no rounded corners. Plates for chips are skewed (`skewX(-12deg)`, with the text counter skewed back).
- Buttons: `.button.gold` is a gold gradient plate with dark text; `.button.outline` is a dim outline plate; both with a cut corner and a clearly visible keyboard focus (3 px bright gold outline plus 2 px midnight gap).
- Page background: `arena-bg.jpg`, `background-size: cover`, fixed, over `#070B1A`.

## What to restyle (keep every id, class, ARIA label and `data-*` that the code or tests use)
1. `.mast` header: wordmark in Teko with the small gold tag, nav as dim plates.
2. Stage frame `.stage-side`, `.stage-head` (kicker chip, act name, act marker "01 / 06" as a score-bug plate).
3. `#timeline` (four `span[data-phase]` ticks): make it an ability bar: four skewed segments with CSS-only labels CUE, TRACK, ANSWER, REVEAL (use `::after { content: attr(data-phase) }` and uppercase; the segment of the current phase is gold, past segments dimmer gold, future segments dim). Widths proportional to 1.5, 3.5, 3, 1 (flex-grow). Keep what the JS sets.
4. `#marks` numbered mask buttons (`.mark`): hexagon tags (flat top hexagon with `clip-path`), Teko numbers, selected state gold with dark number plus a visible check from the existing markup; keyboard focus ring visible; hit area at least 44 by 44 px; positions are set by JS, do not change them.
5. `#title-panel`, `#live-panel` (phase title, description, selection count, `#confirm`, points, pause), `#results-panel` (points as a big gold number, the `dl` rows, `#tallies` chips as small gold medals, QR box on a white plate with quiet zone kept, initials box, again, reset note), `#spectator-panel`, dialogs (settings, how to play, pause), `#house-board` and `#home-leaders` (leader rows as dark plates with gold rank).
6. The second screen marquee (`?marquee`) and the operator page (`?operator=1`): same plates, big readable rows (rank, alias, points at least 36 px at 1920 wide).
7. `playbill.html` (the phone page): a header band with the arena picture, plates, gold points, the six dance medals. Phone first, 390 px.
8. High contrast and reduced decoration settings: keep their classes working (borders brighter, no animation). `prefers-reduced-motion`: no animation.

## Rules that must not break
- No change to game logic, scoring, timing, choreography, input. No new remote request. No new words except what the pages already say.
- Text contrast at least 4.5 to 1 (3 to 1 for text 24 px and up) from computed colours. Colour is never the only signal (selected, found, missed keep a mark and a word).
- Everything must fit with no overflow and no overlap at 1280x720, 1366x768, 1920x1080 and 390 px wide (the existing browser flow checks these; keep it green).
- Public text rules: no dashes between words, no words about how art was made.
- Add every new file to `staticFiles` in `scripts/build.mjs` (fonts and `arena-bg.jpg`) and to any test or script that lists the package files (`scripts/package.mjs`, `scripts/test-package.mjs`). Add a notice for the two fonts (SIL Open Font License 1.1, see `src/fonts/FONT-LICENSES.txt`) to `docs/RIGHTS.md`, and replace the sentence there and in the README that says the game uses system fonts.

## Tests first (write them, show them fail, then pass)
Add `scripts/check-look.mjs` (npm script `test:look`) in the style of `scripts/browser.mjs` (installed Chrome, headless, `--mute-audio`, the packaged `dist` served the way the other scripts serve it; run `npm run build` first). For the lobby, a ranked run reaching the answer phase (use the fake clock the other scripts use), the results panel, the marquee and `playbill.html` (valid hash link as `scripts/e2e.mjs` makes one), at 390, 1280 and 1920 wide:
- the fonts load (`document.fonts.check('600 24px "Teko"')`, `document.fonts.check('600 18px "Rajdhani"')`) and the title's computed `font-family` starts with `Teko`;
- no horizontal scroll and no element wider than the viewport;
- `.mark` buttons are at least 44 by 44 px, inside the stage box, and have a non empty `clip-path`;
- the four `#timeline` ticks have different computed backgrounds for past, current and future phases;
- zero console errors, zero page errors, zero failed requests, requests only to the local server;
- contrast at least 4.5 (3 for large text) for the title, the points number, a leader row, the confirm button and a mark;
- `document.styleSheets[0].cssRules.length > 0`.
It must fail now (no fonts yet) and pass at the end.

## Done when
`npm test`, `npx tsc --noEmit`, `npm run test:stage`, `npm run test:browser`, `npm run test:look` pass. Do not touch `src/dance/*` or `src/play/*`. Do not commit and do not run git.
