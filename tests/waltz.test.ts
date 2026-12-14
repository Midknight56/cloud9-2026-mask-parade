import assert from 'node:assert/strict';
import test from 'node:test';
import { waltz } from '../src/play/waltz.ts';
import { RANKED, PRACTICE } from '../src/play/phases.ts';

test('six-bar waltz falls fully inside every phase, at either speed', () => {
  for (const timing of [RANKED, PRACTICE]) {
    for (let act = 0; act < 6; act++) {
      let total = 0;
      for (const phase of ['cue', 'track', 'answer', 'reveal'] as const) {
        const duration = timing[phase];
        const clock = { phase, act, elapsed: 0, duration };
        const notes = waltz(clock);
        total += notes.length;
        assert.ok(notes.length > 0);
        assert.ok(notes.every(n => n.at >= 0 && n.at + n.length < duration / 1000));
        assert.deepEqual(waltz({ ...clock, elapsed: duration }), []);
        assert.deepEqual(waltz({ ...clock, elapsed: duration - 1 }), []);
        if (phase === 'track') {
          const lead = notes.filter(n => n.gain === .86);
          assert.deepEqual(lead.map(n => Math.round(n.at * 7000 / duration * 2)), [0, 2, 4, 5, 6, 8, 10, 11, 12]);
          assert.equal(waltz({ ...clock, elapsed: duration * .6 }).length, notes.filter(n => n.at >= duration * .6 / 1000).length);
        }
      }
      assert.equal(total, 27);
    }
  }
});

test('music never reads the cue, selection, costume, or score', () => {
  const clock = { phase: 'track', act: 3, elapsed: 0, duration: 3500 } as const;
  const hidden = { ...clock, targets: [2, 4], chosen: [5], hits: 1 };
  assert.deepEqual(waltz(clock), waltz(hidden));
  for (const phase of ['curtain', 'results', 'expired'] as const) assert.deepEqual(waltz({ ...clock, phase }), []);
});
