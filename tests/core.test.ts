import assert from 'node:assert/strict';
import test from 'node:test';
import { alias, boardKey, isOperatorStage, localDay, rankEntries } from '../src/booth/store.ts';
import { PERFORMER_SCALE, stageFrame } from '../src/dance/art.ts';
import { ACTS, makeDance, makePerformance, replayPerformance } from '../src/dance/paths.ts';
import { MIN_SEPARATION, SILHOUETTE_RADIUS } from '../src/dance/stage.ts';
import { minimumViewportWidth, validateCueIndependence, validateGeometry } from '../src/dance/validate.ts';
import { RANKED, sceneAt, Show } from '../src/play/phases.ts';
import { scoreDance, tally } from '../src/play/score.ts';
import { maskLabels } from '../src/screens.ts';
import { VERSION } from '../src/version.ts';

const launch = (draw = () => 0) => new Show(makePerformance('', draw), 'ranked', 1000, 'controlled', '2026-12-13');
const startOfAnswer = (index: number) => 8000 + index * 9000;

test('larger performer artwork stays inside its audited silhouette', () => {
  assert.ok(PERFORMER_SCALE * 76 / 2 <= SILHOUETTE_RADIUS);
  assert.ok(PERFORMER_SCALE * 86 / 2 <= SILHOUETTE_RADIUS + 4);
});

test('all ranked variants preserve cast separation, placement, reach and continuous speed', () => {
  const geometry = validateGeometry();
  assert.equal(geometry.variants, 1232);
  assert.equal(geometry.nearPasses, geometry.variants);
  assert.ok(geometry.minimumGap > MIN_SEPARATION);
  assert.ok(geometry.minimumClearance > 0);
  assert.ok(geometry.maximumSpeed < 3500);
  assert.ok(minimumViewportWidth() < 362);
  console.log(JSON.stringify(geometry));
});

test('cue-only advantage is zero in every cue, offset, motif and round', () => {
  const audit = validateCueIndependence();
  assert.equal(audit.combinations, 2208);
  assert.equal(audit.blindPoints, audit.baseline);
  assert.ok(Math.abs(audit.baseline - 343 - 1 / 3) < 1e-9);
});

test('masked draw inputs and labels contain no information about target assignments', () => {
  for (const [act] of ACTS.entries()) {
    const a = makeDance(act, { motif: 5, shift: 1, offset: 1, cue: 0 });
    const b = makeDance(act, { motif: 5, shift: 1, offset: 1, cue: 1 });
    assert.notDeepEqual(a.answer, b.answer);
    assert.notDeepEqual(stageFrame(a, 'cue', .5), stageFrame(b, 'cue', .5));
    for (let sample = 0; sample <= 16; sample++) {
      assert.deepEqual(stageFrame(a, 'track', sample / 16), stageFrame(b, 'track', sample / 16));
      assert.deepEqual(stageFrame(a, 'answer', sample / 16), stageFrame(b, 'answer', sample / 16));
    }
    assert.deepEqual(maskLabels(a), maskLabels(b));
  }
});

test('replaying a run recovers all frame positions and the prior choreography cannot repeat', () => {
  const first = makePerformance('', () => 0);
  const second = makePerformance(first.motifs, () => 0);
  const replay = replayPerformance(second.seed);
  assert.notEqual(first.motifs, second.motifs);
  assert.deepEqual(first.dances.map(dance => dance.answer), second.dances.map(dance => dance.answer));
  assert.deepEqual(second.dances.map(dance => stageFrame(dance, 'track', .62)),
    replay.dances.map(dance => stageFrame(dance, 'track', .62)));
  assert.throws(() => replayPerformance('x'.repeat(24)));
  assert.throws(() => replayPerformance('f'.repeat(24)));
});

test('ranked intervals advance before taking fresh input at a boundary', () => {
  assert.equal(sceneAt(1999.99, RANKED).phase, 'curtain');
  assert.equal(sceneAt(2000, RANKED).phase, 'cue');
  assert.equal(sceneAt(3500, RANKED).phase, 'track');
  assert.equal(sceneAt(7000, RANKED).phase, 'answer');
  assert.equal(sceneAt(10000, RANKED).phase, 'reveal');
  assert.equal(sceneAt(55999, RANKED).phase, 'reveal');
  assert.equal(sceneAt(56000, RANKED).phase, 'results');
  assert.equal(sceneAt(71000, RANKED).phase, 'expired');
  const show = launch();
  assert.equal(show.toggle(1, '0-answer', 7999.999), 'ignored');
  assert.equal(show.toggle(1, '0-answer', 8000), 'picked');
  assert.equal(show.toggle(1, '0-track', 8000), 'ignored');
  assert.equal(show.toggle(1, '0-answer', 11000), 'ignored');
  assert.deepEqual(show.results[0].chosen, [1]);
});

test('staff replay preserves accepted picks and edits at the answer deadline', () => {
  const seed = '0'.repeat(24);
  const show = () => new Show(replayPerformance(seed), 'ranked', 0, 'staff-test', '2026-12-13');
  const assertReplay = (live: Show) => {
    live.advance(56000);
    const replay = show();
    for (const event of live.log) {
      const key = event.act + '-answer';
      if (event.action === 'pick') assert.equal(replay.toggle(event.floor!, key, event.ms), 'picked');
      else if (event.action === 'undo') assert.equal(replay.toggle(event.floor!, key, event.ms), 'removed');
      else if (event.action === 'lock') assert.equal(replay.confirm(key, event.ms), 'locked');
      else replay.advance(event.ms);
    }
    assert.deepEqual(replay.results, live.results);
    assert.deepEqual(replay.summary(), live.summary());
  };

  for (const ms of [6999.9, 7000, 9999.45, 9999.5, 9999.9, 10000]) {
    const live = show();
    const floor = live.performance.dances[0].answer[0];
    const inside = ms >= 7000 && ms < 10000;
    assert.equal(live.toggle(floor, '0-answer', ms), inside ? 'picked' : 'ignored');
    assertReplay(live);
    assert.equal(live.summary().points, inside ? 100 : 0);
    assert.equal(live.log.find(event => event.action === 'pick')?.ms, inside ? Math.floor(ms) : undefined);
  }
  const undo = show();
  const lock = show();
  for (const live of [undo, lock]) {
    const floor = live.performance.dances[0].answer[0];
    assert.equal(live.toggle(floor, '0-answer', 7000), 'picked');
  }
  assert.equal(undo.toggle(undo.performance.dances[0].answer[0], '0-answer', 9999.9), 'removed');
  assert.equal(lock.confirm('0-answer', 9999.9), 'locked');
  assertReplay(undo);
  assertReplay(lock);
  assert.equal(undo.summary().points, 0);
  assert.equal(lock.summary().points, 100);

  const tied = show();
  const floor = tied.performance.dances[0].answer[0];
  assert.equal(tied.toggle(floor, '0-answer', 9999.1), 'picked');
  assert.equal(tied.toggle(floor, '0-answer', 9999.2), 'removed');
  assert.equal(tied.toggle(floor, '0-answer', 9999.3), 'picked');
  assert.equal(tied.confirm('0-answer', 9999.4), 'locked');
  assert.deepEqual(tied.log.map(event => [event.ms, event.action]),
    [[9999, 'pick'], [9999, 'undo'], [9999, 'pick'], [9999, 'lock']]);
  assertReplay(tied);
  assert.equal(tied.summary().points, 100);
});

test('deselection, excess picks, confirmation and multi-phase skips', () => {
  const show = launch();
  assert.equal(show.toggle(1, '0-answer', 8000), 'picked');
  assert.equal(show.toggle(2, '0-answer', 8001), 'over');
  assert.equal(show.toggle(1, '0-answer', 8002), 'removed');
  assert.equal(show.confirm('0-answer', 8003), 'ignored');
  assert.equal(show.toggle(2, '0-answer', 8004), 'picked');
  assert.equal(show.confirm('0-answer', 8005), 'locked');
  assert.equal(show.scene.phase, 'answer');
  assert.equal(show.toggle(2, '0-answer', 8006), 'ignored');
  show.advance(57000);
  assert.equal(show.results.length, 6);
  assert.ok(show.summary().supplied && show.canRank);
  assert.deepEqual(show.results[0].chosen, [2]);
  assert.equal(show.chosen.size, 0);
});

test('zero, mixed 700 and perfect 1000 plays preserve base points', () => {
  const play = (recipe: number[]) => {
    const show = launch();
    for (const [index, correct] of recipe.entries()) {
      const answer = show.performance.dances[index].answer;
      for (const mark of answer.slice(0, correct)) show.toggle(mark, `${index}-answer`, startOfAnswer(index));
    }
    show.advance(57000);
    return show;
  };
  const zero = play([0, 0, 0, 0, 0, 0]);
  assert.equal(zero.summary().points, 0);
  assert.equal(zero.canRank, false);
  assert.equal(play([1, 0, 1, 2, 2, 1]).summary().points, 700);
  const best = play([1, 1, 2, 2, 2, 2]);
  assert.deepEqual(best.summary(), { hits: 10, available: 10, perfect: 6, supplied: true, points: 1000, bonus: 300, total: 1300, answerMs: 0 });
  assert.equal(tally([scoreDance([1, 1, 4], [1, 5])]).points, 100);
});

test('perfect dances earn a speed bonus based on answer time', () => {
  const correct = [1, 2];
  assert.equal(scoreDance(correct, correct, 0).bonus, 50);
  assert.equal(scoreDance(correct, correct, 1500).bonus, 25);
  assert.equal(scoreDance(correct, correct, 2999).bonus, 0);
  assert.equal(scoreDance(correct, correct, 3000).bonus, 0);
  assert.equal(scoreDance([1, 3], correct, 0).bonus, 0);
});

test('Show measures the last answer event and uses the full window when no mask is chosen', () => {
  const fast = launch();
  const fastFloor = fast.performance.dances[0].answer[0];
  assert.equal(fast.toggle(fastFloor, '0-answer', 8000), 'picked');
  assert.equal(fast.confirm('0-answer', 8300), 'locked');
  fast.advance(11000);
  assert.equal(fast.results[0].answerMs, 300);
  assert.equal(fast.results[0].bonus, 45);

  const edited = launch();
  const editedFloor = edited.performance.dances[0].answer[0];
  assert.equal(edited.toggle(editedFloor, '0-answer', 8000), 'picked');
  assert.equal(edited.toggle(editedFloor, '0-answer', 9000), 'removed');
  assert.equal(edited.toggle(editedFloor, '0-answer', 9000), 'picked');
  edited.advance(11000);
  assert.equal(edited.results[0].answerMs, 1000);
  assert.equal(edited.results[0].bonus, 33);

  const empty = launch();
  empty.advance(11000);
  assert.equal(empty.results[0].answerMs, 3000);
  assert.equal(empty.results[0].bonus, 0);

  const emptied = launch();
  const emptiedFloor = emptied.performance.dances[0].answer[0];
  assert.equal(emptied.toggle(emptiedFloor, '0-answer', 8000), 'picked');
  assert.equal(emptied.toggle(emptiedFloor, '0-answer', 8200), 'removed');
  emptied.advance(11000);
  assert.equal(emptied.results[0].answerMs, 3000);

  const practice = new Show(makePerformance('', () => 0), 'practice', 0, 'practice', '2026-12-13');
  const practiceFloor = practice.performance.dances[0].answer[0];
  assert.equal(practice.toggle(practiceFloor, '0-answer', 10000), 'picked');
  practice.advance(15200);
  assert.equal(practice.results[0].answerMs, 0);
  assert.equal(practice.results[0].bonus, 50);
});

test('six perfect zero time dances add 300 bonus points to the total', () => {
  const show = launch();
  const results = show.performance.dances.map(dance => scoreDance(dance.answer, dance.answer, 0));
  const summary = tally(results);
  const basePoints = results.reduce((sum, result) => sum + result.hits * 100, 0);
  assert.equal(summary.points, basePoints);
  assert.equal(summary.bonus, 300);
  assert.equal(summary.total, basePoints + 300);
  assert.equal(summary.total, 1300);
  assert.equal(summary.answerMs, 0);
});

test('interruption voids ranking, resumes at the same instant and abandons at ten seconds', () => {
  const show = launch();
  show.advance(8000);
  show.interrupt(10000);
  show.advance(9500);
  assert.equal(show.toggle(1, '0-answer', 9501), 'ignored');
  assert.equal(show.resume(10000, 16000), true);
  assert.equal(show.scene.elapsed, 0);
  assert.equal(show.mode, 'practice');
  assert.equal(show.toggle(1, '0-answer', 10001), 'picked');
  show.interrupt(20000);
  assert.equal(show.abandoned(29999), false);
  assert.equal(show.abandoned(30000), true);
  assert.equal(show.resume(31000, 30000), false);
  assert.equal(show.canRank, false);
});

test('a slow picture holds the show, and the show keeps its rank', () => {
  const show = launch();
  const start = show.anchor;
  show.advance(start + 3400);
  // The next picture comes 900 ms later. It moves the show by a quarter second at most.
  show.hold(start + 4300, start + 3400);
  assert.equal(show.advance(start + 4300).elapsed, sceneAt(3650, RANKED).elapsed);
  assert.equal(show.elapsed, 3650);
  // A picture in good time moves the show by its own length.
  show.hold(start + 4316, start + 4300);
  show.advance(start + 4316);
  assert.equal(show.elapsed, 3666);
  assert.equal(show.mode, 'ranked');
  assert.equal(show.interruptionAt, null);
});

test('the playbill keeps the first cause of a lost rank, with no change to the active clock', () => {
  const turn = launch();
  turn.interrupt(5000, 'The play window lost focus.');
  assert.equal(turn.resume(6000, 6000), true);
  turn.interrupt(6200, 'You paused the show.');
  assert.equal(turn.resume(7000, 6900), true);
  assert.equal(turn.timing, RANKED);
  assert.equal(turn.resultNote, 'Unranked. The play window lost focus.');
  assert.equal(turn.canRank, false);
  for (const mode of ['temporary', 'practice'] as const) {
    const guest = new Show(turn.performance, mode, 0, 'other', turn.day);
    guest.interrupt(1000);
    assert.equal(guest.resultNote, mode === 'temporary'
      ? 'Temporary result. The daily board is unavailable.' : 'Unranked practice.');
  }
  const outage = launch();
  outage.loseStorage();
  outage.interrupt(1000);
  assert.equal(outage.resultNote, 'Temporary result. The daily board is unavailable.');
  assert.equal(launch().resultNote, 'No masks chosen. No daily place.');
});

test('a lease outage after the last dance preserves the saved ranking and date', () => {
  const show = launch();
  assert.equal(show.toggle(1, '0-answer', 8000), 'picked');
  for (const [elapsed, phase] of [[56000, 'results'], [70999, 'results'], [71000, 'expired']] as const) {
    show.advance(show.anchor + elapsed);
    assert.equal(show.scene.phase, phase);
    assert.equal(show.canRank, true);
    show.loseStorage();
    assert.equal(show.canRank, true);
    assert.equal(show.mode, 'ranked');
  }
});

test('only an explicit operator stage can request a board clear', () => {
  assert.equal(isOperatorStage('?operator=1'), true);
  for (const query of ['', '?operator', '?operator=0', '?operator=true', '?operator=01',
    '?operator=1&operator=0', '?operator=1&operator=1', '?marquee&operator=1']) {
    assert.equal(isOperatorStage(query), false, query);
  }
});

test('one daily board combines seeds and gives ties a shared place', () => {
  const day = localDay(new Date(2026, 11, 13, 23, 59));
  const key = boardKey(day);
  assert.equal(key, 'mask-parade/' + VERSION + '/parade-01/2026-12-13');
  const result = rankEntries([
    { key: 'b', board: key, day, finish: 2, alias: alias('cafecafe'), hits: 8, perfect: 3, points: 800 },
    { key: 'a', board: key, day, finish: 1, alias: alias('deadbeef'), hits: 8, perfect: 3, points: 800 },
    { key: 'c', board: key, day, finish: 0, alias: alias('86753090'), hits: 1, perfect: 1, points: 100 },
  ]);
  assert.deepEqual(result.map(({ key: run, rank }) => [run, rank]), [['a', 1], ['b', 1], ['c', 3]]);
});

test('ranking uses answer time after points and shares places only when both tie', () => {
  const entry = (key: string, points: number, answerMs: number | undefined, finish: number) => ({
    key, board: 'board', day: '2026-12-13', finish, alias: key, points, hits: 0, perfect: 0,
    ...(answerMs === undefined ? {} : { answerMs }), bonus: 0,
  });
  const ranked = rankEntries([
    entry('slow-high-score', 1001, 5000, 0),
    entry('slower', 1000, 2000, 2),
    entry('tie-later', 1000, 1000, 3),
    entry('tie-earlier', 1000, 1000, 1),
    entry('legacy', 1000, undefined, 0),
  ]);
  assert.deepEqual(ranked.map(({ key, rank }) => [key, rank]), [
    ['slow-high-score', 1], ['tie-earlier', 2], ['tie-later', 2], ['slower', 4], ['legacy', 5],
  ]);
});
test('labeled random and perfect scoring controls', () => {
  let state = 0x9e3779b9;
  const draw = (limit: number) => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) % limit;
  };
  const turns = 2500;
  let sum = 0;
  let square = 0;
  for (let i = 0; i < turns; i++) {
    const { dances } = makePerformance('', draw);
    const scores = dances.map(dance => {
      const choices = [...dance.floorNumbers];
      for (let slot = 0; slot < dance.act.lightCount; slot++) {
        const swap = slot + draw(choices.length - slot);
        [choices[slot], choices[swap]] = [choices[swap], choices[slot]];
      }
      return scoreDance(choices.slice(0, dance.act.lightCount), dance.answer);
    });
    assert.equal(tally(dances.map(dance => scoreDance(dance.answer, dance.answer))).points, 1000);
    const points = tally(scores).points;
    sum += points;
    square += points ** 2;
  }
  const mean = sum / turns;
  const standardError = Math.sqrt((square / turns - mean ** 2) / turns);
  assert.ok(Math.abs(mean - (343 + 1 / 3)) < standardError * 4);
  console.log(JSON.stringify({ simulatedRandomTurns: turns, mean, standardError, perfectReference: 1000 }));
});

test('every mirrored and normal dance numbers a shared column from top to bottom', () => {
  for (const [index] of ACTS.entries()) for (const motif of [0, 1]) {
    const dance = makeDance(index, { motif, shift: 1, offset: 0, cue: 0 });
    const ordered = dance.marks.map((point, slot) => ({ ...point, number: dance.floorNumbers[slot] }))
      .sort((a, b) => a.number - b.number);
    for (let i = 1; i < ordered.length; i++) {
      const left = ordered[i - 1], right = ordered[i];
      if (Math.abs(right.x - left.x) < .000001) assert.ok(left.y < right.y);
      else assert.ok(left.x < right.x);
    }
  }
});

test('the reveal follows the two actual paths in lantern order', () => {
  for (const [act] of ACTS.entries()) {
    const dance = makeDance(act, { motif: 3, shift: 1, offset: 1, cue: 0 });
    const frame = stageFrame(dance, 'reveal', .75);
    assert.equal(frame.ribbons.length, dance.targets.length);
    dance.targets.forEach((slot, index) => {
      const samples = frame.ribbons[index];
      assert.equal(samples.length, 70);
      samples.forEach((p, i) => assert.deepEqual(p, dance.position(slot, i / 69)));
      assert.deepEqual(frame.dancers.find(d => d.lantern === index + 1)?.center, samples.at(-1));
    });
    for (const phase of ['track', 'answer'] as const) {
      const guarded = {...dance, get targets(): never { throw Error('hidden light'); }, get answer(): never { throw Error('hidden answer'); }};
      for (const t of [.4,.7,.875,.9375,.99999,1]) assert.deepEqual(stageFrame(guarded, phase, t).ribbons, []);
    }
  }
});
