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
  // Preserve texture islands at mid range. At distance the budget requires
  // merging seams, except around the separate face, collar and helmet UVs.
  // Meshoptimizer's Protect (2) leaves ordinary edge collapses available.
  let bottom = Infinity, top = -Infinity
  for (let k = 1; k < xyz.length; k += 3) {
    bottom = Math.min(bottom, xyz[k])
    top = Math.max(top, xyz[k])
  }
  const protect = new Uint8Array(meta.vertices)
  for (let i = 0; i < protect.length; i++)
    if (xyz[i * 3 + 1] >= bottom + 0.8 * (top - bottom)) protect[i] = 2
  for (const [faces, error, far] of [
    [budgets[0], 0.018, false],
    [budgets[1], 0.044, true],
  ]) {
    const [lod, err] = MeshoptSimplifier.simplifyWithAttributes(
      indices,
      xyz,
      3,
      uv,
      2,
      [0.012, 0.012],
      far ? protect : null,
      faces * 3,
      error,
      far ? ['Prune', 'Permissive'] : ['Prune'],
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
