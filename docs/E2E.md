# End to end results, Mask Parade 0.5.0

Run: `npm run test:e2e` (both sizes). It tests the packaged `private/mask-parade-0.5.0.zip` in headless Chrome, muted, with every request outside the booth address blocked and counted. Raw rows: [e2e-results.json](e2e-results.json).

Result: 36 of 36 rows pass (18 rows at 1280x720 and 18 at 1920x1080). Outside requests: 0. From guest 10 to guest 100 the game's own data changed by -0.08 percent at 1280x720 and -0.09 percent at 1920x1080 (the limit is 1), and the memory of the whole page by +1.21 and +2.29 percent (the limit is 10).

**Row 17 since 23 December.** Row 17 looks for a leak: 100 guests play one after the other. It used to compare one number, the memory of the whole page, with a limit of 5 percent. Chrome 159 came to the test PC on 22 December. With it the same old code grew by 5.14 percent, not 3.78, so the row failed with no change in the game. Memory snapshots at guest 10 and guest 50 show why: the code that Chrome compiles for itself grew by 106,660 bytes, and the game's data did not grow. The row now measures the game's own data (objects, lists, text and functions) with a limit of 1 percent, in [scripts/heap-by-kind.mjs](../scripts/heap-by-kind.mjs). A leak made on purpose, one kept result row for each of 90 guests, reads 3.16 percent and fails. The old limit let that leak pass at 1.80 percent.

Changes for 0.5.0: the run reads the page's words with `textContent`, because the new style shows headings in capitals (the words are the contract, the capitals are style). Before that change 28 of 36 rows failed on `PICK THEIR MASKS` against `Pick their masks`. Earlier game fix, kept: the score screen clears the last guest's points, rank, QR code and tallies when the next show starts (`src/screens.ts`, row 8 checks it). Since 23 December it clears them when the title screen comes back too. Before that fix the QR code of the last guest stayed on the title screen (row 9 checks it). The endurance row steps the clock 190 milliseconds at a time, so 100 guests finish in a few minutes.

| Row | 1280x720 | 1920x1080 | Measured at 1280x720 |
| --- | --- | --- | --- |
| 1. Title and seat | PASS | PASS | {"seat": "owned", "skill": "Like tracking the carry in a team fight.", "pageErrors": 0, "consoleErrors": 0} |
| 2. Ranked perfect run score | PASS | PASS | {"points": 1294, "hits": 10, "speedBonus": 294, "boardPoints": 1294} |
| 3. Score screen fits viewport | PASS | PASS | {"scrollX": 0, "scrollY": 0, "documentWidth": 1280, "documentHeight": 720, "width": 1280, "height": 720, "elements": {"#playbill-qr": {"v... |
| 4. Save initials and open playbill | PASS | PASS | {"initials": "AB", "board": "AB", "playbill": "AB", "points": 1294, "playbillPoints": 1294} |
| 5. Initials timeout | PASS | PASS | {"initialsVisibleAfterMs": 10001, "alias": "Copper Wren 101"} |
| 6. QR decodes to playbill link | PASS | PASS | {"decoder": "OK", "points": 1294, "link": "http://127.0.0.1:54748/playbill.html#ver=1&day=2026-12-27&who=Copper%20Wren%20101&pts=1294&bon... |
| 7. Live marquee and tie-break | PASS | PASS | {"rows": 2, "points": 1294, "answerMs": [12, 18], "ranks": [1, 2]} |
| 8. Back to back visitor isolation | PASS | PASS | {"startGapMs": 56100, "firstAlias": "Copper Wren 101", "secondAlias": "Copper Wren 102", "qrLink": "", "qrMatrix": "", "qrWidth": 0, "poi... |
| 9. Fifteen second auto reset | PASS | PASS | {"resetAfterShowMs": 15000, "screen": "title", "leftOnTitle": {"qrLink": "", "qrWidth": 0, "initialsHidden": true, "note": ""}} |
| 10. Slow practice is unranked | PASS | PASS | {"points": 1300, "boardRows": 0, "qrVisible": false, "initialsVisible": false} |
| 11. Settings persist after reload | PASS | PASS | {"options": ["Sound", "Music", "Reduced decoration", "High contrast"], "changed": [false, false, true, true], "persisted": [false, false,... |
| 12. Pause, resume, lobby and fresh ranked run | PASS | PASS | {"resumedPracticePoints": 1294, "lobbyReturned": true, "freshRankedPoints": 1294, "boardRows": 1} |
| 13. Focus loss pauses without saving | PASS | PASS | {"paused": true, "hidden": true, "boardRows": 0} |
| 14. Staff PIN lock and clear | PASS | PASS | {"wrongPins": 3, "lockMs": 45000, "correctPin": "accepted after lock", "rowsAfterClear": 0, "guestClearControls": 0, "guestPinInputs": 0} |
| 15. Midnight board rollover | PASS | PASS | {"oldDay": "2026-12-18", "newDay": "2026-12-19", "newDayRows": 1, "retainedOldDayRows": 1} |
| 16. Offline external requests | PASS | PASS | {"outsideBoothRequests": 0} |
| 17. 100 visitor endurance and heap | PASS | PASS | {"visitors": 100, "gameDataDeltaPercent": -0.08, "heapDeltaPercent": 1.21, "domNodesAt10": 230, "domNodesAt100": 230} |
| 18. QR still is monochrome and over 100 px | PASS | PASS | {"stillCaptured": true, "widthCssPx": 153.59375, "heightCssPx": 153.59375, "colors": ["255,255,255", "0,0,0"]} |

Also run and passing on this package: `npm test` (55 tests), `npx tsc --noEmit`, `node scripts/check-stage.mjs`, `node scripts/browser.mjs`, `node scripts/check-look.mjs`, `node scripts/check-layout.mjs` (1,406 live layouts at 38 sizes, including the lantern audit; the title and the score screen at 44 sizes), `node scripts/check-screens.mjs` (seven dialogs at 44 sizes, the second screen at 61), `node scripts/slow-pc.mjs` (a ranked show on a processor six times slower), `node scripts/first-visit.mjs` (the first show of a new visitor on a line of 10 Mbit/s). The pictures in `docs/evidence/0.5.0` are made again by `node scripts/capture-evidence.mjs` after `npm run build`.
