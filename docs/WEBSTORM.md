# WebStorm inspection record

## 0.5.0, the code of the final package (27 December 2026, 3:18 PM)

[scripts/inspect.ps1](../scripts/inspect.ps1) ran WebStorm 2026.3.1 with the [Contest profile](../.idea/inspectionProfiles/Contest.xml) on `src` once more, on a clean copy that holds only the tracked files. It ended with exit code 0 and 76 reports of the same nine kinds as in the table below. Two numbers moved: 20 unused CSS selectors (before: 22) and 4 unused symbols of the vendored QR encoder (before: 2). Nothing was changed because of this run.

## 0.5.0 (25 December 2026, 1:22 AM)

[scripts/inspect.ps1](../scripts/inspect.ps1) ran WebStorm 2026.3.1 with the [Contest profile](../.idea/inspectionProfiles/Contest.xml) on `src`, on a clean copy that holds only the tracked files, after the changes of a blind check. It ended with exit code 0. The 76 reports:

| Inspection | Reports | Where |
| --- | ---: | --- |
| Unused CSS selector | 22 | `src/style.css`: classes and ids that the scripts add when they build the screens. The inspection reads only the two HTML pages, so it does not see them. |
| Unknown file in a style rule | 9 | `src/style.css`: pictures that the build copies to the page root. |
| Unresolved custom property | 8 | `src/style.css`: properties that `src/screens.ts` sets at run time. |
| Fractional pixel length | 6 | `src/style.css`: exact fractions of the design grid. |
| Overwritten property | 4 | `src/style.css`: two heights are written twice on purpose. A browser that does not know the unit `svh` keeps the first one. |
| Duplicated code | 8 | `src/booth/booth.ts` (3), `src/playbill.ts` (3) and `src/dance/art.ts` (2). |
| Grammar and style (Grazie) | 16 | the font licence texts (8), comments in the vendored QR encoder (6), one comment in `src/dance/mark-layout.ts` and one in `src/screens.ts`, where Enter is the name of a key. |
| Unused global symbol | 2 | the vendored QR encoder, exports we do not use |
| Deprecated symbol | 1 | `event.keyCode` in `src/screens.ts`. We read it on purpose: in Safari it is the only sign of the Enter that ends a typed Japanese word. |

The six new reports are two selectors that the scripts add, one fraction and the two double heights. One report on the QR encoder is gone. Nothing was changed because of this run.

## 0.5.0, final code (24 December 2026, 8:53 AM)

[scripts/inspect.ps1](../scripts/inspect.ps1) ran WebStorm 2026.3.1 with the [Contest profile](../.idea/inspectionProfiles/Contest.xml) on `src` again, on a clean copy that holds only the tracked files. It finished in 40 seconds with exit code 0 and wrote 11 result files. The 70 reports:

| Inspection | Reports | Where |
| --- | ---: | --- |
| Unused CSS selector | 20 | `src/style.css`: classes and ids that the scripts add when they build the screens. The inspection reads only the two HTML pages, so it does not see them. |
| Unknown file in a style rule | 9 | `src/style.css`: pictures that the build copies to the page root. |
| Unresolved custom property | 8 | `src/style.css`: properties that `src/screens.ts` sets at run time. |
| Fractional pixel length | 5 | `src/style.css`: exact fractions of the design grid. |
| Duplicated code | 8 | `src/booth/booth.ts` (3), `src/playbill.ts` (3) and `src/dance/art.ts` (2). |
| Grammar and style (Grazie) | 16 | the font licence texts (8), comments in the vendored QR encoder (6), one comment in `src/dance/mark-layout.ts` and one in `src/screens.ts`, where Enter is the name of a key. |
| Unused global symbol | 3 | the vendored QR encoder, exports we do not use |
| Deprecated symbol | 1 | `event.keyCode` in `src/screens.ts`. We read it on purpose: in Safari it is the only sign of the Enter that ends a typed Japanese word. |

Two more runs on the same files gave the same 70. Nothing was changed because of this run.

## 0.5.0 after the fault hunt (23 December 2026, 12:20 PM)

[scripts/inspect.ps1](../scripts/inspect.ps1) ran WebStorm 2026.3.1 with the [Contest profile](../.idea/inspectionProfiles/Contest.xml) on `src` again, after [the fault hunt](AIR-FAULT-HUNT.md) and the fixes of that day. It finished in 56 seconds with exit code 0 and wrote 10 result files. The 70 reports:

| Inspection | Reports | Where |
| --- | ---: | --- |
| Unused CSS selector | 19 | `src/style.css`: the same classes and ids as in the run below. The scripts add them when they build the screens. |
| Unknown file in a style rule | 9 | `src/style.css`: pictures that the build copies to the page root. |
| Unresolved custom property | 8 | `src/style.css`: properties that `src/screens.ts` sets at run time. |
| Fractional pixel length | 5 | `src/style.css`: exact fractions of the design grid. |
| Duplicated code | 8 | `src/booth/booth.ts` (3), `src/playbill.ts` (3) and `src/dance/art.ts` (2). |
| Grammar and style (Grazie) | 16 | the font licence texts (8), comments in the vendored QR encoder (6), one comment in `src/dance/mark-layout.ts` and one in `src/screens.ts`, where Enter is the name of a key. |
| Unused global symbol | 4 | the vendored QR encoder, exports we do not use |
| Deprecated symbol | 1 | `event.keyCode` in `src/screens.ts`. We read it on purpose: in Safari it is the only sign of the Enter that ends a typed Japanese word. |

Nothing was changed because of this run.

It ran again at 4:00 PM on the final code of that day: 70 reports. One more unused selector (`.long-name`, which `src/screens.ts` gives to a long name) and one report less on the vendored QR encoder.

On December 24 at 5:12 AM it listed 71 reports. The report on the vendored QR encoder was back. WebStorm lists it in some runs and leaves it out in others.

## 0.5.0 (20 December 2026, 5:40 PM)

[scripts/inspect.ps1](../scripts/inspect.ps1) ran WebStorm 2026.3.1 with the [Contest profile](../.idea/inspectionProfiles/Contest.xml) on `src` of the 0.5.0 build. It finished in 43 seconds with exit code 0 and wrote 10 result files. The 67 reports:

| Inspection | Reports | Where |
| --- | ---: | --- |
| Unused CSS selector | 19 | `src/style.css`: classes and ids that the scripts add when they build the screens (`.leader-score`, `#tallies`, `.lit`, `.pick-avatar`, `.badge`, `.reveal-chip`). The inspection reads only the two HTML pages, so it does not see them. |
| Unknown file in a style rule | 9 | `src/style.css`: pictures named by their built names (`arena-bg.jpg`, `arena-stage.jpg`, `arena-b.jpg`, `fx-gold-bokeh.jpg`, `fx-streaks.jpg`, `mask-b.png`). The build copies each one from `src/art` to the page root, so the names do not exist in `src`. |
| Unresolved custom property | 8 | `src/style.css`: `--pool`, `--feet`, `--width`, `--height`, `--fill`, `--dx` and `--dy`, which `src/screens.ts` sets on the elements at run time. |
| Fractional pixel length | 5 | `src/style.css`: 393.75 px and 44.125 px, exact fractions of the design grid. |
| Duplicated code | 8 | `src/booth/booth.ts` (3), `src/playbill.ts` (3) and `src/dance/art.ts` (2). |
| Grammar and style (Grazie) | 15 | the font licence texts (8), comments in the vendored QR encoder (6) and one comment in `src/dance/mark-layout.ts`. |
| Unused global symbol | 3 | the vendored QR encoder, exports we do not use |

Nothing was changed because of this run. The count is higher than the 24 of the 0.4.0 run below because `src/style.css` grew from 512 to 1,507 lines with the new look. The readonly field and unneeded local variable reports of the 0.4.0 run do not appear in this run.

## 0.4.0 booth edition (18 December 2026, 2:17 PM)

[scripts/inspect.ps1](../scripts/inspect.ps1) ran WebStorm 2026.3.1 with the [Contest profile](../.idea/inspectionProfiles/Contest.xml) on `src`. It finished with exit code 0 and wrote 8 result files. The 24 reports:

| Inspection | Reports | Where |
| --- | ---: | --- |
| Grammar (Grazie) | 6 | the vendored QR encoder, comments |
| Unused global symbol | 3 | the vendored QR encoder, exports we do not use |
| Unused CSS selector | 6 | `src/style.css` |
| Duplicated code | 6 | `src/booth/booth.ts` and `src/playbill.ts` |
| Field can be readonly | 2 | `src/dance/art.ts` (the resize observer writes them) |
| Unnecessary local variable | 1 | `src/screens.ts` |

Nothing was changed because of this run. The two readonly fields must stay writable. The duplicated block is the small playbill field reader that both files need.

## 0.2.0 drawn edition

The December 13 local WebStorm source check used the Contest profile on a copy of `src`. It reported 146 style selectors, three exported validation functions, two field mutability suggestions and a local variable. This source-only snapshot leaves the HTML entry page and tests outside the inspection scope. The browser uses the styles. The geometry checks call the exported validation helpers. The resize observer updates the canvas width and height, so they must remain writable. The local variable in `Screens.tick` names the phase before assigning the status text.

The frame comparison in [the browser check](../scripts/browser.mjs) caught a separate issue. Two channels of one pixel could differ on repeats of a single tracking frame even with identical targets. The stage now renders its reusable masks and scenery through stable raster caches. Both standard and reduced tests use exact pixel equality. See the [new result](evidence/0.2.0/functional.json).

## Earlier inspection

WebStorm 2026.3.1 ran the project's [Contest profile](../.idea/inspectionProfiles/Contest.xml) on local source snapshots on December 13, 2026. Times below are Bogotá local time. The table preserves the report labels and their locations before correction.

| 16:57:24 report | Location | Finding |
| --- | --- | --- |
| CssUnresolvedCustomProperty | src/style.css, line 141 | Cannot resolve the `--fill` custom property. |
| JSUnusedGlobalSymbols | src/dance/paths.ts, line 5 | Unused constant `TRACK_MS`. |
| ExceptionCaughtLocallyJS | src/main.ts, lines 173, 298, 300 and 469 | A throw is caught within the same procedure. |

In the source changes, the [timeline segment](../src/style.css#L140) declares the starting value for `--fill`, and the [ranked clock](../src/play/phases.ts#L12) imports `TRACK_MS`. The booth paths now handle expected storage outcomes explicitly.

The 17:07:29 recheck did not list these findings. Its 127 remaining reports were 120 CSS selectors, three unused global symbols used from tests, two readonly field suggestions, and two unnecessary-variable suggestions. The later release evidence uses the packaged browser and core tests. [Verification](VERIFICATION.md)
