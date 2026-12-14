# Mask Parade verification

## 0.3.1 · Playbill handoff · December 14, 2026

The ZIP contains 31 files, totaling 5,422,524 bytes compressed. SHA-256 is `c87fdeb0ac521cab0b6cdc4b5b0fdf5ac33b751f5dc2ed2148d07149e5d3ddb2`. The release manifest SHA-256 is `636a6a881a7cb353b9d0dcd860f2fc426f2ba585d5b2975283e4bc3c72ba2291`. The extracted files matched the build. Rebuilding after removing an intentionally stray file reproduced the manifest.

All 17 core tests passed. If the booth loses storage after the final dance, a saved playbill keeps its original date and place. A storage outage during play still prevents a ranked result.

The [29 browser checks](evidence/0.3.1/functional.json) covered focus loss, a turn across midnight, a saved score with its place temporarily unavailable, and two changes of date during results. In the [failed renewal case](evidence/0.3.1/playbill-renewal.png) the booth lost access to storage after the score was saved. The playbill still showed first place with the original date. The test counted one score on that date and none on the next. A turn interrupted before results saved nothing.

Keyboard, pointer, simulated touch and simulated gamepad each scored 300 on the fixed seed. In twelve pairs the target changed the cue and left the tracking and answer frames identical. There were no external requests or browser exceptions. [One hundred accelerated turns](evidence/0.3.1/endurance-summary.json) gave 100 distinct records on one virtual day. This test measures repeated scoring and storage.

[Two full-speed offline turns](evidence/0.3.1/sustain-2-real-sound.json) with music took 55.88 and 56.01 seconds. The playbills remained visible for 7.98 and 8.00 seconds. The marquee updated after 28.2 and 20.1 ms. Peak frame intervals were 162.9 and 10.7 ms.

The first timing attempt remained at the opening cue past the answer deadline. Its cause was not recorded. The repeat used the same package. The test now records readiness separately and reports interruptions. This run took 286 ms to reach 30 steady lobby frames. Its time measurements begin at Start. The 250 ms in-game interruption threshold is unchanged. Neither speakers nor physical controls were tested.

The [stage checks](evidence/0.3.1/stage.json) covered three small windows, each with all eight masks visible. The 95th percentile of 20 selection-to-pixel measurements was 29.51 ms on a paused answer clock. The checks also covered local artwork, a broken stage image and the sound waveform.

## 0.3.0 · Illustrated theatre · December 13–14, 2026

The 5,421,463-byte ZIP contains 31 files. Every file in a clean extraction matched the build. The release manifest SHA-256 is `0b7bc14f932582a9cc54e90ccc686ec5d1359cc75c5e31c13f805da38cf046c4`. Archive SHA-256 is `6bcb8da19a1461e3eea15b2ef9a7974c4137408d6b259bc87755ee419446667f`.

- 15 core checks passed. The packaging check caught a stray output and reproduced the original manifest after cleanup. A test covers top-to-bottom numbering within each column of all six dances in both orientations.
- [24 browser checks](evidence/0.3.0/functional.json) include a delayed dialog close after a second pause, midnight transitions, input at the deadline and replay. Keyboard, pointer, simulated touch and simulated gamepad each earned 300 on one fixed seed. The queued-close regression returned to an empty announcement in the lobby.
- Twelve pairs covered all six dances with each set of costumes. Swapping the target changed only the cue among the three phases compared. Tracking and answer frames matched exactly. The floor numbers and labels agreed. [Watch for the lantern](evidence/0.3.0/cue.png) and [compare the masks](evidence/0.3.0/track.png).
- The [extracted stage](evidence/0.3.0/stage.json) loaded all seven pieces. Removal of the drape in a separate request test left the drawn set playable. Additional tests covered delayed loading, invalid shapes and reduced decoration. [Opening visor](evidence/0.3.0/visor.png) · [500 × 320](evidence/0.3.0/stage-500.png) · [540 × 360](evidence/0.3.0/stage-540.png) · [390 × 844](evidence/0.3.0/stage-390.png) · [Reduced set](evidence/0.3.0/04-answer-six-mobile.png). All six choices, timer and Confirm fit at the three small sizes. The 95th percentile for 20 visible selection changes was 41.36 ms, including screenshot time with a paused answer clock.
- [Two full-speed offline turns](evidence/0.3.0/sustain-2-real-sound.json) with music enabled took 55.89 and 56.01 s. They returned to the lobby after 7.98 and 8.00 s on the results screen. Board updates took 23.70 and 47.80 ms. The separate waveform test found identical music for different target counts, silence when muted and no voices still active after Stop. Room and hardware playback remain untested.
- [100 accelerated turns](evidence/0.3.0/endurance-summary.json) recorded 100 distinct scores without outbound requests. An initial late-night simulation encountered the next daily board at turn 26. This single-day test now begins at virtual noon. The functional suite still checks midnight separately. Accelerated results measure repeated scoring and storage. They cannot measure wall-clock frame timing.

Run `npm test`, `npm run package`, `node scripts/test-package.mjs` and `npm run test:browser`. Extract the ZIP to a clean folder. Pass its path to `node scripts/check-stage.mjs`. Use `node scripts/sustain.mjs 2 --sound` for real time and `node scripts/sustain.mjs 100 --accelerated` for the single-day run. These commands run locally with installed Chrome.

## 0.2.0 · December 13, 2026

The offline archive `mask-parade-0.2.0.zip` has SHA-256 `63ff1608dd9595a93c74ef909585e4f70df295b0e077ee873738d6b918cd3edc`. A fresh extraction matched all 24 files. The release manifest digest was `c149ff800670827380a2f2cebe94e1661ce9651141c83aeb243c30d74b28294e`. These measurements apply to the earlier drawn edition.

- 14 Node tests passed. The packaging test covered repeatable output and exclusion of stray files. [Functional evidence](evidence/0.2.0/functional.json) covers 23 browser checks including 12 paired render comparisons across six acts in both decoration modes.
- [Extracted stage checks](evidence/0.2.0/stage.json) covered the [visor](evidence/0.2.0/visor.png), [settings](evidence/0.2.0/07-settings.png), [phone answer](evidence/0.2.0/04-answer-six-mobile.png), local storage and audio loss, Canvas recovery, and seven synthetic image parts. Early, nearly blank, damaged and out-of-bounds parts kept the original drawings. Complete replacements waited until the lobby. The archive contains the drawn cast.
- Across 20 keyboard choices the 95th percentile for a changed screenshot was 30.35 ms including capture, below the 100 ms budget. Game time was paused in the answer window for this check. This measures the browser and capture loop. No display or controller hardware latency was measured.
- [Two full-speed runs](evidence/0.2.0/sustain-2-real-sound.json) with sound enabled lasted 55.97 s and 56.01 s. Reset took 7.99 s and 8.00 s. The second screen updated in 10.9 ms and 8.0 ms. The 95th percentile frame interval was 8.4 ms for both. Offline sample checks verified the score, silence and feedback. Speaker playback still needs a listening check in the venue.
- [100 accelerated turns](evidence/0.2.0/endurance-summary.json) produced exactly 100 distinct records. Both endurance runs used Chrome 158 offline with zero outbound requests and zero reported browser exceptions. The accelerated run checks storage and repeated handoff only.

### Reproduce locally

With dependencies and Chrome installed, run these from the repository root. Use the full path to the clean extracted directory in place of `dist` to check a copy.

```powershell
npm.cmd test
npm.cmd run package
node scripts/test-package.mjs
npm.cmd run test:browser
node scripts/check-stage.mjs dist
node scripts/sustain.mjs 2 --sound
node scripts/sustain.mjs 100 --accelerated
```

## Earlier releases

December 13, 2026 · Version 0.1.1 · Local build.

## Judging review of a97086f

Visitors can adjust settings without seeing the daily clear button. The operator route also requires the play seat and a same-day confirmation. The URL separates controls for a supervised booth. It provides no authentication.

All 12 core tests and 23 browser checks passed. The 20 files in the offline package match its manifest. The ZIP has SHA-256 `6a642e263d8959c46d2a4039c24b1d0a9ad0940a1c30556a9b202c7d25d850f6` and the compiled manifest has SHA-256 `262bed67d2b5edd24bd85c31b68f9a7f7be7e031135d74e6ffe76b2dfbd6e384`.

The offline test saved 100 distinct scores in 100 accelerated turns. One earlier real-time check saw both scores but timed out waiting for the second lobby. It did not record the transition time. The test now observes the page transition directly, checks the 7.5 to 8.5 second range and verifies title visibility separately. Two real-time shows reached their playbills in 56.013 and 56.004 seconds. The lobby came back 7.978 and 7.999 seconds after the playbills appeared. The board updated within 11.1 milliseconds. The slower 95th percentile was 8.5 milliseconds between frames and 1.5 milliseconds for feedback. The completed sessions recorded zero page errors and no outbound requests.

The film is an earlier capture. The first four captions were reviewed for reading speed. The next section covers the earlier build.

## Independent review of `7f09508` and follow-up tests

This build retries the previous day's staff log cleanup if the database is temporarily unavailable. It also stops the last performance's fanfare before a guest starts another show. Three new browser tests cover a failed midnight cleanup, recovery after a blocked startup and the order of sound events on immediate replay.

All 11 core tests and 19 browser checks passed. A separate package check rejected an unexpected script. The earlier ZIP has SHA-256 `fbf26d1bb972efe3d0e90e8b2208a1d25bc1c108a5f603018fb8c622c76a6e7f`. Its 20 files match the manifest with SHA-256 `aca13558a80753bf4005b9ec26e3d854fbef63e3cb6e697435e737a4408b7152`.

The packaged game completed 100 accelerated offline turns with 100 distinct saved results. Two real-time turns reached the playbill in 56.019 and 56.006 seconds. The slower 95th percentile was 8.4 ms for active frames and 0.7 ms for input feedback. The board updated within 9.6 ms. Both runs logged zero browser errors and zero blocked outbound requests.

The film and the earlier measurements below refer to the previous 0.1.1 build.

## Earlier checks

| Area | Observed result |
| --- | --- |
| Choreography | Evaluated all 1,232 geometry variants. Each had a simultaneous close pass. Minimum guaranteed center separation was 99.847 logical units against 99 required. Minimum clipping clearance after reserving space for the silhouette and between-sample travel was 11.118 logical units. |
| Cue-only baseline | The 2,208 groups conditioned on the highlighted set, layout motif and offset distributed lanterns equally across every ending number. A chooser without motion has an expected 343⅓ points. |
| Distance and repetition | Mean travel distance was the same for all starting positions within an act. Individual routes can be longer or shorter in a particular show. Repeating the complete set of motion motifs changes crossover direction and preserves the ending marks. |
| Scoring controls | A reproducible random model averaged 348.92 points over 2,500 runs, with standard error of 2.67. A scripted perfect reference scored 1,000 in each run. These are program controls. |
| Clock and scoring | Eleven test cases cover phase boundaries, score locking, a phase skip, partial choices, the 700-point mixed example, maximum and unattended scores, interruptions, tied ranks and the scoring controls. |
| Tooling | WebStorm 2026.3.1 inspected the project sources using the checked-in Contest profile. The 17:07:29 recheck confirmed that the timer custom property, unused tracking constant and locally caught throws no longer appeared. It retained 120 external or dynamic CSS-selector reports, three exports used from tests, and four style suggestions. Dynamic selectors and their rendered states are checked through the Chrome suite. The inspection was on the source snapshot taken at that time. [Dated WebStorm record](WEBSTORM.md). |
| Packaged functional run | On the previous package, headless Chrome 158.0.8127.108 passed 16 regression checks and gave the same 300 points through keyboard, mouse, touch and a simulated gamepad at 1280×720, 1920×1080 and 390×844. It checked six-act transitions, practice after pause, ten-second abandonment, automatic reset, a second same-origin tab without input, stored standings, blocked storage and the clear confirmation. Two sealed performances shared a board. The run made zero external requests and reported no browser errors. |

## Issues the booth and raster tests caught

On the accelerated browser clock, a visible playbill sometimes had no stored score. The sealing transaction reported `lost-seat` when its last renewal had expired. It now renews the lease inside the score transaction when the record still belongs to the same tab. A different owner blocks the score. The test checks those branches and duplicate writes. It also simulates a quota error in the private audit write and verifies the paired score rolls back.

The raster comparison changed the lantern assignment while holding the choreography, clock, draw size and stage decoration fixed. One of the first track-frame pairs differed by two RGBA bytes even though their draw inputs matched. The renderer now clears the complete canvas with the identity transform before repainting. The passing check measured zero different bytes for all six track and answer pairs, with 2,795 to 3,643 changed bytes in their cue frames as a positive control. Choice labels matched in all six comparisons.

## Independent release review

A separate automated player tried the 0.1.0 ZIP before any look at the source or the plan. Two full automated turns scored 500 and 400. Both anonymous results survived closing and reopening the server and browser with the same isolated profile. This establishes one automated first-try path and recovery, using simulated input.

The follow-up review then reproduced production defects. The 0.1.1 regression suite exercised the fixes in a separate profile.

| Finding | 0.1.1 check |
| --- | --- |
| An old tab could clear scores after the play seat transferred or the day changed. | The deletion transaction checks seat ownership, lease expiry and the confirmed day. Both stale confirmations preserved their records. A fresh confirmation cleared today's records. |
| An input could straddle a phase boundary and put a reveal ribbon under live controls. | One time sample drives the action and screen. A controlled press immediately before the bell scored 100 points, and the reveal had zero numbered buttons. |
| Native key repeat could activate the newly focused Start button. | A held Enter across reset stayed in the lobby. The next fresh Enter started a clean curtain cue. |
| A native mouse double click could undo a choice. | The duplicate mouse click kept one choice. An independent mouse click toggled it off. Two rapid touch taps remained independent, even when Chrome reported click details 1 and 2. |
| A full marquee clipped scores at 720p and moved the rows when the cue arrived. | All ten rows and the footer fit at 1280×600, 1280×720 and 1920×1080. At 720p the last row stayed at y=577.47 both before and during the cue. |
| A standings read failure described a committed result as temporary. | After a forced rank lookup failure the score remained in the database and the playbill confirmed the local save. An unavailable marquee dropped its stale count and recovered its rows on a successful refresh. |
| Direction-pad focus had no outline after a mouse start. | The focused mask showed a visible outline while remaining unselected. |
| A short landscape window hid choices, the timer and the playbill. | The compact stage keeps the dancers and timer together. The playbill takes priority over the final curtain when space is limited. The isolated review exercised answer layouts at 17 sizes and scored playbills at 14 sizes. |
| Resuming a sealed choice announced an open question. Reset retained old status text. | The live region announces the remaining choice, a ready confirmation or a sealed answer. Reset clears old messages, while a lost play seat still announces the transfer. |
| Storage denial discarded the browser's requested contrast. | The fallback derives contrast and motion from the browser's media preferences. |

The follow-up staff audit found that rounding could log a valid pick at 9,999.9 ms as 10,000 ms, when the replay already considered answers closed. The live score was already correct. The fix floors stored milliseconds, keeping the audit event in the same phase. The focused test reproduces this issue before the fix and verifies picks, undo, confirm and ordering among inputs sharing a stored millisecond. It also verifies that a fresh pick at the exact 10,000 ms cutoff is excluded. The browser saved the 9,999.9 ms case as 9,999 ms in IndexedDB and replayed its 100-point playbill.

The 0.1.1 package uses its own daily ranking family. The versioned storage keys retain earlier playbills under their original version until normal expiry.

## Two real-time offline performances

Chrome 158.0.8127.108 recorded two consecutive 0.1.1 performances at 1280×720 on an AMD Ryzen 9 9950X with about 94 GiB of RAM. The browser context was offline after loading both windows. The stage returned to the lobby after each attempt and the open marquee had both sealed scores. The browser recorded no errors or outbound app requests.

| Turn | Time to playbill | Automatic reset after playbill | 95th percentile active frame interval | 95th percentile input-to-DOM feedback | Marquee update |
| --- | --- | --- | --- | --- | --- |
| 1 | 56.021 s | 7.979 s | 8.5 ms | 2.3 ms | 17.7 ms |
| 2 | 56.012 s | 8.000 s | 8.5 ms | 0.6 ms | 20.6 ms |

Marquee update measures from the playbill DOM mutation to the sealed-count DOM mutation on the second page. Both results persisted with unique run keys. The Chrome DevTools Protocol reported 4,495,044 and 4,067,684 bytes of JavaScript heap in use at the two stage checkpoints. The functional receipt and both timed turns share the same compiled manifest SHA-256, `50ffeab935ccc0150929db6bf62864762ccf2f8dd4f5a044a9e063edcd3e4db3`.

## One hundred accelerated offline performances

The recorded 0.1.1 package on manifest `50ffeab9` completed 100 consecutive performances with the read-only marquee open. The browser context went offline after both windows loaded. Each dance received a trusted keyboard press and each playbill returned to the lobby. All 100 results had distinct keys. The run reported zero browser errors, outbound app requests, missing score rows, duplicate score rows or leaked choice controls.

The stage held 182 document elements at every checkpoint from turn 10 to turn 100. The Chrome DevTools Protocol measured 3,640,972 bytes of JavaScript heap at turn 1 and 4,346,512 at turn 100, with checkpoints ranging from 3,186,472 to 5,763,764 bytes. The driver saw the marquee within 63.5 ms of its playbill check on all turns, with a 95th percentile of 10.8 ms. These virtual-clock checks establish functional endurance. Real-time frame and display measurements are recorded separately above.

## Offline archive check

A clean offline source archive reproduced the recorded manifest. That earlier ZIP has exactly its 20 listed files plus the manifest. The build guard checks the named assets and compiled TypeScript output before hashing the bundle. `node scripts/test-package.mjs` built a disposable copy, rejected a stray JavaScript file in its reused output, and reproduced the same manifest after removal. The guard and the documentation changes preserve the tested ZIP SHA-256 `db966f0c71bb43d25dbd94258c899af4bec6e90c7a7fa385fb179fbe521ca187`.

## Evidence limits

Simulated input and sealed-score checks are browser evidence. They do not measure human ability or enjoyment. Physical gamepad, second-monitor placement, audio listening, independent first-try visitor review, and public submission remain separate checks. The endurance harness can run its actual and accelerated clocks independently. A 100-turn real-time result must be based on a separate full measurement.
