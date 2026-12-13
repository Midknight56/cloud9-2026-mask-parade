import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = resolve(root, 'dist');
if (!dist.startsWith(resolve(root) + sep) || dirname(dist) !== resolve(root)) throw new Error('Unexpected build output folder');
const { version } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const sourceVersion = await readFile(join(root, 'src', 'version.ts'), 'utf8');
if (!sourceVersion.includes("'" + version + "'")) throw new Error('App and package versions differ');
const compilation = spawnSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '--pretty', 'false'], {
  cwd: root, stdio: 'inherit', windowsHide: true,
});
if (compilation.error) throw compilation.error;
if (compilation.status !== 0) process.exit(compilation.status ?? 1);
const files = { 'index.html': 'index.html', 'src/style.css': 'style.css', 'src/favicon.png': 'favicon.png', 'scripts/serve.mjs': 'serve.mjs', 'scripts/OFFLINE.txt': 'README.txt', 'LICENSE': 'LICENSE' };
await mkdir(dist, { recursive: true });
for (const [source, target] of Object.entries(files)) await cp(join(root, source), join(dist, target));
const hashes = {};
const shipped = (await readdir(dist, { recursive: true, withFileTypes: true })).filter(file => file.isFile());
for (const file of shipped.sort((a, b) => a.name.localeCompare(b.name))) {
  const fullPath = join(file.parentPath, file.name);
  const relative = fullPath.slice(dist.length + 1).replaceAll(sep, '/');
  if (relative === 'release.json') continue;
  hashes[relative] = createHash('sha256').update(await readFile(fullPath)).digest('hex');
}
await writeFile(join(dist, 'release.json'), JSON.stringify({ title: 'Mask Parade', version, files: hashes }, null, 2) + '\n');
console.log(`Mask Parade ${version}: ${Object.keys(hashes).length} files in ${dist}`);
