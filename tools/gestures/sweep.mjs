// Check the actual player mesh throughout both holds and the moving pivot.
// The normal raise from below the viewport and the return are excluded.
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { installGallery } from '../../src/galleryArchive.js'
import { visual, variants } from '../prop-art/variants.mjs'
import { inspectClip } from '../../src/portraitPose.js'
import { applyShoulder } from '../../src/reloadPose.js'
import { createGestureSampler } from '../../src/gesture.js'
import { advanceInspection, INSPECTION } from '../../src/action.js'

const f = await readFile('assets/gallery.bin')
installGallery(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength))
const extended = process.argv.includes('--all')
const limit = Number(process.env.EDGE_LIMIT || 0.986)
const failures = [],
  full = []
const sample = createGestureSampler()
const mp = new T.Matrix4(),
  pt = new T.Vector3()
const times = []
for (let k = 0; k <= 230; k++) {
  const t = (23 + k) / 60
  if (extended || k % 4 === 0 || (t >= 2.24 && t <= 2.72)) times.push(t)
}
function gather(model) {
  model.updateMatrixWorld()
  const verts = []
  model.traverseVisible((n) => {
    if (!n.isMesh) return
    const a = n.geometry.attributes.position
    for (let i = 0; i < a.count; i++) {
      pt.fromBufferAttribute(a, i).applyMatrix4(n.matrixWorld)
      verts.push(pt.x, pt.y, pt.z)
    }
  })
  return new Float32Array(verts)
}
function extent(verts, m) {
  let peak = 0
  for (let j = 0; j < verts.length; j += 3) {
    const x = verts[j],
      y = verts[j + 1],
      z = verts[j + 2]
    const w = m[3] * x + m[7] * y + m[11] * z + m[15]
    if (w < 0.009 || w > 3) return Infinity
    const px = m[0] * x + m[4] * y + m[8] * z + m[12]
    const py = m[1] * x + m[5] * y + m[9] * z + m[13]
    peak = Math.max(peak, Math.max(Math.abs(px), Math.abs(py)) / w)
  }
  return peak
}
const scenarios = extended
  ? [
      [0, 0],
      [1, 0.71],
      [-1, 2.95],
      [0, 4.72],
    ]
  : [
      [0, 0],
      [-1, 1.9],
    ]
const ratios = extended ? [16 / 9, 16 / 10, 4 / 3, 21 / 9, 32 / 9, 390 / 844] : [16 / 9, 4 / 3, 390 / 844]
let frames = 0
for (let id = 0; id < 24; id++) {
  const looks = [{ optic: 0 }]
  if (extended) looks.push(variants(id, true).at(-1))
  for (const [look, gear] of looks.entries()) {
    const model = visual(id, gear, 'player')
    const data = gather(model)
    const root = new T.Group(),
      eye = new T.PerspectiveCamera(57, 16 / 9, 0.009, 3)
    root.rotation.order = 'YXZ'
    root.add(model)
    const clip = inspectClip(model, eye)
    for (const aspect of ratios) {
      eye.aspect = aspect
      eye.fov = aspect < 1.25 ? 70 : 57
      eye.updateProjectionMatrix()
      for (const [stride, offset] of scenarios) {
        let worst = { id, look, aspect: +aspect.toFixed(2), stride, peak: 0 }
        for (const t of times) {
          const p = {
            inspecting: INSPECTION,
            inspectWeight: 0,
            inspectTurn: 0,
            reload: 0,
            reloadTime: 0,
            phase: (offset + t) * 9.3,
            land: 0,
            bob: Math.abs(stride) * 0.56,
            strafe: stride,
            swayX: 0,
            swayY: 0,
          }
          advanceInspection(p, t)
          const q = sample(p, t + offset, 0, 0, 1)
          root.position.set(0.141, -0.177, -0.571)
          root.rotation.set(0.068, 0.125, -0.036)
          clip(root, q.inspectWeight, q.inspectTurn, q.inspectAge)
          applyShoulder(root, q.shoulder)
          root.updateMatrix()
          mp.multiplyMatrices(eye.projectionMatrix, root.matrix)
          const peak = extent(data, mp.elements)
          frames++
          if (peak > worst.peak) worst = { ...worst, t: +t.toFixed(3), peak }
        }
        full.push(worst)
        if (worst.peak > limit) failures.push(worst)
      }
    }
  }
}
const high = (arr) => arr.sort((a, b) => b.peak - a.peak).slice(0, 5)
console.log(
  JSON.stringify({
    frames,
    checks: full.length,
    failures: failures.length,
    landscape: high(full.filter((r) => r.aspect > 1)),
    portrait: high(full.filter((r) => r.aspect < 1)),
  }),
)
if (failures.length) process.exitCode = 1
