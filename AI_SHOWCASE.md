# Mask Parade workflow evidence

**Task.** Change which dancers carry the lights while holding every path fixed. Look for a visual clue that survives after the masks close.

**Inspection.** WebStorm 2026.3.1 ran the [Contest profile](.idea/inspectionProfiles/Contest.xml). The 16:57:24 report flagged the unresolved `--fill` property, the unused `TRACK_MS` constant, and four locally caught throws. The [timeline segment](src/style.css#L140) now declares the property, the [ranked clock](src/play/phases.ts#L12) imports the constant, and the booth paths handle expected storage outcomes explicitly. The 17:07:29 recheck cleared those findings and retained 127 other reports. [Dated WebStorm record](docs/WEBSTORM.md)

**Reproduce the checks.** Build as described in the [README](README.md). Open [Mask Parade geometry and clock](.run/Mask%20Parade%20geometry%20and%20clock.run.xml) in WebStorm or use `npm test`. With Chrome installed, run `npm run test:browser` for the separate pixel and booth checks. In the 172.40-second film, the inspection starts at 2:28 and the pixel comparison at 2:36.

The render test changes which dancers carry lanterns while holding the choreography, clock and decoration fixed. The cue frame is the positive control. Its visible lanterns must change. One track comparison initially differed by two color-channel bytes despite identical render inputs. The fix clears the whole canvas with the identity transform before repainting each frame. The next browser run showed no changed bytes in any of the six tracking or answer comparisons. All cue comparisons still detected changes, and the accessible mask labels matched.

The booth test also exposed a score-saving fault. When the play lease expired just before a playbill saved, the game showed a temporary score even though the same tab still owned the seat. The score transaction now renews that lease if ownership is unchanged. It rejects a score after another tab takes ownership. Browser tests also force a failure during the paired staff audit write and check for a full rollback.

An independent automated review of the 0.1.0 ZIP found a race at the answering deadline. The input handler could sample the time, then sample it again after the reveal had begun. A cast ribbon appeared under four stale answer controls in the reproduced case. The fix passes the same timestamp to the input and the phase transition. The 0.1.1 check uses a controlled press near the bell and verifies that the reveal has zero choice buttons. The film shows the original and revised capture of that same boundary.

See [the verification record](docs/VERIFICATION.md), [the browser comparison](scripts/browser.mjs), [the motion drawing](src/dance/art.ts), and [the lease](src/booth/store.ts). These are local workflow results. A JetBrains Air session and a public workflow link have not been verified.
