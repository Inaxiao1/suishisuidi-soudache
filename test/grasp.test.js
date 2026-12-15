import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { MeshBVH } from 'three-mesh-bvh'
import { attachGlove, displayScale, wristPoint } from '../src/grasp.js'
import { library } from '../src/armory.js'
import { createVX } from '../src/vx.js'
import { readFile } from 'node:fs/promises'
import { installGallery } from '../src/galleryArchive.js'

const galleryBytes = await readFile(new URL('../assets/gallery.bin', import.meta.url))
installGallery(
  galleryBytes.buffer.slice(galleryBytes.byteOffset, galleryBytes.byteOffset + galleryBytes.byteLength),
)

// Use the same vertices as the renderer. Only the label canvas is stubbed.
function displaySurface(design) {
  const root = new T.Group()
  const swatch = new T.MeshStandardMaterial()
  const previous = globalThis.document
  try {
    globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) }
    createVX(root, new Proxy({}, { get: () => swatch }), design)
  } finally {
    if (previous === undefined) delete globalThis.document
    else globalThis.document = previous
  }
  root.scale.setScalar(displayScale)
  root.updateMatrixWorld(true)
  const surfaces = []
  root.traverseVisible((o) => {
    if (!o.isMesh) return
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    for (const key of Object.keys(geo.attributes)) if (key !== 'position') geo.deleteAttribute(key)
    surfaces.push(geo.applyMatrix4(o.matrixWorld))
  })
  return new MeshBVH(mergeGeometries(surfaces))
}
for (const design of library.filter((item) => item.slot === 'primary')) {
  const propTree = displaySurface(design)
  const V = T.Vector3
  for (const side of [1, -1]) {
    test(
      design.code + ' / ' + (side > 0 ? '左' : '右') + '手套随腕骨运动，五指贴近展示模型且网格不相交',
      () => {
        const arm = new T.Group(),
          hand = new T.Bone(),
          prop = new T.Group()
        arm.scale.setScalar(0.01)
        arm.add(hand)
        const pose = attachGlove(hand, side, new T.MeshStandardMaterial())
        const glove = hand.getObjectByName(side > 0 ? 'LeftGloveMesh' : 'RightGloveMesh')
        assert.equal(glove.skeleton.bones.length, 16)
        const surface = glove.geometry.clone()
        const p = surface.attributes.position
        const point = new V()
        const first = []
        for (let i = 0; i <= 8; i++) {
          const f = i / 8
          arm.rotation.set(0.3, -0.1 * i, 0.5)
          hand.rotation.set(f, 0.06, 0.2)
          prop.position.set(0.02 * f, 1.15, 0.27)
          prop.rotation.set(0.3 * f, -1.73, 0.27 * f - 0.49, 'ZYX')
          hand.position.copy(arm.worldToLocal(prop.localToWorld(wristPoint(side))))
          pose(prop, f)
          arm.updateMatrixWorld(true)
          glove.skeleton.update()
          const relative = prop.matrixWorld.clone().invert().multiply(glove.matrixWorld)
          const gaps = Array(5).fill(Infinity)
          let change = 0
          for (let j = 0; j < p.count; j++) {
            glove.getVertexPosition(j, point).applyMatrix4(relative)
            p.setXYZ(j, point.x, point.y, point.z)
            if (i === 0) first.push(point.clone())
            else change = Math.max(change, first[j].distanceTo(point))
            const bone = surface.attributes.skinIndex.getY(j)
            if (bone <= 0 || (bone - 1) % 3 === 0 || j % 3 !== 0) continue
            const finger = Math.floor((bone - 1) / 3)
            const match = propTree.closestPointToPoint(point, {}, 0, Math.min(0.004, gaps[finger]))
            if (match) gaps[finger] = Math.min(gaps[finger], match.distance)
          }
          assert.ok(
            gaps.every((gap) => gap < 0.003),
            '第 ' + i + ' 帧指尖离开模型 ' + gaps,
          )
          if (i === 8) assert.ok(change > 0.0005 && change < 0.004, '指节应产生小幅独立形变')
          const actual = new MeshBVH(surface, { indirect: true })
          assert.equal(
            propTree.bvhcast(actual, new T.Matrix4(), {
              intersectsTriangles: (a, b) => a.intersectsTriangle(b),
            }),
            false,
            '第 ' + i + ' 帧发现穿模',
          )
        }
      },
    )
  }
}
