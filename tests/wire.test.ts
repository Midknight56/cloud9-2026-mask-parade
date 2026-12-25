import assert from 'node:assert/strict';
import test from 'node:test';
import { loadBoothConfig } from '../src/booth/config.ts';
import { isValidInitials } from '../src/booth/store.ts';

const DEFAULT_CONFIG = {
  name: 'Cloud9 x JetBrains booth',
  accent: '#c9a24a',
  logo: '',
  best: null,
  site: '',
  pin: '',
};

async function withFetch(response: () => Promise<Response>, run: () => Promise<void>) {
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    assert.equal(input, './booth.json');
    assert.equal(init?.cache, 'no-store');
    return response();
  };
  try { await run(); }
  finally { globalThis.fetch = original; }
}

test('failed local reads use defaults until the first valid booth, then retain it', async () => {
  const failures = [
    async () => new Response('', {status:404}),
    async () => { throw new TypeError('offline'); },
    async () => new Response('{bad json'),
  ];
  const saved = {...DEFAULT_CONFIG, name:'West stage', pin:'4821'};
  for (const expected of [DEFAULT_CONFIG, saved]) {
    for (const failure of failures) await withFetch(failure, async () => {
      assert.deepEqual(await loadBoothConfig(), expected);
    });
    if (expected === DEFAULT_CONFIG) await withFetch(async () => Response.json(saved), async () => {
      assert.deepEqual(await loadBoothConfig(), saved);
    });
  }
  await withFetch(async () => new Response(JSON.stringify({ name: 'N'.repeat(500) })), async () => {
    assert.equal((await loadBoothConfig()).name, 'N'.repeat(40));
  });
});

test('initials validation accepts one to three letters and rejects other input', () => {
  for (const initials of ['A', 'AB', 'ABC']) assert.equal(isValidInitials(initials), true);
  for (const initials of ['', 'ABCD', 'A1B', 'ab', ' A ', 'É']) assert.equal(isValidInitials(initials), false);
});

test('Enter prevents form submission and activates only outside repeat and composition', async () => {
  const { onEnter } = await import('../src/screens.ts');
  let presses = 0;
  const input = new EventTarget();
  input.addEventListener('keydown', event => onEnter(event as KeyboardEvent, () => presses++));
  const press = (key: string, extra = {}) => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key, repeat: false, isComposing: false, ...extra });
    input.dispatchEvent(event);
    return event;
  };

  const other = press('a');
  const enter = press('Enter');
  const repeated = press('Enter', { repeat: true });
  const composing = press('Enter', { isComposing: true });
  // Safari marks the Enter that ends a typed Japanese word with key code 229 only.
  const ending = press('Enter', { keyCode: 229 });
  assert.equal(other.defaultPrevented, false);
  assert.equal(enter.defaultPrevented, true);
  assert.equal(repeated.defaultPrevented, true);
  assert.equal(composing.defaultPrevented, true);
  assert.equal(ending.defaultPrevented, true);
  assert.equal(presses, 1);
});

test('score to beat is hidden when none is set or the best is zero', async () => {
  const { liveTarget, setBoothBest } = await import('../src/booth/config.ts');
  const nodes: Record<string, { textContent: string }> = { 'booth-best': { textContent: 'x' }, 'playbill-best': { textContent: 'x' } };
  (globalThis as unknown as { document: unknown }).document = { getElementById: (id: string) => nodes[id] ?? null };
  const config = { name: 'n', accent: '#c9a24a', logo: '', best: null, site: '', pin: '' };
  setBoothBest(config, 0);
  assert.equal(nodes['booth-best'].textContent, '');
  setBoothBest(config);
  assert.equal(nodes['playbill-best'].textContent, '');
  setBoothBest({ ...config, best: 0 });
  assert.equal(nodes['booth-best'].textContent, '');
  setBoothBest(config, 348);
  assert.equal(nodes['booth-best'].textContent, 'Score to beat 348');
  setBoothBest({ ...config, best: 500 }, 348);
  assert.equal(nodes['playbill-best'].textContent, 'Score to beat 500');
  // The gold box in the show keeps the same rule: an empty board has nothing to beat.
  assert.deepEqual([liveTarget(config, null), liveTarget(config, 0), liveTarget(config), liveTarget({ ...config, best: 0 }, 348)], ['', '', '', '']);
  assert.deepEqual([liveTarget(config, 1286), liveTarget({ ...config, best: 500 }, 348)], ['1,286', '500']);
});

test('Enter in the initials box saves them, as the Save button does', async t => {
  const { Screens } = await import('../src/screens.ts');
  const element = () => Object.assign(new EventTarget(), {
    value: '', disabled: false, hidden: false, textContent: '', dataset: {},
    append: () => undefined, getContext: () => null,
  });
  const nodes = new Map<string, ReturnType<typeof element>>();
  const node = (id: string) => nodes.get(id) ?? nodes.set(id, element()).get(id)!;
  const stubs = {
    document: { getElementById: node, createElement: element, fonts: new EventTarget() },
    window: new EventTarget(),
    ResizeObserver: class { observe() {} },
  };
  for (const [name, value] of Object.entries(stubs)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    });
  }

  const saved: string[] = [];
  new Screens().showInitials(initials => saved.push(initials));
  const input = node('initials-input');
  const type = (value: string) => { input.value = value; input.dispatchEvent(new Event('input')); };
  const press = (key: string, extra = {}) =>
    input.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key, repeat: false, isComposing: false, ...extra }));

  press('Enter');
  type('ab');
  press('a');
  press('Enter', { repeat: true });
  press('Enter', { isComposing: true });
  assert.deepEqual(saved, [], 'an empty box, another key, a held Enter and text composition save nothing');
  press('Enter');
  assert.deepEqual(saved, ['AB']);
  node('initials-save').dispatchEvent(new Event('click'));
  assert.deepEqual(saved, ['AB', 'AB']);
});

test('an older startup response cannot overwrite a newer show refresh', async () => {
  let finish!: (value:Response)=>void;
  const late = new Promise<Response>(resolve=>{ finish=resolve; });
  let first = true;
  await withFetch(async () => {
    if (first) { first=false; return late; }
    return Response.json({name:'New stage'});
  }, async () => {
    const startup = loadBoothConfig();
    assert.equal((await loadBoothConfig()).name,'New stage');
    finish(Response.json({name:'Old stage'}));
    await startup;
  });
  await withFetch(async () => new Response('',{status:503}), async () => {
    assert.equal((await loadBoothConfig()).name,'New stage');
  });
});
