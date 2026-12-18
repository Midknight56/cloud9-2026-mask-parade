# Task 01: speed bonus and tie-break

Repo: this TypeScript and Canvas game. Read `src/play/score.ts`, `src/play/phases.ts` (class `Show`), `src/booth/store.ts` (`Entry`, `rankEntries`), `src/main.ts` (`save`), `src/screens.ts` (the dance result text, `ranking`, the final playbill), `tests/core.test.ts`.

## Goal
Scoring becomes: 100 per correct lantern, plus up to 50 bonus points per dance for a fast, fully correct answer. Ties on total points are broken by total answer time, lower wins.

## Rules (follow exactly)
- A dance is "perfect" as `scoreDance` already says (`perfect: true`).
- Answer time of a dance, in ms, counted from the start of that dance's answer phase (the answer phase lasts `RANKED.answer` = 3000 ms; in practice use the practice timing): the `ms` of the last logged `pick`, `undo` or `lock` event of that act, minus the answer phase start. If the act has no such event, the answer time is the full answer length. Clamp between 0 and the answer length.
- Bonus of a dance: only if the dance is perfect: `Math.floor(50 * (1 - answerTime / answerLength))`, so 50 at 0 ms and 0 at the full length. Not perfect: 0.
- `DanceResult` gets two new fields: `answerMs: number` and `bonus: number`. `scoreDance(chosen, correct, answerMs = <full length is not known here, so default to Infinity-safe 3000>)` keeps its old two-argument call working: give it an optional third parameter `answerMs` (default 3000 for ranked length) and an optional fourth `answerLength` (default 3000). Bonus is computed inside `scoreDance` from those.
- `tally(results)` keeps `points` = hits * 100 (so old tests stay true) and adds `bonus` (sum), `total` (= points + bonus) and `answerMs` (sum of all six). Everything that ranks or shows a final score uses `total`.
- `Show.seal(act)` must pass the measured answer time to `scoreDance`. Find the last event of that act in `this.log` and the answer start from `this.timing` and `READY_MS` (act start = READY_MS + act * actDuration(timing); answer start = act start + cue + track).
- `Entry` (in `store.ts`) gets `answerMs: number` and `bonus: number`. `Entry.points` becomes the total including bonus. `main.ts save()` fills them from `show.summary()`.
- `rankEntries` order: `points` desc, then `answerMs` asc, then `finish` asc, then `key`. Tied places: two entries share a rank only if both `points` and `answerMs` are equal. Entries from an older record with no `answerMs` count as `Infinity` for the tie-break.
- Screens: the dance result line says e.g. `You found 2 of 2. +200 points. Speed +37.` when a bonus was earned (bonus 0: no speed text). The final playbill shows the total and one extra short line `Speed bonus +N  ·  Answer time 12.4 s`. The marquee leader rows keep showing the total. Keep every sentence plain and short. No dashes between words. Do not add the words sample, demo, invented or practice data to any default screen.
- Do not change dance paths, cast, timing, art or the pixel leak test.

## Tests first (write them, show them fail, then pass)
Add to `tests/core.test.ts` (or a new `tests/scoring.test.ts` in the same style, picked up by `tests/*.test.ts`):
1. A perfect dance answered at 0 ms of the answer phase gets bonus 50; at 1500 ms gets 25; at 2999 ms gets 0; at 3000 ms gets 0.
2. A dance with one wrong lantern gets bonus 0 even if fast.
3. No pick means answer time 3000 and bonus 0.
4. Through `Show`: pick the correct floors at `8000` ms and lock at `8300` ms for act 0 (see the existing `startOfAnswer` pattern in the tests) gives answer time 300 and bonus 45; a later `undo` and `pick` at 9000 ms changes it to 1000 and bonus 33.
5. `rankEntries`: same points, lower `answerMs` ranks first; same points and same `answerMs` share a rank and order by `finish`; a higher points entry with a slower time still ranks first; an entry without `answerMs` ranks after one with it at equal points.
6. Total of six perfect dances all answered at 0 ms is 6 * (hits per dance * 100) + 300.
The old tests must stay green. If an old test asserts a number that now includes a bonus, keep `points` = hits * 100 in `tally` and fix the test only if it reads `total`. Say in your final answer what you changed.

## Done when
`npm test` (Node 22+: `node --experimental-transform-types --disable-warning=ExperimentalWarning --test tests/*.test.ts`) passes, and `npx tsc --noEmit -p .` has no new errors (if `typescript` is not installed, say so). Do not commit. Do not run git. No network calls.
