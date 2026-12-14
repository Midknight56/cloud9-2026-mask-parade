# Mask Parade rights and notices

The project's [MIT license](../LICENSE) applies to its source and original assets. The offline ZIP includes the license.

## Original assets

| Asset | Source |
| --- | --- |
| Curtains, lights, stage, performers, masks and lanterns | All are drawn locally by the original [Canvas renderer](../src/dance/art.ts) and [folded visor](../src/dance/visor.ts). The 0.2.0 drawn build contains no external illustration set. |
| Motion and reveal ribbons | The original [choreography](../src/dance/paths.ts) drives motion and [stage artwork](../src/dance/art.ts) draws the paths. |
| Theatre notes, selection sounds and bells | The [Web Audio score](../src/play/sound.ts) synthesizes notes at runtime, including a new original [waltz](../src/play/waltz.ts). The game bundles no sound recordings. |
| Icon, programme, playbill and marquee | The original [icon](../src/favicon.png), [page](../index.html) and [style sheet](../src/style.css). |
| Gallery and film | Local captures of the project plus original caption and verification cards. The film shows generated guest aliases, and its WebStorm card quotes the local inspection result. |

The game uses system fonts through the browser. The runtime requests Georgia, Times New Roman, Trebuchet MS and Verdana with browser fallbacks. The media uses installed Windows typefaces in rendered text. Font files are outside the release bundle. The game uses no external game assets, licensed match data or remote media service.

## Tools and notices

| Tool | Role and notices |
| --- | --- |
| TypeScript 5.9.3 | Build dependency. The installed Apache-2.0 package includes `LICENSE.txt` and `ThirdPartyNoticeText.txt`. |
| Playwright and Playwright Core 1.61.1 | Browser test dependencies. Each installed Apache-2.0 package includes `LICENSE`, `NOTICE` and `ThirdPartyNotices.txt`. |
| Node.js and npm | The toolchain runs the compiler, local server and tests. Node.js is a separate prerequisite for the offline launcher. |
| Chrome and WebStorm 2026.3.1 | Chrome ran the game and tests. WebStorm inspected the source. The [workflow record](../AI_SHOWCASE.md) shows the specific IDE contribution. |
| FFmpeg and Pillow | Local preparation of the film, captions and contact sheet. |

The package lock identifies the build and test dependencies. The offline ZIP contains the built game, its loopback launcher, instructions, manifest and MIT license. Development dependencies, browser binaries and editing tools are separate installs.
