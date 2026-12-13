# Mask Parade

## Judging criteria at a glance

| Criterion | See it in the game |
| --- | --- |
| Technological Implementation | Track a cast through a continuous crossover. The checks bound the gap between every pair across every allowed path. |
| Design | Follow the lantern shapes, numbered floor marks, then patterned ribbons that show where the bearers went. |
| Potential Impact | Run a one-minute attention game at a local booth. A spare screen can show the daily board while the next guest plays. |
| Quality of the Idea | Follow identities through motion. Coats, shadows, masks, labels and audio give the same signals for each dancer after the lanterns go out. |
| Presentation | Play the silent rehearsal, a 56-second ranked performance and the automatically sealed playbill. |

## In short

Mask Parade is a visual tracking game for a guest at an event booth. Spot one or two lanterns, follow their bearers as an identically masked troupe changes places, and choose the ending masks. Six dances end in a playbill with the lanterns found, perfect dances, points and local rank. The game uses TypeScript, Canvas 2D, Web Audio, IndexedDB and BroadcastChannel. The WebStorm inspection and its addressed findings are documented in [the verification record](docs/VERIFICATION.md).

## Take your seat

Use a current Chrome, Edge, Firefox or Safari with Canvas 2D. In the project folder, run the build once.

```powershell
npm ci
npm run build
npm run serve
```

Open [the stage](http://127.0.0.1:4179/) and choose **Take your seat**. Watch for the first lantern and follow its bearer through the movement. When the masks are numbered, click or tap, press `1`–`6`, or use arrows and `Space`. Select the required count and use **Confirm** or `Enter`. On a standard gamepad use the D-pad, A and X. Use Menu to pause. Picks still count at the answer deadline. A correct pick earns 100 points.

**Slow practice** gives longer cue, motion and answer windows. Settings include sound, reduced visual decoration and increased control contrast. The game requires visual tracking. No account or name is required.

The offline package is the resulting `dist` folder. Transfer the entire folder and run `node serve.mjs` from within it. The bundle needs no network or package install after build. Serve it at the same loopback port on every booth day. Press `Ctrl+C` to stop. Open [the second screen](http://127.0.0.1:4179/?marquee) in the same browser profile. Put that window on the second display before the performance. The lobby also shows the top three when there is one display.

## Technological Implementation

- [Choreography](src/dance/paths.ts) assigns one independent carousel shift per act with uniform sampling and replacement. Each shift applies a permutation between two choreographed crossing phrases. Repeating a complete set of motion motifs changes a crossover's curvature while preserving destinations. [The geometry audit](src/dance/validate.ts) checks continuous margins by subtracting a speed bound from sampled distances.
- [Timing and scoring](src/play/phases.ts) use half-open intervals. The phase advances before a click or key can submit. Confirm closes the choices immediately and the reveal waits for the scheduled beat. At the deadline a partial choice still earns its hits.
- [Local booth storage](src/booth/store.ts) gives the day one board with tied ranks. A transactional lease gates the play seat. Both windows read sealed rows; polling recovers missed messages. The board keeps at most seven local days and staff verification logs are cleared at day rollover. When storage fails, the playbill shows a temporary result.
- `npm test` runs the clock, geometry, masked-frame and scoring checks. `npm run test:browser` runs the packaged site against installed Chrome in a separate headless profile. Run `node scripts/sustain.mjs 2` for two wall-clock offline turns. `node scripts/sustain.mjs 100 --accelerated` uses a virtual clock to check score and reset endurance. The report keeps the two clocks separate. Use [the verification record](docs/VERIFICATION.md) for measurements and open device checks.

## Design

The stage uses original paper costumes, velvet curtains, brass rails and amber floor lights. While the masks are closed each member draws from the same sprite. Both lanterns have different shapes. Gold dash and dot patterns label the two paths during the reveal. Picks stay outlined so a visitor can tell what they selected before confirming.

## Potential Impact

The booth rotates visitors without sign-in. A ranked attempt pauses and becomes practice if the window loses focus, a used controller disconnects, or the simulation stalls. After ten seconds of interruption, the lobby returns. Basic audio, motion and contrast settings persist between guests. The score describes performance in this game.

## Quality of the Idea

Mask Parade strips away costume and label differences during the tracking interval. A visitor has to retain an identity through a moving group. As the cast grows from four to six, the choice changes from watching one lantern to remembering a pair. The reveal connects the pick to where each light actually traveled.

## Presentation

A complete ranked run reaches its playbill at 56 seconds. Select **Again** or let the eight-second display expire to hand the booth to the next guest. The board updates after a score is sealed. [The release notes](docs/STATUS.md) and [verification record](docs/VERIFICATION.md) list the current proof and the public work still pending.

## Asset and tool credits

All runtime drawings and sound are original code in this repository. The app uses the browser's existing fonts and has no third-party runtime media. TypeScript and Playwright are build and test dependencies with their respective package licenses. Original source is under [the MIT license](LICENSE).
