# Outside check

An outside check compares our output with a public record that somebody else wrote.

## 1. QR code capacity, 10 of 10 match

The playbill QR code is made by Project Nayuki's open encoder. The public table at https://www.thonky.com/qr-code-tutorial/character-capacities (read 18 Dec 2026) lists how many bytes fit in a QR code at error correction level M.

`node --experimental-transform-types --disable-warning=ExperimentalWarning scripts/outside-check.mjs` asks the encoder for the longest text that fits in each version from 1 to 10 and compares it with that table. Result: 10 of 10 match. Raw rows are in [outside-check.json](outside-check.json).

| Version | Table | Ours |
| ---: | ---: | ---: |
| 1 | 14 | 14 |
| 2 | 26 | 26 |
| 3 | 42 | 42 |
| 4 | 62 | 62 |
| 5 | 84 | 84 |
| 6 | 106 | 106 |
| 7 | 122 | 122 |
| 8 | 152 | 152 |
| 9 | 180 | 180 |
| 10 | 213 | 213 |

## 2. A second program reads our QR codes

`tests/qr_decode_check.py` draws the matrix as an image and decodes it with OpenCV's QR reader. `npm test` runs it on 5 playbills and the browser flow runs it on the live page. All decoded text equals the link the page built.

## 3. The offline claim

Cloud9's public case study (https://cloud9.gg/case-study/jetbrains-integrations/, read 18 Dec 2026) calls its booth game "offline-capable". The browser flow blocks every request outside the booth address. It records 0 outside requests.

## Not matched, or not checked

The scoring and tie rules are our own design. No public record exists to compare them with. Tests check them against hand worked cases.
