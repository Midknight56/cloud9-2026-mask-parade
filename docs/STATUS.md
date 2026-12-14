# Mask Parade development status

December 13, 2026 · Local implementation authorized.

| Area | Components |
| --- | --- |
| Title, silent demo, gameplay and playbill | `index.html`, `src/main.ts`, `src/screens.ts`, `src/style.css` |
| Original theatre, masks, choreography, and separation audit | `src/dance/stage.ts`, `src/dance/paths.ts`, `src/dance/validate.ts`, `src/dance/art.ts` |
| Clock, scoring, input and generated sound | `src/play/phases.ts`, `score.ts`, `input.ts`, `sound.ts` |
| Help, settings, pause, crash recovery and credits | `src/screens.ts`, `src/main.ts` |
| Independent read-only marquee, booth database, lease and private audit log | `src/booth/marquee.ts`, `store.ts`, `channel.ts` |
| Offline package, verification, and WebStorm run target | `scripts/`, `tests/`, `.run/` |

The approved six-dance show and 56-second cutoff are the product contract. The reduced-decoration mode keeps the required tracking motion. Practice uses the same types of routes at a slower pace. Live theatre drawings and synthesized sound use original code with no network content. The kiosk documentation and validation will distinguish programmed controls from physical booth evidence.

## Local milestone

The title, rehearsal, six-act play, results, recovery, settings and marquee are implemented. The project builds without external runtime packages. Product controls, scoring, path geometry, the original art and sound, the booth database and the offline server are in this branch. See [the verification record](VERIFICATION.md) for checked behavior and [the README](../README.md) for the one-minute route. Hardware, public media, live deployment and the contest form remain separate.

## 0.1.1 review and release

The independent release review led to changes in input, the answering deadline, the daily board and the marquee layout. See [the release verification](VERIFICATION.md#independent-release-review) for the original observations and checks. The 0.1.1 offline build uses a versioned daily board. The local film predates the review fixes for cleanup retries and the restart fanfare. See the [latest checks](VERIFICATION.md).
