// Compares the QR encoder's byte capacity at error correction M, versions 1 to 10,
// with the public table at https://www.thonky.com/qr-code-tutorial/character-capacities (read 18 Dec 2026).
// Run: node --experimental-transform-types --disable-warning=ExperimentalWarning scripts/outside-check.mjs
import { qrcodegen } from '../src/booth/qrcodegen.ts';
import { writeFile } from 'node:fs/promises';

const published = { 1: 14, 2: 26, 3: 42, 4: 62, 5: 84, 6: 106, 7: 122, 8: 152, 9: 180, 10: 213 };
const { QrCode, QrSegment } = qrcodegen;
const rows = [];
for (const [version, expected] of Object.entries(published)) {
  const v = Number(version);
  let best = 0;
  for (let n = 1; n <= 400; n++) {
    try {
      QrCode.encodeSegments([QrSegment.makeBytes(new Array(n).fill(0x61))], QrCode.Ecc.MEDIUM, v, v, -1, false);
      best = n;
    } catch { break; }
  }
  rows.push({ version: v, published: expected, ours: best, match: best === expected });
}
const matched = rows.filter(row => row.match).length;
console.log(JSON.stringify({ matched, total: rows.length }));
console.table(rows);
await writeFile(new URL('../docs/outside-check.json', import.meta.url), JSON.stringify({
  source: 'https://www.thonky.com/qr-code-tutorial/character-capacities',
  read: '2026-12-18', what: 'Byte mode capacity at error correction M, QR versions 1 to 10', rows, matched, total: rows.length,
}, null, 2) + '\n');
process.exit(matched === rows.length ? 0 : 1);
