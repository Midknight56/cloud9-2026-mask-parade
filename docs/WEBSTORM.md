# WebStorm inspection record

WebStorm 2026.3.1 ran the project's [Contest profile](../.idea/inspectionProfiles/Contest.xml) on local source snapshots on December 13, 2026. Times below are Bogotá local time. The table preserves the report labels and their locations before correction.

| 16:57:24 report | Location | Finding |
| --- | --- | --- |
| CssUnresolvedCustomProperty | src/style.css, line 141 | Cannot resolve the `--fill` custom property. |
| JSUnusedGlobalSymbols | src/dance/paths.ts, line 5 | Unused constant `TRACK_MS`. |
| ExceptionCaughtLocallyJS | src/main.ts, lines 173, 298, 300 and 469 | A throw is caught within the same procedure. |

In the source changes, the [timeline segment](../src/style.css#L140) declares the starting value for `--fill`, and the [ranked clock](../src/play/phases.ts#L12) imports `TRACK_MS`. The booth paths now handle expected storage outcomes explicitly.

The 17:07:29 recheck did not list these findings. Its 127 remaining reports were 120 CSS selectors, three unused global symbols used from tests, two readonly field suggestions, and two unnecessary-variable suggestions. The later release evidence uses the packaged browser and core tests. [Verification](VERIFICATION.md)
