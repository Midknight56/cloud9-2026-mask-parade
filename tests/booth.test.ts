import { liveTarget, loadBoothConfig } from '../src/booth/config.ts';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import {
  canTakeInitials,
  INITIALS_MS,
  initialsOf,
  parseBoothConfig,
  playbillFragment,
  playbillLink,
  qrMatrix,
  QR_QUIET,
  readPlaybill,
  tryPin,
  type BoothConfig,
  type PinState,
  type Playbill,
} from '../src/booth/booth.ts';
import { ACTS } from '../src/dance/paths.ts';

const DEFAULT_CONFIG: BoothConfig = {
  name: 'Cloud9 x JetBrains booth',
  accent: '#c9a24a',
  logo: '',
  best: null,
  site: '',
  pin: '',
};

function card(found: number[] = [1, 1, 2, 0, 0, 0], alias = 'Copper Wren 123', bonus = 45): Playbill {
  const hits = found.reduce((sum, value) => sum + value, 0);
  const perfect = found.filter((value, index) => value === ACTS[index].lightCount).length;
  return {
    day: '2026-12-18', alias, points: hits * 100 + bonus, bonus, hits, perfect,
    answerMs: 9120, found,
  };
}

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

test('booth config parsing is defensive and applies defaults and field rules', () => {
  for (const value of [null, 7, [], {}]) assert.deepEqual(parseBoothConfig(value), DEFAULT_CONFIG);

  assert.equal(parseBoothConfig({ name: 'x'.repeat(41) }).name, 'x'.repeat(40));
  assert.equal(parseBoothConfig({ name: '  Hall  ' }).name, 'Hall');
  assert.equal(parseBoothConfig({ accent: 'red' }).accent, DEFAULT_CONFIG.accent);
  for (const logo of ['../x.png', 'a//b.png', '/abs.png', 'C:\\x.png', 'http://a/b.png']) {
    assert.equal(parseBoothConfig({ logo }).logo, '');
  }
  assert.equal(parseBoothConfig({ logo: 'img/mark.png' }).logo, 'img/mark.png');
  // A perfect run gives 1,300 points, so that is the highest score to beat.
  for (const best of [-1, 1301, 1.5, '5']) assert.equal(parseBoothConfig({ best }).best, null);
  assert.equal(parseBoothConfig({ best: 0 }).best, 0);
  for (const best of [900, 901, 1300]) assert.equal(parseBoothConfig({ best }).best, best);
  assert.equal(parseBoothConfig({ site: 'ftp://x' }).site, '');
  assert.equal(parseBoothConfig({ site: 'https://a.example/play/?x=1#y' }).site, 'https://a.example/play');
  for (const pin of ['123', '12345', 1234, '12a4']) assert.equal(parseBoothConfig({ pin }).pin, '');
  assert.equal(parseBoothConfig({ pin: '0420' }).pin, '0420');
});

test('PIN attempts handle misses, lock expiry, no PIN, and immutable input state', () => {
  const config = parseBoothConfig({ pin: '0420' });
  const initial: PinState = { misses: 0, lockedUntil: 0 };
  const first = tryPin('0000', config, initial, 100);
  assert.deepEqual(first, { ok: false, why: 'wrong', state: { misses: 1, lockedUntil: 0 } });
  const second = tryPin('0000', config, first.state, 200);
  assert.equal(second.state.misses, 2);
  const accepted = tryPin('0420', config, second.state, 300);
  assert.deepEqual(accepted, { ok: true, why: 'ok', state: { misses: 0, lockedUntil: 0 } });

  const before = { misses: 2, lockedUntil: 0 };
  const locked = tryPin('0000', config, before, 1000);
  assert.deepEqual(locked, { ok: false, why: 'wrong', state: { misses: 0, lockedUntil: 46000 } });
  assert.deepEqual(before, { misses: 2, lockedUntil: 0 });
  assert.deepEqual(tryPin('0420', config, locked.state, 45999), {
    ok: false, why: 'locked', state: { misses: 0, lockedUntil: 46000 },
  });
  assert.deepEqual(tryPin('0420', config, locked.state, 46000), {
    ok: true, why: 'ok', state: { misses: 0, lockedUntil: 0 },
  });
  assert.deepEqual(tryPin(null, config, initial, 1), {
    ok: false, why: 'wrong', state: { misses: 1, lockedUntil: 0 },
  });
  assert.deepEqual(tryPin('0420', parseBoothConfig({}), initial, 1), {
    ok: false, why: 'no-pin', state: { misses: 0, lockedUntil: 0 },
  });
});

test('playbill fragments round trip 200 seeded valid cards', () => {
  const random = seeded(0x5eed1234);
  for (let index = 0; index < 200; index++) {
    const found = ACTS.map(act => Math.floor(random() * (act.lightCount + 1)));
    const perfect = found.filter((value, act) => value === ACTS[act].lightCount).length;
    const hits = found.reduce((sum, value) => sum + value, 0);
    const bonus = Math.floor(random() * (Math.min(300, 50 * perfect) + 1));
    const generated: Playbill = {
      day: '2026-12-18', alias: `Guest ${String(index).padStart(3, '0')}`,
      points: hits * 100 + bonus, bonus, hits, perfect,
      answerMs: Math.floor(random() * 18001), found,
    };
    assert.deepEqual(readPlaybill(playbillFragment(generated)), generated);
  }
});

test('playbill fragments reject invalid versions, shape, numbers, and card rules', () => {
  const fragment = playbillFragment(card());
  const invalid = [
    fragment.replace('ver=1', 'ver=2'),
    fragment.replace(/&ms=\d+/u, ''),
    `${fragment}&extra=1`,
    `${fragment}&ms=9120`,
    fragment.replace(/&pts=\d+/u, '&pts=1'),
    fragment.replace(/&fnd=[^&]+/u, '&fnd=1,1,2,0,0'),
    fragment.replace(/&fnd=[^&]+/u, '&fnd=2,1,2,0,0,0'),
    fragment.replace(/&who=[^&]+/u, '&who=%3C'),
    fragment.replace(/&ms=\d+/u, '&ms=18001'),
    fragment.replace(/&ms=\d+/u, '&ms=01'),
    fragment.replace(/&hit=\d+/u, '&hit=+4'),
    fragment.replace(/&pts=\d+/u, '&pts=551').replace(/&bon=\d+/u, '&bon=151'),
  ];
  for (const bad of invalid) assert.equal(readPlaybill(bad), null, bad);
  assert.deepEqual(readPlaybill(`#${fragment}`), card());
  assert.equal(readPlaybill(`${fragment}&pts=1&pts=2`), null);

  assert.throws(() => playbillFragment({ ...card(), day: '2026-02-30' }), RangeError);
  assert.throws(() => playbillFragment({ ...card(), alias: '' }), RangeError);
  assert.throws(() => playbillFragment({ ...card(), alias: 'A'.repeat(25) }), RangeError);
  assert.throws(() => playbillFragment({ ...card(), alias: 'A\nB' }), RangeError);
  assert.throws(() => playbillFragment({ ...card(), bonus: 151, points: 551 }), RangeError);
  assert.throws(() => playbillFragment({ ...card(), answerMs: 18001 }), RangeError);
  const sparseFound = [1, 1, 2, 0, 0, 0];
  delete sparseFound[3];
  assert.throws(() => playbillFragment({ ...card(), found: sparseFound }), RangeError);
});

test('playbill links use the configured site or origin and stay compact', () => {
  const longAlias = card([1, 1, 2, 2, 2, 2], 'A'.repeat(24), 300);
  const originConfig = parseBoothConfig({ site: '' });
  const siteConfig = parseBoothConfig({ site: 'https://booth.example/' });
  assert.equal(playbillLink(originConfig, 'https://local.example', card()),
    `https://local.example/playbill.html#${playbillFragment(card())}`);
  assert.equal(playbillLink(siteConfig, 'https://local.example', card()),
    `https://booth.example/playbill.html#${playbillFragment(card())}`);
  assert.ok(playbillLink(siteConfig, 'https://local.example', longAlias).length <= 170);
});

test('QR matrices are square, deterministic, borderless, and within version 10', () => {
  const link = playbillLink(parseBoothConfig({ site: 'https://booth.example' }), 'https://local.example',
    card([1, 1, 2, 2, 2, 2], 'A'.repeat(24), 300));
  const matrix = qrMatrix(link);
  assert.ok(matrix.length <= 57);
  assert.ok(matrix.every(row => row.length === matrix.length));
  assert.equal(matrix[0][0], true);
  assert.equal(matrix[0][matrix.length - 1], true);
  assert.equal(matrix[matrix.length - 1][0], true);
  assert.deepEqual(qrMatrix(link), matrix);
  assert.equal(INITIALS_MS, 10000);
  assert.equal(QR_QUIET, 4);
});

test('QR matrices decode to six different playbill links when OpenCV is available', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'mask-parade-qr-'));
  const script = resolve('tests/qr_decode_check.py');
  const skipped = { count: 0 };
  try {
    const links = Array.from({ length: 5 }, (_, index) => {
      const generated = card([1, 1, 2, 0, 0, 0], `Guest ${index}`, 45);
      return playbillLink(parseBoothConfig({ site: 'https://booth.example' }), 'https://local.example', generated);
    });
    // A live booth matrix whose finder patterns were missed at ten pixels per module.
    links.push('http://127.0.0.1:4189/playbill.html#ver=1&day=2026-12-19&who=Ivory%20Lark%20697&pts=1294&bon=294&hit=10&prf=6&ms=6&fnd=1,1,2,2,2,2');
    for (const [index, text] of links.entries()) {
      const matrix = qrMatrix(text);
      const matrixPath = join(tempDir, `matrix-${index}.txt`);
      writeFileSync(matrixPath, matrix.map(row => row.map(dark => dark ? '1' : '0').join('')).join('\n'));
      const output = execFileSync('python', ['-I', script, matrixPath, text], { encoding: 'utf8' }).trim();
      if (output.startsWith('SKIP no cv2')) skipped.count++;
      else assert.equal(output, 'OK');
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
  console.log(`QR decode checks: ${6 - skipped.count} passed, ${skipped.count} skipped`);
});

test('initials are limited to three ASCII letters and eligibility is top ten only', () => {
  assert.equal(initialsOf('Copper Wren 123'), 'COP');
  assert.equal(initialsOf('éß-abc XYZ'), 'SSA');
  assert.equal(initialsOf('123 !?'), '');
  for (let rank = 1; rank <= 10; rank++) assert.equal(canTakeInitials(rank), true);
  for (const rank of [0, 11, -1, 1.5]) assert.equal(canTakeInitials(rank), false);
});
test('aliases outside plain letters, digits and spaces are refused so the QR code stays small', () => {
  const card = { day: '2026-12-18', alias: 'Copper Wren 123', points: 100, bonus: 0, hits: 1, perfect: 1, answerMs: 9000, found: [1, 0, 0, 0, 0, 0] };
  assert.equal(readPlaybill(playbillFragment(card))?.alias, 'Copper Wren 123');
  for (const alias of ['\u{1F426}'.repeat(24), 'A'.repeat(25), '', 'a<b', 'Wren\n1']) {
    assert.throws(() => playbillFragment({ ...card, alias }), RangeError);
  }
  assert.equal(parseBoothConfig({ name: '   ' }).name, 'Cloud9 x JetBrains booth');
});

test('local settings load offline and survive a bad refresh', async t => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'onLine');
  Object.defineProperty(navigator, 'onLine', {configurable: true, value: false});
  t.after(() => {
    if (original) Object.defineProperty(navigator, 'onLine', original);
    else Reflect.deleteProperty(navigator, 'onLine');
  });
  const config = {name:'Balcony', pin:'1279', accent:'#cca011', best:812, site:'https://example.org', logo:'stage.png'};
  const changed = {...config, best:900};
  const reads = [null, Response.json(config), new Response('', {status:503}), new Response('{'), null, Response.json(changed)];
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    const response = reads.shift();
    if (!response) throw new Error('Local file unavailable');
    return response;
  });
  assert.deepEqual(await loadBoothConfig(), DEFAULT_CONFIG);
  for (let i = 0; i < 4; i++) assert.deepEqual(await loadBoothConfig(), config);
  assert.deepEqual(await loadBoothConfig(), changed);
  assert.equal(fetch.mock.callCount(), 6);
  for (const call of fetch.mock.calls) assert.deepEqual(call.arguments, ['./booth.json', { cache:'no-store' }]);
});

test('daily target respects the booth, absent storage, empty days and zero scores', () => {
  const config = parseBoothConfig({});
  assert.equal(liveTarget(config), '');
  assert.equal(liveTarget(config, null), '', 'an empty board has nothing to beat');
  assert.equal(liveTarget(config, 0), '');
  assert.equal(liveTarget(config, 812), '812');
  assert.equal(liveTarget({...config, best:0}, null), '');
  assert.equal(liveTarget({...config, best:0}, 812), '');
  assert.equal(liveTarget({...config, best:900}, 812), '900');
  assert.equal(liveTarget({...config, best:900}), '900');
});
