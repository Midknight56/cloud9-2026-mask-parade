# Mask Parade

In 1988, two researchers in Canada, Zenon Pylyshyn and R. W. Storm, showed people a field of 10 identical objects, all moving at random. People could follow up to 5 of them at once. Then the researchers made the test harder. A mind that can only jump from one object to the next should be right no more than about 40 percent of the time. People were right 87 percent of the time. ([The study's summary on PubMed](https://pubmed.ncbi.nlm.nih.gov/3153671/))

Mask Parade is a visual tracking game for a guest at an event booth. Spot one or two lanterns, follow their bearers as an identically masked troupe changes places, and choose the ending masks. Six dances end in a playbill with the lanterns found, perfect dances, points and local rank. The game uses TypeScript, Canvas 2D, Web Audio, IndexedDB and BroadcastChannel. The WebStorm inspection and its addressed findings are documented in [the verification record](docs/VERIFICATION.md). The game is built with WebStorm, JetBrains Air and the Junie coding agent ([workflow story](AI_SHOWCASE.md), [tool log](docs/JETBRAINS-LOG.md)).

![Masked dancers cross the stage after the lanterns go out](docs/evidence/0.5.0/07-follow-the-dance.png)

## Judging criteria at a glance

| Criterion | See it in the game |
| --- | --- |
| Technological Implementation | Track a cast through a continuous crossover. The checks bound the gap between every pair across every allowed path. [A fault hunt in JetBrains Air](docs/AIR-FAULT-HUNT.md) found that Enter saved no initials. |
| Design | Follow the lantern shapes, numbered floor marks, then patterned ribbons that show where the bearers went. |
| Potential Impact | Run a one-minute attention game at a local booth. A spare screen can show the daily board while the next guest plays. |
| Quality of the Idea | Follow identities through motion. Coats, shadows, masks, labels and audio give the same signals for each dancer after the lanterns go out. |
| Presentation | Watch the silent rehearsal, play a 56-second ranked show and check the playbill. |

## Take your seat

**Play it in the browser:** <https://mask-parade.pages.dev/> (no login). **Film, 2:49:** <https://youtu.be/6S7cPNDco0A>. **Download:** <https://github.com/Midknight56/cloud9-2026-mask-parade/releases/latest>

Use Node.js 22.18 or newer and a current browser with Canvas 2D. We tested in Chrome on a PC and on an Android phone, and in Safari on a Mac and on a simulated iPhone.

**Offline ZIP.** Extract the whole folder. From the folder containing `serve.mjs`, run `node serve.mjs`. Leave the terminal open. With Node installed, the game needs no network or extra packages.

**From source.** Install dependencies and build before going offline. Run the following commands from the project folder.

```powershell
npm ci
npm run build
npm run serve
```

Open [the stage](http://127.0.0.1:4179/) and choose **Take your seat**. Watch for the first lantern and follow its bearer through the movement. When the masks are numbered, click or tap a dancer or its number, press `1` to `6`, or use arrows and `Space`. Numbers run from the leftmost column to the right, top to bottom within a column. Select the required count and use **Confirm** or `Enter`. On a standard gamepad move with the D-pad, choose with A and confirm with X. Use Menu to pause. Picks still count at the answer deadline. A correct pick earns 100 points.

**Slow practice** gives longer cue, motion and answer windows. Keep Sound on and turn Music off to hear only the stage bells and choice feedback. Reduced decoration shows a plain stage, with no animated opening and no shared bob. High contrast brightens control outlines. The game requires visual tracking. No account or name is required.

## Running the booth

For a source build, copy the entire `dist` folder to the booth PC and use the ZIP instructions above. Keep the same address, port and browser profile between visits. Press `Ctrl+C` in the terminal to stop the server.

- **Second display.** Before play, choose **Second screen** or open [the read-only marquee](http://127.0.0.1:4179/?marquee) in another window of the same browser profile. Move it to the second display, then return focus to the stage. With one display, the lobby shows the top three.
- **Interrupted turn.** Pressing `Esc` or losing focus makes the turn unranked. Choose **Resume as practice** to finish or **Return to the lobby** then **Take your seat** for a fresh ranked turn. After ten seconds unattended, the lobby returns. The playbill explains what interrupted the ranked turn. **Again** after practice starts a new slow practice.
- **Midnight.** A score belongs to the day the show began. A playbill still on screen after midnight shows that date beside the place. The marquee lists only the new day.
- **Play seat in use.** Return to the active stage. A reload of the page keeps the seat. If the active stage is closed or crashed, the stage window in front takes the seat by itself within eight seconds. **Check play seat** asks at once. Reopen a closed marquee between turns.
- **Scores.** A temporary result has no daily place. A saved result can lack a rank if the standings were unavailable. Reopen the marquee to see the top ten. Guest settings and normal handoffs keep the board.
- **Operator reset.** Between turns, open the [operator stage](http://127.0.0.1:4179/?operator=1) in the same stage tab. With the play seat and local storage available, choose **Operator settings** → **Clear today's board**. Choose **Keep scores** to cancel. **Clear today’s scores** permanently removes today's playbills and matching verification logs for this version. A change of day or play seat cancels the reset. The marquee stays read-only.
- **Guest handoff.** Return to [the guest stage](http://127.0.0.1:4179/) before the next visitor. The operator URL prevents accidental resets. Anyone who can enter that URL can use it, so restrict browser navigation and profile access on an unattended booth.

## Made for a booth

- **Skill line.** Like tracking the carry in a team fight. People have studied how well we follow several moving targets since 1988 (Pylyshyn and Storm, Spatial Vision 3(3), 179 to 197, PubMed 3153671).
- **Scoring.** 100 points per lantern, plus up to 50 bonus points per dance for a fast, fully correct answer. Ties on points are broken by the total answer time. Lower wins.
- **Booth file.** `booth.json` sets the booth name, accent colour, an optional logo file path you supply, a score to beat (1,300 is the most a run can give), the public site the QR code opens, and a four digit staff PIN. No logo file is in the repo.
- **Initials.** A top ten score can add up to three letters for ten seconds. Then the random name stays.
- **QR playbill.** The playbill shows a QR code. It opens `playbill.html` on the site named in `booth.json`, which draws the same playbill from the link alone. The QR code is made in the page with no network call.
- **Staff PIN.** The operator page asks for the PIN before it clears the board. It keeps a guest from tapping the staff page by mistake. It is not security: `booth.json` is a readable file on the booth PC.
- **Bigger dancers.** The dancers are drawn larger and the stage is wider. On a 1920 by 1080 screen a dancer is 1.59 times taller than in 0.3.1. The dance paths are unchanged.

## Technological Implementation

- [Choreography](src/dance/paths.ts) assigns one independent carousel shift per act with uniform sampling and replacement. Each shift applies a permutation between two choreographed crossing phrases. Repeating a complete set of motion motifs changes a crossover's curvature while preserving destinations. [The geometry audit](src/dance/validate.ts) checks continuous margins by subtracting a speed bound from sampled distances.
- [Timing and scoring](src/play/phases.ts) use half-open intervals. The phase advances before a click or key can submit. Confirm closes the choices immediately and the reveal waits for the scheduled beat. At the deadline a partial choice still earns its hits.
- [Local booth storage](src/booth/store.ts) gives the day one board with tied ranks. A transactional lease gates the play seat. Both windows read saved scores. Polling recovers missed messages. Scores stay on the local day the show started and expire after seven local days. The app clears expired verification logs at day rollover or when it next opens. A show finishing the next day saves its score without a prior-day log.
- `npm test` runs the clock, geometry, masked-frame and scoring checks. `npm run test:browser` runs the built site against installed Chrome in a separate headless profile. Both read the QR code with Python and OpenCV (`python -m pip install opencv-python`). Without OpenCV they skip that one check and say so. Run `npm run test:stage` for startup recovery, costume bounds, music, late artwork and visible choice checks. `npm run test:slow` plays a ranked show on a processor six times slower. `npm run test:first-visit` presses the start button of a fresh page as soon as it works, on a line of 10 Mbit/s. `npm run test:e2e` plays the whole booth day at two screen sizes, on the offline ZIP that `npm run package` makes. It needs Windows, Chrome, OpenCV, 8 GB of free memory and 12 to 30 minutes, and it writes `docs/e2e-results.json`. Run `node scripts/sustain.mjs 2 --sound` for two wall-clock offline turns with music enabled. `node scripts/sustain.mjs 100 --accelerated` uses a virtual clock to check score and reset endurance. The report keeps the two clocks separate. Use [the verification record](docs/VERIFICATION.md) for measurements and open device checks.

## Design

The Midnight Arena uses a navy hall, steel accents, gold footlights and ivory masks. While the masks are closed each member draws from the same sprite. Both lanterns have different shapes. Gold dash and dot patterns label the two paths during the reveal. Picks stay outlined so a visitor can tell what they selected before confirming.

## Potential Impact

The booth rotates visitors without sign-in. A ranked attempt pauses and becomes practice if the window loses focus, a used controller disconnects, or one picture takes more than a second. A shorter stall holds the show, and the show keeps its rank. After ten seconds of interruption, the lobby returns. Basic audio, motion and contrast settings persist between guests. The score describes performance in this game.

## Quality of the Idea

Mask Parade strips away costume and label differences during the tracking interval. A visitor has to retain an identity through a moving group. As the cast grows from four to six, the choice changes from watching one lantern to remembering a pair. The reveal connects the pick to where each light actually traveled.

## Presentation

A complete ranked run reaches its playbill at 56 seconds. Select **Again** or let the fifteen-second display expire to hand the booth to the next guest. The board updates as soon as a show is finished. [The release notes](docs/STATUS.md) and the [verification record](docs/VERIFICATION.md) list what was measured and what is still open.

## Asset and tool credits

Stage pictures and dancers are made for this project. Fonts: Teko and Rajdhani, SIL Open Font License 1.1, see [the font licenses](src/fonts/FONT-LICENSES.txt). The score and bells are synthesized in the game. TypeScript and Playwright are build and test dependencies with their respective package licenses. The [MIT license](LICENSE) covers the project source and original contributions. The [rights and notices inventory](docs/RIGHTS.md) lists the assets, tools and notices.

## Stage artwork and offline packaging

The 0.5.0 build includes [seven pictures](src/plates) for the winged mask, programme seal, the dancer in three states, the side drapes and the arena back cloth. They follow the [art direction brief](docs/ART-DIRECTION.md). Reduce decoration switches the stage to its simpler drawings. A slow or damaged set leaves those drawings in place for the entire turn. The game can change sets in the lobby only.

The build checks the names and sizes in [the plate manifest](src/dance/plates.ts) and packs the stage pictures and dancers made for this project. See [the rights and notices inventory](docs/RIGHTS.md).

Run `npm run package` to build the offline ZIP in `private/`. Extract the archive to a clean directory, then run `node scripts/check-stage.mjs <extracted-folder>` from the source checkout with that directory substituted. The check verifies hashes and serves only the local package. The earlier film and results remain evidence for their named build.
