// Page memory in bytes, split in two: what the game keeps, and the code that the browser compiled for itself.
// The browser compiles more of the game during the first hundreds of runs, and how much depends on its version.
// So the total says little about a leak. The game's own data (objects, lists, text, functions) does.
export async function heapByKind(devtools) {
  const parts = [];
  const add = event => parts.push(event.chunk);
  devtools.on('HeapProfiler.addHeapSnapshotChunk', add);
  await devtools.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  devtools.off('HeapProfiler.addHeapSnapshotChunk', add);
  const { snapshot, nodes } = JSON.parse(parts.join(''));
  const { node_fields: fields, node_types: [kinds] } = snapshot.meta;
  const kindAt = fields.indexOf('type');
  const sizeAt = fields.indexOf('self_size');
  const bytes = { gameData: 0, compiledCode: 0 };
  for (let node = 0; node < nodes.length; node += fields.length) {
    const kind = kinds[nodes[node + kindAt]];
    if (kind === 'code') bytes.compiledCode += nodes[node + sizeAt];
    else if (kind !== 'native') bytes.gameData += nodes[node + sizeAt];
  }
  return bytes;
}
