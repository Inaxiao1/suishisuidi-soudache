import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { unpackGallery, installGallery, galleryMesh } from '../src/galleryArchive.js'
import { mountGallery } from '../src/galleryArt.js'
import { slicedSurface } from '../src/displayMask.js'
import { renders, iconHash } from '../src/galleryIcons.js'
import { armoryPage, armoryAction, galleryKey } from '../src/armoryUI.js'
import { library, newGallery } from '../src/armory.js'
import { loadProfile } from '../src/application/profile.js'

const bytes = await readFile(new URL('../assets/gallery.bin', import.meta.url))
const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
const rows = library.filter((d) => ['primary', 'sidearm'].includes(d.slot))
const ids = rows.map((d) => d.id)

test('展台资源和库存图标的编号、内容指纹及数量一致', () => {
  const models = unpackGallery(buffer)
  assert.deepEqual([...models.keys()], ids)
  assert.deepEqual(Object.keys(renders).map(Number), library.filter(d=>d.slot!=='special').map(d=>d.id))
  assert.equal(new Set(Object.values(renders)).size, 85)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), iconHash)
  const fingerprints = new Set()
  for (const { layers } of models.values()) {
    const stamp = createHash('sha256')
    for (const layer of layers) stamp.update(layer.points).update(layer.indices)
    fingerprints.add(stamp.digest('hex'))
  }
  assert.equal(fingerprints.size, 77)
})
test('校验失败不覆盖现有模型，拒绝缺失、截断、多余、坏色板、越界三角形及重复模型', () => {
  const original = installGallery(buffer)
  const corrupt = (index, value) => {
    const copy = buffer.slice(0)
    new Uint16Array(copy)[index] = value
    return copy
  }
  const words = new Uint16Array(buffer)
  let end = 7
  for (let n = 0; n < words[4]; n++) end += 3 + words[end + 1] * 4 + words[end + 2]
  for (const data of [
    buffer.slice(0, 0),
    buffer.slice(0, buffer.byteLength - 2),
    new Uint16Array([...words, 0]).buffer,
    corrupt(0, 0),
    corrupt(2, 0),
    corrupt(7, 1000),
    corrupt(10 + words[8] * 4, words[8]),
    corrupt(end, words[3]),
  ])
    assert.throws(() => installGallery(data), /Invalid gallery artwork/)
  assert.equal(galleryMesh(ids[0]), original.get(ids[0]))
})
test('全部游戏展品均有独立三维网格，材质绘制通道与顶点完整对齐', () => {
  installGallery(buffer)
  const m = { slate: new T.MeshStandardMaterial() }
  for (const design of rows) {
    const root = new T.Group(),
      view = mountGallery(root, m, design)
    assert.ok(view)
    assert.ok(root.getObjectByName('GalleryProp-' + design.id))
    const bounds = new T.Box3().setFromObject(root)
    assert.equal(bounds.isEmpty(), false)
    assert.ok(Math.abs(bounds.getSize(new T.Vector3()).z - view.frame.width) < 0.001)
    const b = new T.Box3()
    for (const o of view.body.children) {
      const a = o.geometry.attributes
      assert.ok(a.position.count > 0)
      assert.equal(a.position.count % 3, 0)
      for (const name of ['position', 'normal', 'uv', 'artChart', 'artEdge', 'artLayout', 'artOcclusion']) {
        assert.equal(a[name].count, a.position.count)
        assert.ok(a[name].array.every(Number.isFinite), design.code + ' ' + name)
      }
      assert.equal(o.material.userData.studioId, design.id)
      b.union(o.geometry.boundingBox)
    }
    assert.equal(b.isEmpty(), false)
    // Clones in other panels or the network party must own their resources.
    const next = mountGallery(new T.Group(), m, design)
    assert.notEqual(next.body.children[0].geometry, view.body.children[0].geometry)
    assert.notEqual(next.body.children[0].material, view.body.children[0].material)
  }
  assert.equal(mountGallery(new T.Group(), m, library[24]), null)
})
test('角色接触区裁切保留插值后的坐标和顶点属性', () => {
  const mesh = new T.BufferGeometry()
  mesh.setAttribute('position', new T.Float32BufferAttribute([0, 0, -1, 1, 0, 1, 0, 1, 1], 3))
  mesh.setAttribute('shade', new T.Float32BufferAttribute([0, 1, 1], 1))
  const part = slicedSurface(mesh, [[1, 0]])
  assert.equal(part.attributes.position.count, 6)
  for (let i = 0; i < 6; i++) {
    const z = part.attributes.position.getZ(i)
    assert.ok(z >= 0)
    assert.equal(part.attributes.shade.getX(i), (z + 1) / 2)
  }
})
test('新档以石墨色展示，已有的底色与个人涂装不被覆盖', () => {
  const q = loadProfile().profile
  assert.equal(q.finish, 'graphite')
  q.finish = 'prism'
  q.livery = { pattern: 1, accent: 2 }
  const restored = loadProfile(q).profile
  assert.equal(restored.finish, 'prism')
  assert.deepEqual(restored.livery, q.livery)
})
test('联机武器库包含主副武器及近战，切换、比较与预览不改动档案', () => {
  const profile = loadProfile().profile
  const before = structuredClone(profile)
  const state = { page: 'armory', raid: { profile }, catalogOnly: true, gallery: newGallery(profile) }
  const act = (a, key) => armoryAction(state, a, key, { repaint() {} })
  assert.match(armoryPage(state), /data-ar-orbit/)
  assert.doesNotMatch(armoryPage(state), /arFit|ar-list|ar-cards/)
  assert.doesNotMatch(armoryPage(state), /arStar|arEquip|arShow|arGroup-6|arGroup-8/)
  const catalog = library.filter((d) => d.slot !== 'special')
  assert.equal(catalog.length, 85)
  for (const row of catalog) {
    act('arItem', String(row.id))
    assert.equal(state.gallery.id, row.id)
    assert.ok(armoryPage(state).includes(row.code))
    act(galleryKey(state, 'KeyC'))
    assert.equal(state.gallery.compare, row.id)
    act('arCompare')
  }
  for (const action of ['arEquip', 'arStar', 'arShow', 'arStars']) assert.equal(act(action), false)
  const current = state.gallery.id
  act('arItem', '24')
  assert.equal(state.gallery.id, current)
  act('arGroup', String(library[32].group))
  assert.equal(state.gallery.id, 32)
  act('arPrev')
  assert.equal(state.gallery.id, 88)
  assert.deepEqual(profile, before)
})
