// Compile the original normalized studio illustrations. This is a local,
// deterministic build with no external models or remote dependencies.
import { writeFile } from 'node:fs/promises'
import * as T from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { cavity } from './prop-art/cavity.mjs'
import { drawing, studies } from './prop-art/compose.mjs'
import { equipment } from '../src/content/equipment.js'
import { archiveMagic, unpackGallery } from '../src/galleryArchive.js'
import assert from 'node:assert/strict'

const ids = equipment.library.filter((d) => d.slot === 'primary' || d.slot === 'sidearm').map((d) => d.id)
assert.deepEqual(ids, Object.keys(studies).map(Number))
const words = [...archiveMagic, ids.length]
const q16 = (v) => Math.min(65535, Math.max(0, Math.round(v * 65535)))
const vector = (a, i) => new T.Vector3().fromBufferAttribute(a, i)

// A small deterministic ambient-occlusion channel in normalized art coordinates.
// Split seams stay split, so edges can receive a distinct highlight in the renderer.
function ambient(meshes) {
  const joined = []
  for (const m of meshes) {
    const g = m.geometry,
      pos = g.getAttribute('position')
    for (let i = 0; i < g.index.count; i++) {
      const v = vector(pos, g.index.getX(i))
      joined.push(v.x, v.y, v.z)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(joined, 3))
  const tree = new MeshBVH(geo)
  const v = new T.Vector3(),
    ray = new T.Ray(),
    norm = new T.Vector3(),
    axis = new T.Vector3(),
    side = new T.Vector3()
  const basis = [new T.Vector3(0, 1, 0), new T.Vector3(1, 0, 0)]
  const visits = process.env.ART_DRAFT ? 5 : 24
  const directions = Array.from({ length: visits }, (_, i) => {
    const radius = Math.sqrt((i + 0.5) / visits)
    return [radius * Math.cos(i * 2.39996), radius * Math.sin(i * 2.39996), Math.sqrt(1 - radius ** 2)]
  })
  for (const m of meshes) {
    const g = m.geometry,
      pos = g.getAttribute('position'),
      normal = g.getAttribute('normal')
    m.ambient = new Uint16Array(pos.count)
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i)
      norm.fromBufferAttribute(normal, i).normalize()
      axis.crossVectors(norm, basis[+(Math.abs(norm.y) > 0.98)]).normalize()
      side.crossVectors(norm, axis).normalize()
      ray.origin.copy(v).addScaledVector(norm, 0.00065)
      let hits = 0
      for (const [a, b, c] of directions) {
        ray.direction.copy(norm).multiplyScalar(c).addScaledVector(axis, a).addScaledVector(side, b)
        const hit = tree.raycastFirst(ray, T.DoubleSide, 0.00004, 0.055)
        if (hit) hits += 1 - Math.sqrt(hit.distance / 0.055)
      }
      m.ambient[i] = q16(Math.max(0.25, 1 - (0.92 * hits) / visits))
    }
  }
  geo.dispose()
}
const surfaces = []
const out = process.env.ART_OUTPUT || 'assets/gallery.bin'
const subset = process.argv.slice(2).map(Number)
const packed = subset.length ? subset : ids
if ((subset.length || process.env.ART_DRAFT || process.env.ART_FAST) && !process.env.ART_OUTPUT)
  throw Error('Use ART_OUTPUT for draft artwork')
assert.ok(
  packed.every((id) => studies[id]),
  'Undefined gallery ID',
)
assert.equal(packed.length, new Set(packed).size, 'Duplicate gallery ID')
words[2] = packed.length
for (const id of packed) {
  const illustration = drawing(id)
  const { size, meshes } = illustration
  const { width, height, data } = cavity(illustration, process.env.ART_DRAFT ? 896 : 1280)
  surfaces.push({ width, height, data, mark: illustration.registration })
  console.log(
    id,
    meshes.length,
    meshes.reduce((n, v) => n + v.geometry.index.count / 3, 0),
    Math.round((1000 * size.y) / size.x),
    Math.round((1000 * size.z) / size.x),
  )
  if (!process.env.ART_FAST) ambient(meshes)
  else
    for (const mesh of meshes)
      mesh.ambient = new Uint16Array(mesh.geometry.attributes.position.count).fill(65535)
  words.push(id, meshes.length, q16(size.y / size.x), q16(size.z / size.x))
  for (const { geometry: g, region, pigment, ambient: ao } of meshes) {
    const p = g.getAttribute('position')
    assert.ok(p.count < 65536 && g.index.count < 65536)
    words.push(pigment + (region << 8), p.count, g.index.count)
    for (let i = 0; i < p.count; i++)
      words.push(
        q16(p.getX(i)),
        q16((p.getY(i) * size.x) / size.y),
        q16((p.getZ(i) * size.x) / size.z),
        ao[i],
      )
    words.push(...g.index.array)
  }
}
// Keep the picture, paint coordinates and short-range light mask atomic.
for (const { width, height, mark, data } of surfaces) {
  words.push(...mark.map(q16), width, height, data.length & 65535, data.length >>> 16)
  for (let i = 0; i < data.length; i += 2) words.push(data[i] | ((data[i + 1] || 0) << 8))
}
const bytes = new Uint16Array(words)
const models = unpackGallery(bytes.buffer)
assert.equal(models.size, packed.length)
await writeFile(out, new Uint8Array(bytes.buffer))
console.log('Gallery art', models.size, 'props,', bytes.byteLength, 'bytes')
