# Task 12: a fault hunt through JetBrains Air

## Goal

Mask Parade is finished and its tests pass. Find one real fault that the tests do not catch. Prove it with a test that fails. Then fix it with the smallest change that is right.

A real fault is one that a visitor at a busy booth, and the staff member beside the screen can meet in normal use, or with a small mistake. A style point is not a fault.

## Where to look

1. Two players in a row: does anything of player one (initials, score, playbill, difficulty) reach player two?
2. The daily ranked show: midnight during a show, the same day in another time zone, the same score twice, a second try by one player.
3. The board: equal scores, a full board, two windows open at once, a damaged saved board, storage that is blocked.
4. The staff page: a wrong PIN, no PIN in `booth.json`, a reset while a show runs.
5. `booth.json` with a missing key, a wrong type, or bad JSON. The booth must still start.
6. Focus lost in the middle of a dance, the pause, and a very slow frame.

## Steps

1. Read `README.md` first, then the code. Read a file once.
2. Write down up to 8 possible faults. Give the file, the line and how a person would meet each one.
3. Check each one with a short script or an existing function. Say true or false. Do not guess.
4. Take the true one with the worst effect. Write the test first, in the style of the tests beside it. Run it and see it fail.
5. Fix the fault. Run the test again and see it pass.
6. Run the fast tests: `npx tsc --noEmit` and `npm test`.

## Rules

- Do not change colours, sizes, positions or the look of a screen. If the worst fault is one of those, report it and take the next one.
- Do not change a number in `public-data/`. If a number is wrong, report it.
- No new dependency. No network. No commit, no push, no branch change.
- Change as few files as you can. Keep the old tests green.
- If every possible fault is false, change nothing and say so. An honest "nothing found" is a good result.

## Report

Write `AIR-REPORT.md` in the top folder of this copy. It holds: the table of possible faults (place, how to meet it, true or false, how it was checked), the fault that was fixed, the failing test output, the change in one or two sentences, and the last line of every test run.
