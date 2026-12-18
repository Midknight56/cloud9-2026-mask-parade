# Task 02: booth logic module (TypeScript, pure functions, Node tests)

Repo: Mask Parade (TypeScript, built with `tsc` to ES modules; tests run with `node --experimental-transform-types`). This task adds ONE new module and its tests. Do not touch `main.ts`, `screens.ts`, `store.ts` or `index.html` (task 03 wires it in).

Read first: `src/booth/store.ts` (`Entry`, `rankEntries`, `localDay`), `src/booth/qrcodegen.ts` (already in the repo: Nayuki's MIT QR encoder, `import { qrcodegen } from './qrcodegen.ts'`; `qrcodegen.QrCode.encodeText(text, qrcodegen.QrCode.Ecc.MEDIUM)` gives an object with `size` and `getModule(x, y)`), `src/dance/paths.ts` (`ACTS`: lantern counts are 1,1,2,2,2,2), `tests/core.test.ts` (test style), `tsconfig.json` (strict). Imports use the `.ts` extension.

## New file: `src/booth/booth.ts`
No DOM, no storage, no network. Export these (all named exports, strict types, no `any`):

1. `interface BoothConfig { name: string; accent: string; logo: string; best: number | null; site: string; pin: string }` and `parseBoothConfig(value: unknown): BoothConfig`. For the parsed `booth.json`; any input, even `null`, a number or an array, gives a clean config. Defaults and rules:
   - `name`: trimmed string up to 40 characters, default `"Cloud9 x JetBrains booth"`.
   - `accent`: matches `^#[0-9a-fA-F]{6}$`, default `"#c9a24a"`.
   - `logo`: only a relative path: letters, digits, `_`, `-`, `.`, `/` only; no `..` part, no `//`, no leading `/` or `\`, no `:`; otherwise `""`.
   - `best`: the "score to beat", an integer from 0 to 900, else `null`. (A game can score up to 600 for lanterns plus 300 speed bonus.)
   - `site`: the public address the QR code opens: starts with `http://` or `https://`, no spaces; strip trailing `/`, any `?query` and `#fragment`; else `""`.
   - `pin`: exactly four digits as a string, else `""` (empty means the staff clear button stays locked).
2. `interface PinState { misses: number; lockedUntil: number }` and `tryPin(typed: unknown, config: BoothConfig, state: PinState, now: number): { ok: boolean; why: 'ok' | 'no-pin' | 'locked' | 'wrong'; state: PinState }`. Rules: empty configured pin gives `no-pin`. While `now < state.lockedUntil` give `locked` and do not count the try. A typed value that is not a string is wrong. A right pin resets the state. Three wrong tries in a row lock for 45000 ms and reset `misses` to 0. Never mutate the input state.
3. `rankBoard(entries: Entry[]): Place[]` is NOT needed: `rankEntries` in `store.ts` already ranks. Do not duplicate it.
4. `interface Playbill { day: string; alias: string; points: number; bonus: number; hits: number; perfect: number; answerMs: number; found: number[] }`. `found` has 6 integers, the lanterns found in each dance, each from 0 to that dance's lantern count (from `ACTS`). `points` is the total shown to the player. Validity rule for a playbill (use in encode and decode): `day` is `YYYY-MM-DD`; `alias` is 1 to 24 characters with no control characters and no `<` or `>`; `hits` equals the sum of `found`; `perfect` is the number of dances where `found[i]` equals the lantern count and is at most 6; `bonus` is an integer from 0 to 300 and at most `50 * perfect`; `points === hits * 100 + bonus`; `answerMs` is an integer from 0 to 18000.
5. `playbillFragment(card: Playbill): string` returns e.g. `ver=1&day=2026-12-18&who=Copper%20Wren%20123&pts=420&bon=45&hit=4&prf=3&ms=9120&fnd=1,1,2,0,0,0` (use `encodeURIComponent` for `who`). Throws `RangeError` for an invalid card.
6. `readPlaybill(fragment: string): Playbill | null` accepts the fragment with or without a leading `#`. Returns `null` on: wrong or missing version, a missing key, a repeated key, an extra key, a non-integer where an integer is needed (no `+`, no spaces, no `1e3`, no leading zeros except `0`), or a failed validity rule.
7. `playbillLink(config: BoothConfig, origin: string, card: Playbill): string` is `(config.site || origin) + '/playbill.html#' + playbillFragment(card)`.
8. `qrMatrix(text: string): boolean[][]` square, true = dark, ECC medium, no quiet border.
9. `initialsOf(text: string): string`: uppercase letters A to Z only, at most 3. `placeEligibleForInitials(places: {rank: number}[], key: string): boolean` is not needed. Instead export `canTakeInitials(rank: number): boolean` that is true for `rank` 1 to 10.
10. `INITIALS_MS = 6000`, `QR_QUIET = 4`.

## Tests first: `tests/booth.test.ts`
Write them FIRST and show them fail (module missing), then pass. Cover at least:
- `parseBoothConfig`: defaults for `null`, `7`, `[]`, `{}`; 41 character name cut to 40; bad accent; logo `../x.png`, `a//b.png`, `/abs.png`, `C:\x.png`, `http://a/b.png` give `""`, `img/mark.png` kept; best `-1`, `901`, `1.5`, `"5"` give `null`, `0` and `900` kept; site `ftp://x` gives `""`, `https://a.example/play/?x=1#y` gives `https://a.example/play`; pin `"123"`, `"12345"`, `1234`, `"12a4"` give `""`, `"0420"` kept.
- `tryPin`: right pin; two wrong then right resets; third wrong locks 45000 ms; right pin during the lock is refused; the lock ends exactly at `lockedUntil`; no pin configured; typed `null`; the input state object is not changed.
- Playbill round trip for 200 random valid cards from a seeded generator; `readPlaybill` returns `null` for each of: version 2, missing `ms`, extra key, repeated key, `pts` not equal to `hit*100+bon`, `bon` over `50*prf`, `fnd` with 5 numbers, `fnd` first value 2 (the first dance has one lantern), alias with `<`, `ms=18001`, `ms=01`, `hit=+4`.
- `playbillLink` uses `site` when set and `origin` otherwise, and its length is at most 170 characters for a 24 character alias.
- `qrMatrix(link)` is square; its size is at most 57 (QR version 10) for a worst case link; the finder pattern corners are dark (module (0,0), (size-1,0), (0,size-1)); the same text gives the same matrix.
- QR decode check with a second program: add `tests/qr_decode_check.py` that reads a text file of the matrix (one row per line, `0` and `1`), draws it with `numpy` at 10 pixels per module with a 4 module white border, decodes with `cv2.QRCodeDetector().detectAndDecode`, and exits 0 only if the text equals the expected argument. If `cv2` or `numpy` cannot be imported it prints `SKIP no cv2` and exits 0. The Node test writes the matrix file to `os.tmpdir()`, runs `python -I tests/qr_decode_check.py <file> <text>` through `execFileSync` for 5 different playbills and counts a `SKIP` as skipped, not passed (print the count).

## Done when
`npm test` passes (all old tests plus the new file) and `npx tsc --noEmit` prints no error. Do not commit. Do not run git. No other file changed except the new ones.
