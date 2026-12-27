# Mask Parade development status

## 0.5.0 · December 20, 2026

Since 0.4.0 the stage fills the screen with the HUD over it, the six dancer dances hang each lantern at its bearer's hip, and the playbill page has its own layout again.

On December 21 the second screen got its spacing corrected at 1000 by 800, at 1280 by 1024 and at 1,031 to 1,060 px of height, where the card touched the top edge. A 768 by 1024 tablet gets the same fix. 1920 by 1080 and 1280 by 720 are the same pixel for pixel. `npm run test:browser` now measures 71 board sizes.

On December 23 [a fault hunt in JetBrains Air](AIR-FAULT-HUNT.md) and one Junie task changed the code: Enter in the initials box saves the initials, Enter in the staff PIN box checks the PIN, and an empty dance counts as the full answer time. Then a slow look at the film showed the last guest's QR code on the title screen. So we measured every screen again: after a run, on a busy day with the longest names, and at 44 window sizes (61 for the second screen). The new checks failed first. They found names and points printed over each other in the first places at 1920 by 1080, a start button below the edge of a 1280 by 1024 monitor, an initials field too narrow for three letters, words over words on the score screen, and a frame line through the header words of the second screen. All of them are fixed. Last, we read every word again as a stranger: the last phase tab was cut to "REV" and says "REVEAL" now, an empty board says "0" to beat, and a sealed performance is a "finished show".

On December 24 we played a show on a processor six times slower. Its first picture took 0.4 seconds, and the game took that for a break: the show lost its rank at once. A stall of up to one second holds the show now, and the show keeps its rank. A longer one pauses it.

The same day we reloaded the page in the middle of a show. The title came back with "Play seat in use", because the page's own old claim locked it out, and only the button "Check play seat" helped. A reload keeps the seat now. A second stage window takes a free seat by itself.

Last, a record picture of the phone title showed four blue dancers in place of the real ones. The game draws such stand-ins until its pictures are loaded, and it opened the start button before that. So a visitor who pressed it in the first seconds got the whole show with stand-ins. Now the button waits for the pictures, 20 seconds at most. The page also stopped loading three pictures (4.2 MB) that this layout never draws. On a line of 10 Mbit/s the button opens after 2.7 seconds.

Then we played the show on a real phone, a Galaxy A05 with Chrome: six dances at 58 to 59 pictures a second, upright and on its side. It showed two faults. On its side, the stage stood 56 pixels too low, because it was centred in the height that the phone has without its browser bar. The Confirm button was below the edge of the screen. On an upright phone, the card of the second screen stood behind the page header. Both are fixed. The layout check imitates the browser bar now, at five sizes. Safari on an iPhone also zooms in when a finger opens a box with small letters, and the box for the initials is one. The page asks Safari on an iPhone not to do that, and it asks each phone to leave the letters at their size when the phone lies on its side.

We also tested the show in Safari on a Mac and on a simulated iPhone. Safari keeps a page that the guest leaves, for the Back button, and that page sleeps at once. If it writes in the score store at that moment, the write never ends, and every other page waits behind it. We found this in our other booth game, where the scoreboard stayed empty. This page started such a write too. It stops its store jobs before it sleeps now, and starts none until it wakes. A score that it was saving is saved then. The arrow signs on two buttons were blue pictures on the iPhone; they are plain signs now.

The QR code on the score screen had uneven dots: some were one and a half times as wide as others. The window sets the size of the code, and the style asked for hard pixels. The dots are equal now at every window size. In simulated phone pictures the code can be read from farther away.

On December 25 a blind check followed: the game was played and its texts were read with no knowledge of the project. A press on a dancer counts now, not only a press on its number. On an upright phone the playbill fills the screen, with bigger letters and a bigger code. The score screen stays for 15 seconds in place of 8 and the initials box for 10 in place of 6, so a guest has time to scan the code. An empty board shows no score to beat.

On December 27 the title says what the game feels like: tracking the carry in a team fight. That line takes two rows at 1024 by 768, so the ornament above it is hidden there.

Every suite below ran again on the final code, then the package and the end to end run. The table holds the numbers of that day.

| Check | Result |
| --- | --- |
| `npm test` | 55 tests pass |
| `npx tsc --noEmit` | clean |
| `npm run build` | 55 files |
| `npm run test:stage` | passes; the first key press shows a change in 34.2 ms (4 dancers), 43.5 ms (5) and 41.7 ms (6) on a PC that was busy with other work; the six dancer dances draw each lantern over the dancers and the others keep it behind them |
| `npm run test:browser` | passes, with a reload in the middle of a show; the dots of the QR code are equal at four booth sizes, measured on a picture of the screen; the dancer height at 1920 by 1080 is 1.592 times the 0.3.1 height (1.309 at 1280 by 720 and 1.352 at 1024 by 768) |
| `npm run test:look` | passes; the stage floor sharpness is 0.950 of the reference |
| `npm run test:layout` | 1,406 live layouts pass at 38 sizes; a press on any dancer counts for its number; the title and the score screen are clean at 44 sizes, and the playbill fills 10 upright phones; the lantern audit fails each of its 5 wrong placements |
| `npm run test:screens` | the seven dialogs are clean at 44 sizes, the second screen with 0, 3, 4, 5 and 10 places at 61 sizes |
| `npm run test:slow` | a ranked show on a processor six times slower, with one picture held for 0.6 seconds, reaches the board; a break of 1.5 seconds pauses the show |
| `npm run test:first-visit` | on a line of 10 Mbit/s, a visitor who presses the start button as soon as it works gets the real cast; with a picture that never arrives, the show opens after 20 seconds with the drawn cast |
| `npm run package` | 56 files, 7,223,749 bytes, SHA-256 `9657e02c86e7d176f7dd84beabaf40db6b6ec7bb3b8e0379ec3a4c866e4e43f6` |
| `npm run test:e2e` | 36 of 36 rows pass, 0 outside requests; from guest 10 to guest 100 the game's own data changed by less than 1 percent at both sizes ([E2E.md](E2E.md)) |

The 0.4.0 note below gives a dancer height ratio of 1.521 at 1920 by 1080. The 0.5.0 layout makes it 1.592. The [WebStorm record](WEBSTORM.md) has a new inspection run on this source: 76 reports.

## 0.4.0 work

The playbill QR opens the page named in `booth.json` `site`. When `site` is empty it uses this page's own address, which a guest's phone can reach only on the same network or after the site is hosted.

At 1920 × 1080, the measured dancer-height ratio is 1.521× (138.30 px versus 90.90 px). At 1280 × 720, it is 1.207× (88.97 px versus 73.70 px). At 1024 × 768, it is 1.123× (64.13 px versus 57.10 px). The house width is 1880 px; the stage columns widen to 3.5:1 from 1100 px, 4:1 from 1280 px, and 4.9:1 from 1700 px to meet the measured thresholds. Dance paths are unchanged because the separation audit forbids scaling them.

## 0.3.1 · December 14, 2026

A resumed ranked turn now explains the first interruption on the playbill. Slow practice and unavailable storage keep their own messages. An overnight score shows its original board date even if the rank lookup fails, or if midnight arrives after results have appeared. A failed seat renewal after the score was saved left the [original date and place](evidence/0.3.1/playbill-renewal.png) intact. The checks used a disposable local board.

[Interruption](evidence/0.3.1/playbill-focus.png) · [Overnight score](evidence/0.3.1/playbill-midnight.png) · [Saved without a rank](evidence/0.3.1/playbill-lookup.png) · [Midnight on the result screen](evidence/0.3.1/playbill-rollover.png)

## 0.3.0 · December 13, 2026

The [illustrated edition](ART-DIRECTION.md) has seven finished pieces. The two wings split at the star. One actor wears the same ivory mask on every tracking path. Reduce decoration uses the drawn theatre. A partial download or a late decode leaves the current turn alone.

The screen reader now clears the last choice when an unattended pause returns to the lobby. A queued close from an earlier pause can no longer resume a new one. The numbers run down each column, including mirror images. The 500 × 320 and 540 × 360 landscape layouts put the stage and Confirm side by side. Use the build that recorded a performance for staff replay. The daily board already separates releases.

See [the package and measurements](VERIFICATION.md), [the rights record](RIGHTS.md) and [working screens](evidence/0.3.0/). The physical booth, speakers and public demonstration still need separate verification.

## 0.2.0 · December 13, 2026

The local game and offline package are ready for review. The same six dances now run behind a folding visor (`src/dance/visor.ts`) with an optional complete costume set (`src/dance/plates.ts`). The package uses the original drawn cast. A turn keeps its initial cast even if other art decodes during play. `src/play/waltz.ts` supplies a three-beat accompaniment with its own switch under Sound. The new package and stage checks live in `scripts/package.mjs` and `scripts/check-stage.mjs`.

See [the measured checks](VERIFICATION.md) and [actual build captures](evidence/0.2.0/). Physical booth setup, listening in the room, new illustrations and final public demonstration materials are separate from this local build.

## Original implementation

December 13, 2026 · Local implementation authorized.

| Area | Components |
| --- | --- |
| Title, silent demo, gameplay and playbill | `index.html`, `src/main.ts`, `src/screens.ts`, `src/style.css` |
| Original theatre, masks, choreography, and separation audit | `src/dance/stage.ts`, `src/dance/paths.ts`, `src/dance/validate.ts`, `src/dance/art.ts` |
| Clock, scoring, input and generated sound | `src/play/phases.ts`, `score.ts`, `input.ts`, `sound.ts` |
| Help, settings, pause, crash recovery and credits | `src/screens.ts`, `src/main.ts` |
| Independent read-only marquee, booth database, lease and private audit log | `src/booth/marquee.ts`, `store.ts`, `channel.ts` |
| Offline package, verification, and WebStorm run target | `scripts/`, `tests/`, `.run/` |

The approved six-dance show and 56-second cutoff are the product contract. The reduced-decoration mode keeps the required tracking motion. Practice uses the same types of routes at a slower pace. Live theatre drawings and synthesized sound use original code with no network content. The kiosk documentation and validation will distinguish programmed controls from physical booth evidence.

## Local milestone

The title, rehearsal, six-act play, results, recovery, settings and marquee are implemented. The project builds without external runtime packages. Product controls, scoring, path geometry, the original art and sound, the booth database and the offline server are in this branch. See [the verification record](VERIFICATION.md) for checked behavior and [the README](../README.md) for the one-minute route. Hardware, public media, live deployment and the contest form remain separate.

## 0.1.1 review and release

The independent release review led to changes in input, the answering deadline, the daily board and the marquee layout. See [the release verification](VERIFICATION.md#independent-release-review) for the original observations and checks. The 0.1.1 offline build uses a versioned daily board. The local film predates the review fixes for cleanup retries and the restart fanfare. See the [latest checks](VERIFICATION.md).
