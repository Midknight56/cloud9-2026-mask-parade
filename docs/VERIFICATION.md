# Mask Parade verification

December 13, 2026 · Version 0.1.0 · Local build.

## Checks

| Area | Observed result |
| --- | --- |
| Choreography | Evaluated all 1,232 geometry variants. Each had a simultaneous close pass. Minimum guaranteed center separation was 99.847 logical units against 96 required. Minimum clipping clearance after reserving space for the silhouette and between-sample travel was 14.118 logical units. |
| Cue-only baseline | The 2,208 groups conditioned on the highlighted set, layout motif and offset distributed lanterns equally across every ending number. A chooser without motion has an expected 343⅓ points. |
| Distance and repetition | Mean travel distance was the same for all starting positions within an act. Individual routes can be longer or shorter in a particular show. Repeating the complete set of motion motifs changes crossover direction and preserves the ending marks. |
| Scoring controls | A reproducible random model averaged 348.92 points over 2,500 runs, with standard error of 2.67. A scripted perfect reference scored 1,000 in each run. These are program controls. |
| Clock and scoring | Ten test cases cover phase boundaries, score locking, a phase skip, partial choices, the 700-point mixed example, maximum and unattended scores, interruptions, tied ranks and the scoring controls. |
| Tooling | WebStorm 2026.3.1 inspected the project sources using the checked-in Contest profile. The 17:07:29 recheck confirmed that the timer custom-property and caught-local-error findings were gone. It retained 120 external or dynamic CSS-selector reports, three exports used from tests, and four style suggestions. Dynamic selectors and their rendered states are checked through the Chrome suite. The inspection was on the source snapshot taken at that time. |
| Packaged functional run | A headless Chrome 158.0.8127.108 run on the compiled release completed keyboard, pointer and touch paths at 1280×720, 1920×1080 and 390×844. It checked six-act transitions, practice after pause, ten-second abandonment, automatic reset, a second same-origin tab without input, stored standings, blocked storage and the clear confirmation. Two sealed performances shared a board. The run made zero external requests and reported no browser errors. |

## Issues the booth and raster tests caught

On the accelerated browser clock, a visible playbill sometimes had no stored score. The sealing transaction reported `lost-seat` when its last renewal had expired. It now renews the lease inside the score transaction when the record still belongs to the same tab. A different owner blocks the score. The test checks those branches and duplicate writes. It also simulates a quota error in the private audit write and verifies the paired score rolls back.

The raster comparison changed the lantern assignment while holding the choreography, clock, draw size and stage decoration fixed. One of the first track-frame pairs differed by two RGBA bytes even though their draw inputs matched. The renderer now clears the complete canvas with the identity transform before repainting. The passing check measured zero different bytes for all six track and answer pairs, with 2,795 to 3,643 changed bytes in their cue frames as a positive control. Choice labels matched in all six comparisons.

## Evidence limits

Simulated input and sealed-score checks are browser evidence. They do not measure human ability or enjoyment. Physical gamepad, second-monitor placement, audio listening, independent first-try visitor review, and public submission remain separate checks. The endurance harness can run its actual and accelerated clocks independently. A 100-turn real-time result must be based on a separate full measurement.
