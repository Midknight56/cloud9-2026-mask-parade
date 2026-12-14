# Mask Parade development status

## 0.2.0 · December 13, 2026

The local game and offline package are ready for review. The same six dances now run behind a folding visor (`src/dance/visor.ts`) with an optional complete costume set (`src/dance/plates.ts`). The package uses the original drawn cast. A turn keeps its initial cast even if other art decodes during play. `src/play/waltz.ts` supplies a three-beat accompaniment with its own switch under Sound. The new package and stage checks live in `scripts/package.mjs` and `scripts/check-stage.mjs`.

See [the measured checks](VERIFICATION.md) and [actual build captures](evidence/0.2.0/). Physical booth setup, listening in the room, new illustrations and final public demonstration materials are separate from this local build.

## Original implementation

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
