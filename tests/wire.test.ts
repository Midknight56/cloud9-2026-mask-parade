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

test('booth loader parses JSON and returns safe defaults for every load failure', async () => {
  await withFetch(async () => new Response(JSON.stringify({ name: 'West stage', pin: '4821' })), async () => {
    assert.deepEqual(await loadBoothConfig(), { ...DEFAULT_CONFIG, name: 'West stage', pin: '4821' });
  });
  await withFetch(async () => new Response('', { status: 404 }), async () => {
    assert.deepEqual(await loadBoothConfig(), DEFAULT_CONFIG);
  });
  await withFetch(async () => { throw new TypeError('offline'); }, async () => {
    assert.deepEqual(await loadBoothConfig(), DEFAULT_CONFIG);
  });
  await withFetch(async () => new Response('{bad json'), async () => {
    assert.deepEqual(await loadBoothConfig(), DEFAULT_CONFIG);
  });
  await withFetch(async () => new Response(JSON.stringify({ name: 'N'.repeat(500) })), async () => {
    assert.equal((await loadBoothConfig()).name, 'N'.repeat(40));
  });
});

test('initials validation accepts one to three letters and rejects other input', () => {
  for (const initials of ['A', 'AB', 'ABC']) assert.equal(isValidInitials(initials), true);
  for (const initials of ['', 'ABCD', 'A1B', 'ab', ' A ', 'É']) assert.equal(isValidInitials(initials), false);
});
test('score to beat is hidden when none is set or the best is zero', async () => {
  const { setBoothBest } = await import('../src/booth/config.ts');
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
});
