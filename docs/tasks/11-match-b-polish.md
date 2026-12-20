# Task 11: match the chosen B picture, part 3: make the gate green and polish what the stills show (TEST branch)

Repo: Mask Parade, branch `task/match-b` (parts 1 and 2 are in the tree, uncommitted: keep them). Target pictures: `docs/design/option-B.png` and `docs/design/reveal-B.png`. Nothing is merged. Do not change `src/plates/*`, the dance paths or `PERFORMER_SCALE`.

## Part A: three steps of the gate fail (fix the layout, not the test, unless said)
1. `npm run test:stage` stops at "Visible choice 0 gold 20" (`scripts/check-stage.mjs` line 279): a selected tag must show more than 100 pixels of exactly `#ffe08a` in its number badge (`[data-choose="1"] span`), an unselected one fewer. The new selected tag is a gold square with a gradient, so the badge has only 20 such pixels. Make the selected badge a solid `#FFE08A` hexagon again (see Part B item 1) so the test holds unchanged.
2. `npm run test:browser` stops in `controlledShow` (`scripts/browser.mjs` line 301): in a narrow stacked layout one of the four checked elements (masks, Confirm, timer, count) is outside the viewport (`elements: [true, true, true, false]`). Find which and which size, and fix the layout so all four are inside at 844x390, 640x360, 540x360, 500x320, 1280x600 and 390x844.
3. `npm run test:look` stops at "1280px mark touches the dancer face" (the tag is 81 by 83 px at 1280x720). Make the tags smaller (at most 64 px at 1920x1080, at least 44 px at the smallest sizes) and lift them so the lower edge is above the hair; the face rectangle rule from task 07 stays.

## Part B: defects seen in the stills (`docs/evidence/match-b/`, run `node scripts/capture-match-b.mjs` after `npm run build`)
1. **Tags**: unselected tags are pale blue hexagons with digits that look cut by a notch; the selected tag became a gold square. Match B: unselected = navy hexagon (`#0E1730`, border `#BFE9FF`) with ivory digits; selected = gold hexagon (`#FFE08A` to `#F2C14E`) with the cone of light and the floor ring. Clean digits (no shadow or clip cutting them); font Teko 700.
2. **The ticker overlaps the Pause button** at the top left. Put the Pause button under the mode tag with 12 px space and start the ticker below it (at 1920x1080 the ticker starts at y 190 or lower). No HUD box may overlap another or any dancer or tag.
3. **Small texts are hard to read over the arena** ("Answer sealed. Wait for the bell.", "Choose 2 numbered masks.", "1 of 2 chosen", "Dance 02 ..."): give them a dark rounded plate (`rgba(7,11,26,.72)`), at least 18 px at 1920x1080, and keep them out of the footlight strip; the bottom left block is the ring, then the phase title (44 px), then one line; the pick bar stays centred at the bottom.
4. **The ring**: the pie fill is fine; the seconds number must be fully inside the ring and not covered by the pie (draw the number above it).
5. **Reveal chips** (task 10 item 3): confirm they appear in the reveal phase for a found, a wrong and a missed pick as in `docs/design/reveal-B.png`; the capture must show them.

## Part C: the capture script
`scripts/capture-match-b.mjs` guesses the right masks wrongly (the score stays 0 and the ticker says "0 / 1 found"). Use the method of `docs/film/capture.mjs` (fixed random source for one start call, then `makePerformance` with the same words, `window.__fixRandom` and `window.__answersFor`) so the first two dances are answered right and the third dance gets one right pick and one wrong pick; then wait for the phase title to change from "Pick their masks" and capture the reveal 0.7 s later. Save `answer.png`, `reveal.png`, `cue.png`, `tracking.png`, `title.png`, `results.png` at 1920x1080.

## Done when
`npm test` (34), `npx tsc --noEmit`, `npm run build`, `npm run test:stage`, `npm run test:browser` (pixel leak stays 0 bytes), `npm run test:look`, `npm run test:layout`, `npm run package`, `npm run test:e2e` with 36 PASS, all green. Name every test you changed on purpose in `docs/JETBRAINS-LOG.md` with the reason. Do not commit, do not run git.
