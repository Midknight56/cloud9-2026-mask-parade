// Reproducible stored ZIP using only the verified public files and built-in Node APIs.
import { crc32 } from 'node:zlib';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, lstat, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const manifest = await readFile('dist/release.json');
const {version, files} = JSON.parse(manifest);
const sha = data => createHash('sha256').update(data).digest('hex');
assert.match(version,/^\d+\.\d+\.\d+$/);
const arenaFiles = [
  'arena-bg.jpg',
  'arena-stage.jpg',
  'arena-b.jpg', 'mask-b.png', 'fx-streaks.jpg', 'fx-gold-bokeh.jpg', 'fx-lantern-diamond.jpg', 'fx-lantern-hex.jpg',
  'fonts/FONT-LICENSES.txt',
  'fonts/Teko-500.woff2', 'fonts/Teko-600.woff2', 'fonts/Teko-700.woff2',
  'fonts/Rajdhani-500.woff2', 'fonts/Rajdhani-600.woff2', 'fonts/Rajdhani-700.woff2',
];
for (const name of arenaFiles) assert.ok(Object.hasOwn(files, name), `Missing arena asset: ${name}`);
const members = Object.keys(files).concat('release.json').sort();
const dir = await readdir('dist',{recursive:true,withFileTypes:true});
assert.equal(dir.some(e=>e.isSymbolicLink()),false);
assert.equal(dir.filter(e=>e.isFile()).length,members.length);

const short = n => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
const long = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const local = [], directory = [];
let offset = 0;
for (const name of members) {
  assert.match(name,/^[\w.-]+(?:\/[\w.-]+)*$/);
  assert(!name.split('/').some(v=>v==='..'||v==='.'));
  const path = join('dist',name);
  assert((await lstat(path)).isFile());
  const data = await readFile(path);
  if (name !== 'release.json') assert.equal(sha(data),files[name],name);
  const label=Buffer.from(name);
  // Stored members, UTF-8 flag and the fixed DOS timestamp 1980-01-01.
  const header=Buffer.concat([short(20),short(0x800),short(0),short(0),short(33),
    long(crc32(data)),long(data.length),long(data.length),short(label.length),short(0)]);
  const entry=Buffer.concat([long(0x04034b50),header,label]);
  directory.push(Buffer.concat([long(0x02014b50),short(20),header,short(0),short(0),short(0),long(0),long(offset),label]));
  local.push(entry,data);
  offset+=entry.length+data.length;
}
const index=Buffer.concat(directory);
const end=Buffer.concat([long(0x06054b50),short(0),short(0),short(members.length),short(members.length),long(index.length),long(offset),short(0)]);
const zip=Buffer.concat([...local,index,end]);
const output='private/mask-parade-'+version+'.zip';
await mkdir('private',{recursive:true});
await writeFile(output,zip);
console.log(output,members.length,'files',zip.length,'bytes',sha(zip));
