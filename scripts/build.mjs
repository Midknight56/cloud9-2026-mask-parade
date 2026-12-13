import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, lstat, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = resolve(root, 'dist');
if (!dist.startsWith(resolve(root) + sep) || dirname(dist) !== resolve(root)) throw new Error('Unexpected build output folder');
const { version } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const sourceVersion = await readFile(join(root, 'src', 'version.ts'), 'utf8');
if (!sourceVersion.includes("'" + version + "'")) throw new Error('App and package versions differ');
const staticFiles = {
  'index.html': 'index.html',
  'src/style.css': 'style.css',
  'src/favicon.png': 'favicon.png',
  'scripts/serve.mjs': 'serve.mjs',
  'scripts/OFFLINE.txt': 'README.txt',
  LICENSE: 'LICENSE',
};
const pathFrom = (base, file) => relative(base, join(file.parentPath, file.name)).replaceAll(sep, '/');
const sourceRoot = join(root, 'src');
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
await mkdir(dist, { recursive: true });
for (const [source, target] of Object.entries(staticFiles)) await cp(join(root, source), join(dist, target));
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
