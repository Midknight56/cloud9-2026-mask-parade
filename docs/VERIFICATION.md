# Mask Parade verification

December 13, 2026 · Version 0.1.0 · Local build.

## Checks

| Area | Observed result |
| --- | --- |
| Choreography | Evaluated all 1,232 geometry variants. Each had a simultaneous close pass. Minimum guaranteed center separation was 99.847 logical units against 99 required. Minimum clipping clearance after reserving space for the silhouette and between-sample travel was 11.118 logical units. |
| Cue-only baseline | The 2,208 groups conditioned on the highlighted set, layout motif and offset distributed lanterns equally across every ending number. A chooser without motion has an expected 343⅓ points. |
| Distance and repetition | Mean travel distance was the same for all starting positions within an act. Individual routes can be longer or shorter in a particular show. Repeating the complete set of motion motifs changes crossover direction and preserves the ending marks. |
| Scoring controls | A reproducible random model averaged 348.92 points over 2,500 runs, with standard error of 2.67. A scripted perfect reference scored 1,000 in each run. These are program controls. |
| Clock and scoring | Ten test cases cover phase boundaries, score locking, a phase skip, partial choices, the 700-point mixed example, maximum and unattended scores, interruptions, tied ranks and the scoring controls. |
| Tooling | WebStorm 2026.3.1 inspected the project sources using the checked-in Contest profile. The 17:07:29 recheck confirmed that the timer custom-property and caught-local-error findings were gone. It retained 120 external or dynamic CSS-selector reports, three exports used from tests, and four style suggestions. Dynamic selectors and their rendered states are checked through the Chrome suite. The inspection was on the source snapshot taken at that time. |
| Packaged functional run | A headless Chrome 158.0.8127.108 run on the compiled release gave the same 300 points through keyboard, mouse, touch and a simulated gamepad at 1280×720, 1920×1080 and 390×844. It checked six-act transitions, practice after pause, ten-second abandonment, automatic reset, a second same-origin tab without input, stored standings, blocked storage and the clear confirmation. Two sealed performances shared a board. The run made zero external requests and reported no browser errors. |

## Issues the booth and raster tests caught

On the accelerated browser clock, a visible playbill sometimes had no stored score. The sealing transaction reported `lost-seat` when its last renewal had expired. It now renews the lease inside the score transaction when the record still belongs to the same tab. A different owner blocks the score. The test checks those branches and duplicate writes. It also simulates a quota error in the private audit write and verifies the paired score rolls back.

The raster comparison changed the lantern assignment while holding the choreography, clock, draw size and stage decoration fixed. One of the first track-frame pairs differed by two RGBA bytes even though their draw inputs matched. The renderer now clears the complete canvas with the identity transform before repainting. The passing check measured zero different bytes for all six track and answer pairs, with 2,795 to 3,643 changed bytes in their cue frames as a positive control. Choice labels matched in all six comparisons.

## Two real-time offline performances

Chrome 158.0.8127.108 recorded two consecutive performances at 1280×720 on an AMD Ryzen 9 9950X with about 94 GiB of RAM. The browser context was offline after loading both windows. The stage returned to the lobby after each attempt and the open marquee had both sealed scores. The browser recorded no errors or outbound requests.

| Turn | Time to playbill | Automatic reset after playbill | 95th percentile active frame interval | 95th percentile input-to-DOM feedback |
| --- | --- | --- | --- | --- |
| 1 | 56.019 s | 7.976 s | 8.5 ms | 1.1 ms |
| 2 | 56.004 s | 7.999 s | 8.4 ms | 0.6 ms |

The driver saw the marquee update within 7 ms of observing each playbill. These are driver observation intervals. Both results persisted with unique run keys. The document element count changed from 174 to 178 as the board gained a row. Chrome reported 4,306,975 and 3,838,913 bytes in its JS heap at the two checkpoints. The video and real-time sample preceded a tightening of the geometry audit from 43 to 46 units of performer clearance and a 7-unit gap. The subsequent package differs only in these test-only values in the emitted stage module. Motion, rendering, input, score and marquee code are byte-for-byte unchanged.

## One hundred accelerated offline performances

The final package completed 100 consecutive performances in the same play window with the read-only marquee open. The browser context was offline after the two windows loaded. The virtual clock advanced in steps under the interruption threshold. Each act received a trusted keyboard press, and every playbill reset to the lobby. All 100 results had distinct keys. The run reported zero browser errors, outbound app requests, missed results, duplicate score rows or leaked choice controls.

The stage's document count held at 182 elements from turn 10 through turn 100. The virtual performance clock did not supply a JS heap reading. Two separate Windows process snapshots saw nine owned Chrome processes at turns 61 and 88, with 470.1 MB and 479.1 MB of total private bytes. These operating system samples measure the browser processes rather than JavaScript objects. They do not establish a long-run heap trend. The marquee was observed within 48.7 ms of the driver's playbill check on every turn; the 95th percentile was 10.5 ms. The virtual-clock run measures functional endurance. The real-time run above measures timing and frames.

## Evidence limits

Simulated input and sealed-score checks are browser evidence. They do not measure human ability or enjoyment. Physical gamepad, second-monitor placement, audio listening, independent first-try visitor review, and public submission remain separate checks. The endurance harness can run its actual and accelerated clocks independently. A 100-turn real-time result must be based on a separate full measurement.
