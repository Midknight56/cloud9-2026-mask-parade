# End to end results, Mask Parade 0.5.0

Run: `npm run test:e2e` (both sizes). It tests the packaged `private/mask-parade-0.5.0.zip` in headless Chrome, muted, with every request outside the booth address blocked and counted. Raw rows: [e2e-results.json](e2e-results.json).

Result: 36 of 36 rows pass (18 rows at 1280x720 and 18 at 1920x1080). Outside requests: 0. Heap growth over 100 guests: 3.78 percent at 1280x720 and 3.86 percent at 1920x1080.

Changes for 0.5.0: the run reads the page's words with `textContent`, because the new style shows headings in capitals (the words are the contract, the capitals are style). Before that change 28 of 36 rows failed on `PICK THEIR MASKS` against `Pick their masks`. Earlier game fix, kept: the score screen clears the last guest's points, rank, QR code and tallies when the next show starts (`src/screens.ts`, row 8 checks it). The endurance row steps the clock 190 milliseconds at a time, so 100 guests finish in a few minutes.

| Row | 1280x720 | 1920x1080 | Measured at 1280x720 |
| --- | --- | --- | --- |
| 1. Title and seat | PASS | PASS | {"seat": "owned", "skill": "Track the carry through the fight.", "pageErrors": 0, "consoleErrors": 0} |
| 2. Ranked perfect run score | PASS | PASS | {"points": 1294, "hits": 10, "speedBonus": 294, "boardPoints": 1294} |
| 3. Score screen fits viewport | PASS | PASS | {"scrollX": 0, "scrollY": 0, "documentWidth": 1280, "documentHeight": 720, "width": 1280, "height": 720, "elements": {"#playbill-qr": {"v... |
| 4. Save initials and open playbill | PASS | PASS | {"initials": "AB", "board": "AB", "playbill": "AB", "points": 1294, "playbillPoints": 1294} |
| 5. Initials timeout | PASS | PASS | {"initialsVisibleAfterMs": 6001, "alias": "Copper Wren 101"} |
| 6. QR decodes to playbill link | PASS | PASS | {"decoder": "OK", "points": 1294, "link": "http://127.0.0.1:50404/playbill.html#ver=1&day=2026-12-20&who=Copper%20Wren%20101&pts=1294&bon... |
| 7. Live marquee and tie-break | PASS | PASS | {"rows": 2, "points": 1294, "answerMs": [12, 18], "ranks": [1, 2]} |
| 8. Back to back visitor isolation | PASS | PASS | {"startGapMs": 56100, "firstAlias": "Copper Wren 101", "secondAlias": "Copper Wren 102", "qrLink": "", "qrMatrix": "", "qrWidth": 0, "poi... |
| 9. Eight second auto reset | PASS | PASS | {"resetAfterShowMs": 8000, "screen": "title"} |
| 10. Slow practice is unranked | PASS | PASS | {"points": 1300, "boardRows": 0, "qrVisible": false, "initialsVisible": false} |
| 11. Settings persist after reload | PASS | PASS | {"options": ["Sound", "Music", "Reduced decoration", "High contrast"], "changed": [false, false, true, true], "persisted": [false, false,... |
| 12. Pause, resume, lobby and fresh ranked run | PASS | PASS | {"resumedPracticePoints": 1294, "lobbyReturned": true, "freshRankedPoints": 1294, "boardRows": 1} |
| 13. Focus loss pauses without saving | PASS | PASS | {"paused": true, "hidden": true, "boardRows": 0} |
| 14. Staff PIN lock and clear | PASS | PASS | {"wrongPins": 3, "lockMs": 45000, "correctPin": "accepted after lock", "rowsAfterClear": 0, "guestClearControls": 0, "guestPinInputs": 0} |
| 15. Midnight board rollover | PASS | PASS | {"oldDay": "2026-12-18", "newDay": "2026-12-19", "newDayRows": 1, "retainedOldDayRows": 1} |
| 16. Offline external requests | PASS | PASS | {"outsideBoothRequests": 0} |
| 17. 100 visitor endurance and heap | PASS | PASS | {"warmupVisitors": 100, "visitors": 100, "topRows": 10, "heapAt10": 3689612, "heapAt100": 3828944, "heapDeltaPercent": 3.7763320370814055... |
| 18. QR still is monochrome and over 100 px | PASS | PASS | {"stillCaptured": true, "widthCssPx": 153.59375, "heightCssPx": 153.59375, "colors": ["255,255,255", "0,0,0"]} |

Also run and passing on this package: `npm test` (52 tests), `npx tsc --noEmit`, `node scripts/check-stage.mjs`, `node scripts/browser.mjs`, `node scripts/check-look.mjs`, `node scripts/check-layout.mjs` (1,406 live layouts at 38 sizes, including the lantern audit). The pictures in `docs/evidence/0.5.0` are made again by `node scripts/capture-evidence.mjs` after `npm run build`.
