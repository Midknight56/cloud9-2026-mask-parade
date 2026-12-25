import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, realpath, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const tempRoot = await realpath(tmpdir());
const copy = await mkdtemp(join(tempRoot, 'mask-parade-package-'));

function build() {
  const child = spawnSync(process.execPath, ['scripts/build.mjs'], {
    cwd: copy, encoding: 'utf8', windowsHide: true,
  });
  if (child.error) throw child.error;
  return child;
}

try {
  for (const name of ['package.json', 'tsconfig.json', 'index.html', 'playbill.html', 'booth.json', 'LICENSE', 'src', 'scripts']) {
    await cp(join(root, name), join(copy, name), { recursive: true });
  }
  await mkdir(join(copy, 'node_modules'));
  await cp(join(root, 'node_modules/typescript'), join(copy, 'node_modules/typescript'), { recursive: true });

  const clean = build();
  assert.equal(clean.status, 0, clean.stderr);
  const manifestPath = join(copy, 'dist/release.json');
  const baseline = await readFile(manifestPath);
  const page = await readFile(join(copy, 'dist/index.html'), 'utf8');
  const playbill = await readFile(join(copy, 'dist/playbill.html'), 'utf8');
  const booth = await readFile(join(copy, 'dist/booth.json'), 'utf8');
  const icon = await readFile(join(copy, 'src/favicon.png'));
  const arenaFiles = [
    'arena-bg.jpg',
    'arena-stage.jpg',
    'arena-b.jpg', 'mask-b.png', 'fx-streaks.jpg', 'fx-gold-bokeh.jpg', 'fx-lantern-diamond.jpg', 'fx-lantern-hex.jpg',
    'fonts/FONT-LICENSES.txt',
    'fonts/Teko-500.woff2', 'fonts/Teko-600.woff2', 'fonts/Teko-700.woff2',
    'fonts/Rajdhani-500.woff2', 'fonts/Rajdhani-600.woff2', 'fonts/Rajdhani-700.woff2',
  ];
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  for (const [name, hash] of Object.entries(manifest.files)) {
    const bytes = await readFile(join(copy, 'dist', name));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, name);
  }
  for (const name of arenaFiles) {
    assert.ok(Object.hasOwn(manifest.files, name), `Missing arena asset in manifest: ${name}`);
    assert.ok((await readFile(join(copy, 'dist', name))).length > 0, `Empty arena asset: ${name}`);
  }
  assert.ok(page.includes('data:image/png;base64,' + icon.toString('base64')));
  assert.equal(page.includes('href="./favicon.png"'), false);
  assert.ok(playbill.includes('src="./playbill.js"'));
  assert.deepEqual(JSON.parse(booth), JSON.parse(await readFile(join(copy, 'booth.json'), 'utf8')));
  const stray = join(copy, 'dist/play/stale-output.js');
  await writeFile(stray, '// Simulated output from an earlier build.\n');

  const rejected = build();
  assert.notEqual(rejected.status, 0);
  assert.match(rejected.stderr, /Unrecognized dist entry: play\/stale-output\.js/u);
  assert.deepEqual(await readFile(manifestPath), baseline);
  assert.match(await readFile(stray, 'utf8'), /Simulated output/u);

  await unlink(stray);
  const rebuilt = build();
  assert.equal(rebuilt.status, 0, rebuilt.stderr);
  assert.deepEqual(await readFile(manifestPath), baseline);
  await unlink(join(copy, 'src/art/fx-lantern-hex.jpg'));
  const incomplete = build();
  assert.notEqual(incomplete.status, 0);
  assert.match(incomplete.stderr, /fx-lantern-hex\.jpg/u);
  console.log('A reused build rejected the stray file and reproduced the clean manifest after removal.');
  console.log('Manifest SHA-256: ' + createHash('sha256').update(baseline).digest('hex'));
} finally {
  const resolvedCopy = await realpath(copy);
  if (dirname(resolvedCopy) !== tempRoot || !basename(resolvedCopy).startsWith('mask-parade-package-')) {
    throw new Error('Unexpected temporary build folder');
  }
  await rm(resolvedCopy, { recursive: true, maxRetries: 10, retryDelay: 200 });   // Windows can hold the folder for a moment
}
