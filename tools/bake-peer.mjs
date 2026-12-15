// Run from the project root after replacing the operator rig. Only triangle
// indices are included. The client reuses its original weighted vertex buffers.
import { writeFile } from 'node:fs/promises'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { readScan } from './landscape-input.mjs'
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
for (const [name, budgets] of [
  ['falcon', [24500, 4900]],
  ['escort', [17300, 3900]],
]) {
  const [{ xyz, uv, indices }] = await readScan(name + '-rig')
  const chunks = []
  const meta = { vertices: xyz.length / 3, count: indices.length, levels: [] }
  for (const [faces, error] of [
    [budgets[0], 0.018],
    [budgets[1], 0.044],
  ]) {
    const [lod, err] = MeshoptSimplifier.simplifyWithAttributes(
      indices,
      xyz,
      3,
      uv,
      2,
      [0.012, 0.012],
      null,
      faces * 3,
      error,
      ['Prune', 'Permissive'],
    )
    if (!lod.length) throw Error('Empty operator mesh')
    const bytes = MeshoptEncoder.encodeGltfBuffer(
      new Uint8Array(lod.buffer, lod.byteOffset, lod.byteLength),
      lod.length,
      4,
      'TRIANGLES',
    )
    chunks.push(bytes)
    meta.levels.push({ count: lod.length, bytes: bytes.byteLength })
    console.log(name, lod.length / 3, 'triangles', err.toFixed(5), 'error')
  }
  const header = Buffer.from(JSON.stringify(meta))
  const size = Buffer.alloc(4)
  size.writeUInt32LE(header.length)
  await writeFile('assets/' + name + '-peer.bin', Buffer.concat([size, header, ...chunks]))
}
