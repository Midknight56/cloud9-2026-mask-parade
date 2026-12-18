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