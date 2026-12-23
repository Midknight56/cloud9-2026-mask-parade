# A fault hunt with JetBrains Air

23 December 2026. A coding agent ran inside JetBrains Air (the command line tool) in its own copy of this repo. Its whole brief was one page: [the task file](tasks/12-air-fault-hunt.md). All tests were green before it began. The job: find one real fault that the tests miss, prove it with a test that fails, then fix it. The run took 3 minutes.

## What it looked at

| # | Where | How a guest meets it | Real? | What happened then |
| --- | --- | --- | --- | --- |
| 1 | Initials box | Reach the top ten, type initials and press Enter. Nothing is saved, and the box closes after 6 seconds. | Yes | Fixed in this run |
| 2 | Staff PIN | Staff type the PIN and press Enter. The settings close and the PIN is not checked. | Yes | Fixed by Junie, [task 13](tasks/13-pin-and-empty-dance.md) |
| 3 | Midnight | A show runs over midnight. The next show can say the best score of yesterday. | Yes | Open. The show after that one is right |
| 4 | Tie break | Pick a mask, take it off and leave the dance empty. It counts as a fast answer, and that helps in a tie. | Yes | Fixed by Junie, task 13 |
| 5 | QR code | With no web address in `booth.json` the code points to this PC. A phone cannot open it. | Setup | In the setup notes, [STATUS.md](STATUS.md) |
| 6 | booth.json | A missing or wrong value stops the booth. | No | Every bad value gave a working setup |
| 7 | Again | After a stopped turn, Again starts a practice show. | As designed | The README says so |
| 8 | Full board | A guest is asked for initials but is not in the top ten. | No | It needs eleven equal scores |

## The fault it fixed

A guest at a booth types two or three letters and presses Enter. That did nothing. After 6 seconds the box closed and the random name stayed on the board. Now Enter does the same as the Save button.

## The test failed first

```text
Enter in the initials box saves them, as the Save button does
  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
  + []
  - [
  -   'AB'
  - ]
tests 53
pass 52
fail 1
```

## How the result was checked

- The fix was taken out again: the new test fails. With the fix back, every test passes.
- Junie fixed rows 2 and 4, with the tests first.
- Junie then reviewed the whole branch and found one more: in Safari, the Enter that ends a typed Japanese word also pressed Save. It is fixed, with a test that failed first.
- All suites ran on the finished branch: 54 unit tests, the browser flow, the layout checks and the 36 rows of the end to end test on the package.
