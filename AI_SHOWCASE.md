# Mask Parade workflow evidence

Every claim here has a row in [docs/JETBRAINS-LOG.md](docs/JETBRAINS-LOG.md). The Junie task files are in [docs/tasks](docs/tasks).

## Tools

JetBrains Junie (the Junie Lite plan, run by script with the model fixed) wrote the 0.4.0 changes task by task. WebStorm 2026.3.1 ran the Contest inspection profile on the final source with [scripts/inspect.ps1](scripts/inspect.ps1). JetBrains Air ran a fault hunt on the finished code on December 23, and Junie fixed the next two faults on its list (mp-13). A lead engineer wrote each task file, read every diff, ran the tests and fixed what Junie got wrong.

## One real problem

A booth game needs a fair tie-break and a reason to answer fast. The task: add a speed bonus (up to 50 points per perfect dance) and break ties by total answer time. Junie wrote it in 3 minutes with tests written first. `npm test` went from 17 to 21 passing tests.

## A fault hunt with JetBrains Air

On 23 December, with every test green, a coding agent ran inside JetBrains Air. Its brief was one page: find one real fault that the tests miss, prove it with a test that fails, then fix it. It checked 8 possible faults in 3 minutes. The worst one: a guest who typed initials and pressed Enter saved nothing. Junie then fixed two more faults on the list: Enter in the staff PIN box, and an empty dance that counted as a fast answer. Junie's review of the whole branch found one more, in Safari with Japanese text. It is fixed, with a test that failed first. [The table, the failing test and the fix](docs/AIR-FAULT-HUNT.md)

## Mistakes caught

- A Junie task added a booth config reader that accepted an empty booth name. The lead found it by reading the diff and added a test.
- Playbill links carry the guest name. Nothing limited its length or letters, so a long name could make the QR code too large to scan. Junie's review of the sister project found the same fault in the code it wrote there. The lead fixed both: names are letters, digits and spaces, 24 at most. A test checks it.
- The new look shows headings in capitals. The Junie task for it had no end to end step, and the lead's run of the 36 rows failed 28 of them: the test read the shown words (`PICK THEIR MASKS`) and expected the real ones (`Pick their masks`). The test now reads the page's words. Every later Junie task has the packaged end to end run in its done-when.
- Junie's review of the staff PIN called it exposed. That is true: `booth.json` is a readable file. The README now says the PIN only keeps a guest from tapping the staff page by mistake.

## One mistake that was ours

After the booth layer went in, the headless browser flow failed about one run in four. The lead found the cause with a log of every interruption: a real animation frame queued before the test's fake clock started fired once with a real time stamp, and the game read that as a stalled clock. The game was right and the test was wrong. The test first waited 120 ms after it installed the fake clock, and eight runs in a row passed. On a very busy PC that was too short. The test waits until two real pictures have passed now.

## Proof

- `npm test`: 55 tests pass. `npx tsc --noEmit` is clean.
- `npm run test:slow`: a whole ranked show on a processor six times slower reaches the daily board.
- `npm run test:first-visit`: on a line of 10 Mbit/s, the first show of a new visitor has its real pictures.
- `node scripts/browser.mjs`: after that repair 8 of 8 runs passed, with every booth feature on. A second program (OpenCV) decodes the QR code to the same link: 6 of 6 checks in `npm test`, and row 6 of the end to end run.
- `npm run test:e2e`: 36 of 36 rows on the packaged 0.5.0 build at 1280 by 720 and 1920 by 1080, offline, with 100 guests in a row. From guest 10 to guest 100 the game's own data changed by -0.57 percent at the first size and -0.57 percent at the second (the test allows 1). Writing it led to one game fix: the score screen now clears the last guest's data when the next show starts. [docs/E2E.md](docs/E2E.md)
- Dancer height on a 1920 by 1080 screen is 1.59 times the 0.3.1 height. The goal was 1.6. The dance paths cannot be scaled without breaking the separation audit.
- WebStorm inspection of `src`: 71 reports: 20 unused CSS selectors for elements the scripts build at run time, 9 picture names that the build copies to the page root, 8 custom properties that the scripts set, 5 fractional pixel lengths, 8 duplicated code blocks, 16 grammar notes (font licence texts, the vendored QR encoder and two comments), 4 unused exports of the QR encoder (one of them is missing in some runs, so the film says 70) and 1 old key property that the game reads on purpose: in Safari it is the only sign of the Enter that ends a typed Japanese word. Result files: [docs/WEBSTORM.md](docs/WEBSTORM.md).
