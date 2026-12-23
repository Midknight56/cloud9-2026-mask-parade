# Task 13: the staff PIN box, and the time of an empty dance

The fault hunt of task 12 found two more faults. Fix both. Small changes only: no new colour, size or position, no new dependency.

## Fault 1: Enter in the staff PIN box closes the settings

`index.html` has one form for the dialog, and its first submit button is the close button. So Enter in `#staff-pin` closes the dialog and the PIN is not checked.

In `src/main.ts`, where `#check-pin` gets its click listener, add a `keydown` listener on `#staff-pin`: for Enter call `preventDefault()`, and when the key is not repeated and not part of text composition, press `#check-pin`. The dialog stays open.

## Fault 2: an empty dance can count as a fast answer

`src/play/phases.ts`, function `seal`. A guest picks a mask, removes it again and leaves the dance empty. The answer time is then the time of that last move, for example 0.2 s. A guest who does nothing gets the full 3 s. The board breaks ties by the total answer time, so the empty dance helps in a tie.

When no mask is chosen at the end of the answer time, `answerMs` is the full answer time (`this.timing.answer`). With one or more masks chosen nothing changes.

## Tests first. Show each one fail, then make it pass

1. `tests/core.test.ts`, beside the check of `empty.results[0].answerMs`: pick a mask, remove it, let the time run out. `answerMs` is 3000. A dance with a pick, a removal and a new pick keeps the time of the last move.
2. `tests/wire.test.ts`, in the style of the test "Enter in the initials box saves them": the PIN box with Enter checks the PIN and does not submit the form. If the wiring is only in `src/main.ts` and cannot be loaded without a page, put the small key rule in a function in `src/screens.ts` that both the initials box and the PIN box use, and test that function.
3. `scripts/browser.mjs`: where the staff PIN is tested, type the PIN and press Enter in place of the click on Check, one time. The dialog is still open and `#clear-board` shows.

## Done when

`npx tsc --noEmit` prints nothing. `npm test`, `npm run build` and `node scripts/browser.mjs` pass. Do not commit. Do not run git.
