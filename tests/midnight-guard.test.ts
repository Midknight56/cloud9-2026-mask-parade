import assert from 'node:assert/strict';
import test from 'node:test';
import { waitOutMidnight } from '../scripts/midnight-guard.mjs';

// The browser tests start their fake clocks at the real time of day. A run that crosses local midnight rolls the
// daily board to a new day in the middle of a show (seen at 11:57 PM: saved results read 0, expected 2).
const at = (h: number, m: number, s = 0, ms = 0) => new Date(2026, 11, 19, h, m, s, ms);
const run = async (now: Date) => {
  const waits: number[] = [];
  const waited = await waitOutMidnight(15, now, async (ms: number) => { waits.push(ms); }, () => {});
  return { waited, waits };
};

test('a run that would cross midnight waits until one minute after it', async () => {
  assert.deepEqual(await run(at(23, 50)), { waited: 11 * 60000, waits: [11 * 60000] });
  assert.deepEqual(await run(at(23, 59, 59, 500)), { waited: 60500, waits: [60500] });
  assert.deepEqual(await run(at(23, 45, 1)), { waited: 14 * 60000 + 59000 + 60000, waits: [14 * 60000 + 59000 + 60000] });
});

test('every other time of day starts at once', async () => {
  for (const now of [at(0, 0, 30), at(0, 10), at(12, 0), at(23, 44, 59), at(23, 44)]) {
    assert.deepEqual(await run(now), { waited: 0, waits: [] }, now.toTimeString());
  }
});
