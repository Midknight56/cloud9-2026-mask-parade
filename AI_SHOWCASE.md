# Mask Parade workflow evidence

Every claim here has a row in [docs/JETBRAINS-LOG.md](docs/JETBRAINS-LOG.md). The Junie task files are in [docs/tasks](docs/tasks).

## Tools

JetBrains Junie (the Junie Lite plan, run by script with the model fixed) wrote the 0.4.0 changes task by task. WebStorm 2026.3.1 ran the Contest inspection profile on the final source with [scripts/inspect.ps1](scripts/inspect.ps1). A lead engineer wrote each task file, read every diff, ran the tests and fixed what Junie got wrong.

## One real problem

A booth game needs a fair tie-break and a reason to answer fast. The task: add a speed bonus (up to 50 points per perfect dance) and break ties by total answer time. Junie wrote it in 3 minutes with tests written first. `npm test` went from 17 to 21 passing tests.

## Mistakes caught

- A Junie task added a booth config reader that accepted an empty booth name. The lead found it by reading the diff and added a test.
- Playbill links carry the guest name. Nothing limited its length or letters, so a long name could make the QR code too large to scan. Junie's review of the sister project found the same fault in the code it wrote there. The lead fixed both: names are letters, digits and spaces, 24 at most. A test checks it.
- The new look shows headings in capitals. The Junie task for it had no end to end step, and the lead's run of the 36 rows failed 28 of them: the test read the shown words (`PICK THEIR MASKS`) and expected the real ones (`Pick their masks`). The test now reads the page's words. Every later Junie task has the packaged end to end run in its done-when.
- Junie's review of the staff PIN called it exposed. That is true: `booth.json` is a readable file. The README now says the PIN only keeps a guest from tapping the staff page by mistake.

## One mistake that was ours

After the booth layer went in, the headless browser flow failed about one run in four. The lead found the cause with a log of every interruption: a real animation frame queued before the test's fake clock started fired once with a real time stamp, and the game read that as a stalled clock. The game was right and the test was wrong. The test now waits 120 ms after it installs the fake clock. Eight runs in a row pass.

## Proof

- `npm test`: 52 tests pass. `npx tsc --noEmit` is clean.
- `node scripts/browser.mjs`: 8 of 8 runs pass with every booth feature on. A second program (OpenCV) decodes the QR code to the same link: 6 of 6 checks in `npm test`, and row 6 of the end to end run.
- `npm run test:e2e`: 36 of 36 rows on the packaged 0.5.0 build at 1280 by 720 and 1920 by 1080, offline, with 100 guests in a row and heap growth of 3.78 percent at the first size and 3.86 percent at the second (the test allows up to 5). Writing it led to one game fix: the score screen now clears the last guest's data when the next show starts. [docs/E2E.md](docs/E2E.md)
- Dancer height on a 1920 by 1080 screen is 1.59 times the 0.3.1 height. The goal was 1.6. The dance paths cannot be scaled without breaking the separation audit.
- WebStorm inspection of `src`: 67 reports: 19 unused CSS selectors for elements the scripts build at run time, 9 picture names that the build copies to the page root, 8 custom properties that the scripts set, 5 fractional pixel lengths, 8 duplicated code blocks, 15 grammar notes (font licence texts and the vendored QR encoder) and 3 unused exports of the QR encoder. Result files: [docs/WEBSTORM.md](docs/WEBSTORM.md).
