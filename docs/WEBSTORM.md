# WebStorm inspection record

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
