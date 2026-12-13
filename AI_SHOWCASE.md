# Mask Parade workflow evidence

The implementation task required the same masked people to be indistinguishable after cue assignment changes. The work used a checked-in WebStorm inspection profile and Chrome running the packaged game. WebStorm 2026.3.1 identified issues including a timer custom property and a tracking constant that had no consumer. The timer segments now declare the property and the clock imports the shared constant. A second inspection no longer reported the original timer finding.

The render test changes which dancers carry lanterns while holding the choreography, clock and decoration fixed. The cue frame is the positive control. Its visible lanterns must change. One track comparison initially differed by two color-channel bytes despite identical render inputs. The fix clears the whole canvas with the identity transform before repainting each frame. The next browser run showed no changed bytes in any of the six tracking or answer comparisons. All cue comparisons still detected changes, and the accessible mask labels matched.

The booth test caught a separate real failure at commit. When the play lease expired just before a playbill saved, the game showed a temporary score even though the same tab still owned the seat. The score transaction now renews that lease if ownership is unchanged. It rejects a score after another tab takes ownership. Browser tests also force a failure during the paired staff audit write and check for a full rollback.

See [the verification record](docs/VERIFICATION.md), [the browser comparison](scripts/browser.mjs), [the motion drawing](src/dance/art.ts), and [the lease](src/booth/store.ts). These are local workflow results. A JetBrains Air session and a public workflow link have not been verified.
