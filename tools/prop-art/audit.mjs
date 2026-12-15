// An appearance check for *our own* generated game art. Project exactly the
// same width and centre for every virtual camera. Rasterize each triangle at
// pixel centres, ignoring material, AO, lighting and triangle winding.
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { unpackGallery } from '../../src/galleryArchive.js'
import { compareBaseMeshes } from '../visual-review/mesh-review.mjs'

import { compareProfiles } from './profile.js'
export { silhouette, similarity, compareProfiles } from './profile.js'
export function openArchive(bytes) {
  return unpackGallery(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
}
export function review(data) {
  const pairs = compareProfiles(data)
  const stats = [...data].map(([id, m]) => ({
    id,
    tri: m.layers.reduce((a, l) => a + l.indices.length / 3, 0),
    draw: m.layers.length,
  }))
  const tri = stats.map((v) => v.tri).sort((a, b) => a - b)
  const total = tri.reduce((a, b) => a + b, 0)
  const median = (tri[Math.floor((tri.length - 1) * 0.5)] + tri[Math.floor(tri.length * 0.5)]) * 0.5
  const oldPair = data.has(1) && data.has(21) ? new Map([1, 21].map((i) => [i, data.get(i)])) : null
  return {
    total,
    median,
    stats,
    pairs,
    oldPair: oldPair
      ? { ...compareBaseMeshes(oldPair), iou: pairs.find((p) => p.a === 1 && p.b === 21)?.iou }
      : null,
  }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  for (const path of process.argv.slice(2)) {
    const result = review(openArchive(await readFile(path)))
    console.log(path, result.total, 'triangles', result.pairs.length, 'pairs', result.oldPair)
    console.log(
      result.pairs
        .slice(0, 9)
        .map((p) => p.a + ' ' + p.b + ' / ' + (p.iou * 100).toFixed(1))
        .join(' | '),
    )
  }
}
