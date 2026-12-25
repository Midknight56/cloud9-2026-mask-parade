# JetBrains tool log

| Date | Tool | Task | Branch | Result | Minutes |
| --- | --- | --- | --- | --- | --- |
| 2026-12-18 11:40 | Junie task (Junie Lite) | mp-01-scoring | task/scoring | finished | 3.1 |
| 2026-12-18 11:42 | Junie review (Junie Lite) | mp-01-review | task/scoring | finished | 0.4 |
| 2026-12-18 11:52 | Junie task (Junie Lite) | mp-02-booth-logic | task/booth-logic | finished | 4.7 |
| 2026-12-18 12:32 | Junie task (Junie Lite) | mp-03-booth-wire | task/booth-wire | finished | 36.6 |
| 2026-12-18 12:38 | Junie review (Junie Lite) | mp-03-review | task/booth-wire | finished | 4 |
| 2026-12-18 13:52 | Junie task (Junie Lite) | mp-04-bigger-cast | task/bigger-cast | finished | 71.9 |
| 2026-12-18 14:15 | Junie review (Junie Lite) | mp-04-review | task/bigger-cast | finished | 3.8 |
| 2026-12-18 14:17 | WebStorm 2026.3.1 inspect (scripts/inspect.ps1) | final source of src | task/release | finished, 24 reports | 1 |
| 2026-12-18 14:20 | lane lead, by hand | fixes: empty booth name, ASCII aliases, test harness fake clock wait, outside check script | task/release | finished | n/a |
| 2026-12-18 15:40 | lane lead, by hand | 0.4.1 fixes: score screen fit at 4 sizes (QR and initials move onto the stage), hide score to beat 0, points number fit | task/fit | finished | n/a |
| 2026-12-18 19:48 | Junie task (Junie Lite) | mp-05-e2e | task/e2e | finished | 173 |
| 2026-12-18 20:55 | lane lead, by hand | 0.4.2: version bump, e2e script reads the version, E2E table, film scripts | task/e2e | finished | n/a |
| 2026-12-19 11:17 | Junie task (Junie Lite) | mp-06-look-ui | task/look-ui | finished | 17.1 |
| 2026-12-19 11:26 | Junie review (Junie Lite) | mp-06-look-ui-review | task/look-ui | finished | 2.8 |
| 2026-12-19 | Task 07 test adjustment | Tag bounds now use the clipped stage area because the CSS lift intentionally extends above the canvas. | n/a | n/a | n/a |
| 2026-12-19 | Task 07 raster fixture | The 2× scenery cache antialiases the synthetic drape probe; update its expected RGBA sample to the measured render. | n/a | n/a | n/a |
| 2026-12-19 | Task 07 credits assertion | Verify the revised stage art credit instead of the removed old art sentence. | n/a | n/a | n/a |
| 2026-12-19 12:09 | Junie task (Junie Lite) | mp-07-look-stage | task/look-stage | finished | 27.7 |
| 2026-12-19 12:31 | Junie review (Junie Lite) | mp-07-look-stage-review | task/look-stage | finished | 3.3 |
| 2026-12-19 13:00 | lane lead, by hand | 0.5.0: version bump, art direction, README, E2E doc, AI showcase notes, end to end run on the new look | main | finished | n/a |
| 2026-12-19 13:52 | Junie task (Junie Lite) | mp-08-arena-floor-test | task/arena-floor | finished | 6.5 |
| 2026-12-19 13:59 | Junie review (Junie Lite) | mp-08-arena-floor-test-review | task/arena-floor | finished | 1.5 |
| 2026-12-19 | Task 09 stage test adjustment | Probe the legacy plate pixel without the bleed layout, then verify transparent bleed and opaque reduced-decoration canvases. | n/a | n/a | n/a |
| 2026-12-19 | Task 09 browser test adjustment | Replace the obsolete hidden-stage assertion with a portrait stage-first stack and horizontal overflow check. | n/a | n/a | n/a |
| 2026-12-19 16:26 | Junie task (Junie Lite) | mp-09-match-b-layout | task/match-b | finished | 20.1 |
| 2026-12-19 | Task 10 regression coverage | Add pick and tag synchronization, confirm gating, perfect and missed reveal states, ticker ordering and visibility tests; compare the CSS stage screenshot with a scaled arena-stage reference and prove a 2px blur fails; measure tag bounds against the clipped stage, read the tag hex clip from its pseudo-element so the light cone can extend, and check face clearance on phones. Match timeline assertions to compact phase labels at 844 px and below and duration labels above. These test changes match the new DOM controls and picture-backed stage. | task/match-b | pending implementation | n/a |
| 2026-12-19 17:15 | Junie task (Junie Lite) | mp-10-match-b-hud | task/match-b | finished | 24.1 |
| 2026-12-19 | Task 11 regression coverage | Extend the responsive browser check to all six requested viewports and include the selection count and names of offscreen tags; cap desktop tags at 64px; check reveal-state Pause spacing, ticker start position and ticker/tag clearance. | task/match-b | pending implementation | n/a |
| 2026-12-19 18:07 | Junie task (Junie Lite) | mp-11-match-b-polish | task/match-b | exit -1 | 39.7 |
| 2026-12-19 18:44 | Junie task (Junie Lite) | mp-11b-finish-polish | task/match-b | finished | 37.1 |
| 2026-12-19 19:17 | Junie task (Junie Lite) | mp-11c-last-two | task/match-b | finished | 28.6 |
| 2026-12-20 17:40 | WebStorm 2026.3.1 inspect (scripts/inspect.ps1) | src of the 0.5.0 build | task/follow-up | finished, 67 reports | 1 |
| 2026-12-23 10:20 | JetBrains Air (command line tool, one coding agent) | docs/tasks/12-air-fault-hunt.md: 8 possible faults checked; the worst one fixed with a test that failed first: Enter in the initials box saved nothing | air-hunt | finished | 3 |
| 2026-12-23 10:52 | Junie task (Junie Lite) | mp-13-pin-and-empty-dance | air-hunt | finished | 18.4 |
| 2026-12-23 10:59 | Junie review (Junie Lite) | mp-13-review | air-hunt | finished; it read only the loose fault report, not the change | 2 |
| 2026-12-23 11:02 | Junie review (Junie Lite) | mp-13b-review | air-hunt | finished; nothing to read, because all changes were committed | 0.6 |
| 2026-12-23 11:11 | Junie review (Junie Lite) | mp-13c-review | air-hunt | finished; one real finding: the Enter that ends a typed Japanese word pressed Save in Safari | 8.2 |
| 2026-12-23 11:13 | lane lead, by hand | after the review: that Enter no longer saves, with a test that failed first | air-hunt | done | - |
| 2026-12-23 12:20 | WebStorm 2026.3.1 inspect (scripts/inspect.ps1) | src of the 0.5.0 build, after mp-13 | air-hunt | finished, 70 reports | 1 |
| 2026-12-23 12:27 | lane lead, by hand | row 17 of the end to end test failed after a Chrome update, with no change in the game. It now measures the game's own data (limit 1 percent), not only the memory of the whole page. A leak made on purpose fails it | air-hunt | done | - |
| 2026-12-23 15:53 | lane lead, by hand | the film showed the last guest's QR code on the title. New checks of every screen at 44 window sizes failed first, then the title, the first places, the initials field, the score screen, the second screen and the staff buttons were fixed | title-and-film | done | - |
| 2026-12-23 16:00 | WebStorm 2026.3.1 inspect (scripts/inspect.ps1) | src of the final 0.5.0 code, on a copy of the whole repo | title-and-film | finished, 70 reports | 0.5 |
| 2026-12-24 03:01 | lane lead, by hand | with a processor six times slower the first picture of a show took 0.4 seconds, and the game took that for a break: the show lost its rank. A stall of up to one second holds the show now. The new check in tests/core.test.ts and the new scripts/slow-pc.mjs failed first | slow-pc | done | - |
| 2026-12-24 03:27 | lane lead, by hand | after a reload in the middle of a show the title said "Play seat in use" until someone pressed "Check play seat": the page's own old claim locked it out. The same tab keeps its seat name over a reload now, a copied tab gets none, and a stage in front takes a free seat by itself. The new step in scripts/browser.mjs failed first. The tests also wait for two real pictures before they stop the clock, in place of 120 ms | slow-pc | done | - |
| 2026-12-24 05:02 | lane lead, by hand | a visitor who pressed the start button in the first seconds got the whole show with the drawn stand-in cast, because the button opened before the pictures were loaded. The button waits for the pictures now (20 seconds at most), and the page no longer loads three pictures (4.2 MB) that this layout never draws. On a line of 10 Mbit/s the button opens after 2.6 seconds. The new test failed first | slow-pc | done | - |
| 2026-12-24 05:12 | WebStorm 2026.3.1 inspect (scripts/inspect.ps1) | src of the final 0.5.0 code, on a clean copy of the repo | slow-pc | finished, 71 reports | 0.7 |
| 2026-12-24 08:11 | lane lead, by hand | some dots of the QR code on the score screen were one and a half times as wide as others: the window sets the size of the code, and the style asked for hard pixels. The dots are equal now. The new check in scripts/browser.mjs measures them on a picture of the screen and failed first | qr-dots | done | - |
| 2026-12-24 08:46 | lane lead, by hand | the QR code in the film and in the gallery pictures opened a local address. It opens the live page now, and the film shows it large beside the playbill page | qr-dots | done | - |
| 2026-12-24 08:53 | WebStorm 2026.3.1 inspect (scripts/inspect.ps1) | src of the final 0.5.0 code, on a clean copy of the repo, three runs | qr-dots | finished, 70 reports each time | 0.7 |
| 2026-12-24 12:51 | lane lead, by hand | we played the show on a real phone. With the phone on its side the stage stood 56 pixels too low, because it was centred in the height without the browser bar, and the Confirm button was below the glass. The height with the bar counts now. On an upright phone the card of the second screen stood behind the page header, and it starts below it now. The new checks in scripts/check-layout.mjs and scripts/check-screens.mjs failed first | phone-fit | done | - |
| 2026-12-24 17:38 | lane lead, by hand | Safari on an iPhone zooms in when a finger opens a box with letters under 16 pixels, and the page stays zoomed. The page asks Safari on an iPhone not to do that. Two fingers still zoom, and no other browser gets the line. The page also asks each phone to leave the letters at their size when the phone lies on its side. The box for the initials is the small one here. The new check in scripts/check-screens.mjs opens the page as an iPhone and as another browser, and failed first | iphone-boxes | done | - |
| 2026-12-24 19:28 | lane lead, by hand | we tested the show in Safari on a Mac and on a simulated iPhone. A page that Safari keeps for the Back button sleeps in the middle of its store jobs, and every other page then waits behind them. The page stops its store jobs before it sleeps now, starts none until it wakes, and then saves a score that it was saving. The arrow signs on two buttons ask for the plain sign now. The new checks in scripts/check-screens.mjs failed first | safari-shapes | done | - |
| 2026-12-25 00:43 | lane lead, by hand | a blind check: the game was played and its texts were read with no knowledge of the project, and we checked each remark in the code. A press on a dancer counts for its number now, at 38 window sizes. On an upright phone the playbill fills the screen. The score screen stays for 15 seconds in place of 8 and the initials box for 10 in place of 6, so that a guest has time to scan the code. An empty board shows no score to beat, a pause in practice no longer speaks of the rank, and the setting "Reduced decoration" says what it does. The new checks in scripts/check-layout.mjs, scripts/browser.mjs and tests/ failed first | blind-fixes | done | - |
| 2026-12-25 01:22 | WebStorm 2026.3.1 inspect (scripts/inspect.ps1) | src of the code of December 25, on a clean copy of the repo | blind-fixes | finished, 76 reports | 4.1 |
| 2026-12-25 03:37 | lane lead, by hand | a second blind check: the README was followed in a fresh clone with an empty Python. The browser test stopped there, because reading the QR code needs OpenCV. It now skips that one check and says so, and the README names the tool | blind-fixes | done | - |
| 2026-12-25 16:17 | lane lead, by hand | New film, 2:47: it opens on the study of 1988, two guests play, and one real fault is shown before and after its fix. 30 captions read against their pictures. 13 new gallery pictures from the package | blind-fixes | done | - |
