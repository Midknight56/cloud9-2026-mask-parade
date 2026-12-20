import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, lstat, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { plates } from '../src/dance/plates.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = resolve(root, 'dist');
if (!dist.startsWith(resolve(root) + sep) || dirname(dist) !== resolve(root)) throw new Error('Unexpected build output folder');
const { version } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const sourceVersion = await readFile(join(root, 'src', 'version.ts'), 'utf8');
if (!sourceVersion.includes("'" + version + "'")) throw new Error('App and package versions differ');
const staticFiles = {
  'src/art/arena-b.jpg': 'arena-b.jpg',
  'src/art/mask-b.png': 'mask-b.png',
  'src/art/fx-streaks.jpg': 'fx-streaks.jpg',
  'src/art/fx-gold-bokeh.jpg': 'fx-gold-bokeh.jpg',
  'src/art/fx-lantern-diamond.jpg': 'fx-lantern-diamond.jpg',
  'src/art/fx-lantern-hex.jpg': 'fx-lantern-hex.jpg',
  'index.html': 'index.html',
  'playbill.html': 'playbill.html',
  'booth.json': 'booth.json',
  'src/style.css': 'style.css',
  'src/favicon.png': 'favicon.png',
  'src/art/arena-bg.jpg': 'arena-bg.jpg',
  'src/art/arena-stage.jpg': 'arena-stage.jpg',
  'src/fonts/FONT-LICENSES.txt': 'fonts/FONT-LICENSES.txt',
  'src/fonts/Teko-500.woff2': 'fonts/Teko-500.woff2',
  'src/fonts/Teko-600.woff2': 'fonts/Teko-600.woff2',
  'src/fonts/Teko-700.woff2': 'fonts/Teko-700.woff2',
  'src/fonts/Rajdhani-500.woff2': 'fonts/Rajdhani-500.woff2',
  'src/fonts/Rajdhani-600.woff2': 'fonts/Rajdhani-600.woff2',
  'src/fonts/Rajdhani-700.woff2': 'fonts/Rajdhani-700.woff2',
  'scripts/serve.mjs': 'serve.mjs',
  'scripts/OFFLINE.txt': 'README.txt',
  LICENSE: 'LICENSE',
};
const pathFrom = (base, file) => relative(base, join(file.parentPath, file.name)).replaceAll(sep, '/');
const sourceRoot = join(root, 'src');
const artRoot = join(sourceRoot, 'plates');
const artDir = await lstat(artRoot).catch(cause => {
  if (cause.code !== 'ENOENT') throw cause;
});
if (artDir) {
  if (!artDir.isDirectory()) throw new Error('Use a local directory for the stage artwork');
  const actual = await readdir(artRoot);
  if (actual.length !== Object.keys(plates).length) throw new Error('Use one complete seven-part stage set');
  for (const [name, width, height] of Object.values(plates)) {
    const file = join(artRoot, name);
    if (!actual.includes(name) || !(await lstat(file)).isFile()) throw new Error('Check artwork file ' + name);
    const png = await readFile(file);
    if (png.length < 33 || png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
        png.toString('ascii', 12, 16) !== 'IHDR' || png.readUInt32BE(16) !== width || png.readUInt32BE(20) !== height) {
      throw new Error('Check PNG size for ' + name);
    }
    staticFiles['src/plates/' + name] = name;
  }
}
const sources = await readdir(sourceRoot, { recursive: true, withFileTypes: true });
// Match the .ts inputs and JavaScript output configured in tsconfig.json.
const scripts = sources.filter(file => file.isFile() && file.name.endsWith('.ts') && !file.name.endsWith('.d.ts'))
  .map(file => pathFrom(sourceRoot, file).replace(/\.ts$/u, '.js'));
const expectedFiles = new Set(['release.json', ...Object.values(staticFiles), ...scripts]);
const expectedDirectories = new Set();
for (const file of expectedFiles) {
  for (let directory = posix.dirname(file); directory !== '.'; directory = posix.dirname(directory)) {
    expectedDirectories.add(directory);
  }
}

async function inspectOutput() {
  const output = await lstat(dist).catch(error => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  if (!output) return [];
  if (!output.isDirectory()) throw new Error('Expected dist to be a directory');

  const approved = [];
  for (const entry of await readdir(dist, { recursive: true, withFileTypes: true })) {
    const name = pathFrom(dist, entry);
    if (entry.isDirectory() && expectedDirectories.has(name)) continue;
    if (!entry.isFile() || !expectedFiles.has(name)) throw new Error('Unrecognized dist entry: ' + name);
    approved.push(entry);
  }
  return approved;
}

await inspectOutput();
const compilation = spawnSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '--pretty', 'false'], {
  cwd: root, stdio: 'inherit', windowsHide: true,
});
if (compilation.error) throw compilation.error;
if (compilation.status !== 0) process.exit(compilation.status ?? 1);
const playbillScript = join(dist, 'playbill.js');
const compiledPlaybill = await readFile(playbillScript, 'utf8');
const standalonePlaybill = compiledPlaybill.replace(/\nexport \{\};\s*$/u, '\n');
if (standalonePlaybill === compiledPlaybill) throw new Error('Check the standalone playbill script output');
await writeFile(playbillScript, standalonePlaybill);
await mkdir(dist, { recursive: true });
for (const [source, target] of Object.entries(staticFiles)) await cp(join(root, source), join(dist, target));
// A tab can request its icon after going offline or changing focus. Embed this
// small local asset so a display change never depends on a fresh request.
const icon = (await readFile(join(root, 'src/favicon.png'))).toString('base64');
const template = await readFile(join(root, 'index.html'), 'utf8');
const page = template.replace('href="./favicon.png"', `href="data:image/png;base64,${icon}"`);
if (page === template) throw new Error('Check the icon in the page template');
const tagged = page.replace('<html lang="en" data-layout="bleed">', '<html lang="en" data-layout="bleed" data-plates="local">');
if (artDir && tagged === page) throw new Error('Check stage marker in the page template');
await writeFile(join(dist, 'index.html'), artDir ? tagged : page);
const hashes = {};
const shipped = await inspectOutput();
for (const file of shipped.sort((a, b) => a.name.localeCompare(b.name))) {
  const name = pathFrom(dist, file);
  if (name === 'release.json') continue;
  hashes[name] = createHash('sha256').update(await readFile(join(file.parentPath, file.name))).digest('hex');
}
for (const name of expectedFiles) {
  if (name !== 'release.json' && !Object.hasOwn(hashes, name)) throw new Error('Missing release file: ' + name);
}
await writeFile(join(dist, 'release.json'), JSON.stringify({ title: 'Mask Parade', version, files: hashes }, null, 2) + '\n');
console.log(`Mask Parade ${version}: ${Object.keys(hashes).length} files in ${dist}`);
