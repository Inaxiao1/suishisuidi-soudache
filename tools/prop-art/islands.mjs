import * as T from 'three'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { installGallery } from '../../src/galleryArchive.js'
import { createVX } from '../../src/vx.js'
import { library } from '../../src/armory.js'
import { silhouette } from './audit.mjs'

// A disconnected screen-space patch can flag floating paint. Collect the
// large pieces before deciding whether it is a bug, at multiple angles.
export function screenIslands(model, width = 928) {
  const { mask } = silhouette(model, width)
  const blobs = []
  const work = new Uint32Array(mask.length)
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue
    mask[i] = 0
    let a = 0,
      b = 1,
      x1 = width,
      x2 = 0,
      y1 = width,
      y2 = 0
    work[0] = i
    while (a < b) {
      const j = work[a++],
        x = j % width,
        y = (j / width) | 0
      x1 = Math.min(x1, x)
      x2 = Math.max(x2, x)
      y1 = Math.min(y1, y)
      y2 = Math.max(y2, y)
      for (let u = Math.max(0, x - 1); u <= Math.min(width - 1, x + 1); u++) {
        for (let v = Math.max(0, y - 1); v <= Math.min(width - 1, y + 1); v++) {
          const k = u + width * v
          if (mask[k]) {
            work[b++] = k
            mask[k] = 0
          }
        }
      }
    }
    if (b > 6) blobs.push({ size: b, at: [x1, y1, x2, y2] })
  }
  return blobs.sort((a, b) => b.size - a.size)
}
export function project(root, turn = 0, pitch = 0) {
  root.updateMatrixWorld(true)
  const turnMat = new T.Matrix4().makeRotationFromEuler(new T.Euler(0, turn, pitch, 'ZYX'))
  const layers = [],
    bounds = new T.Box3()
  const v = new T.Vector3()
  root.traverseVisible((o) => {
    if (!o.isMesh || o.material.transparent) return
    const g = o.geometry,
      pos = g.attributes.position,
      points = []
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).applyMatrix4(turnMat)
      bounds.expandByPoint(v)
      points.push(-v.z, v.y, 0, 0)
    }
    layers.push({ points, indices: g.index?.array ?? Array.from({ length: pos.count }, (_, i) => i) })
  })
  const s = bounds.getSize(v)
  for (const { points: p } of layers) {
    for (let i = 0; i < p.length; i += 4) {
      p[i] = (65535 * (p[i] + bounds.max.z)) / s.z
      p[i + 1] = (65535 * (p[i + 1] - bounds.min.y)) / s.y
    }
  }
  return { h: s.y / s.z, layers }
}
export function inspect(root) {
  return [
    [0, 0],
    [0.36, 0.12],
    [-0.36, -0.11],
  ].map(([yaw, pitch]) => screenIslands(project(root, yaw, pitch)).slice(1, 4))
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const bytes = await readFile('assets/gallery.bin')
  const models = installGallery(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  const m = new Proxy({}, { get: () => new T.MeshStandardMaterial() })
  for (const [id, data] of models) {
    const base = screenIslands(data).slice(1, 4)
    if (base.length) console.log('gallery', id, base)
    if (library[id].slot !== 'primary') continue
    const root = new T.Group()
    createVX(root, m, library[id])
    const views = inspect(root)
    if (views.some((arr) => arr.some((i) => i.size > 21))) console.log('pose', id, JSON.stringify(views))
  }
}
