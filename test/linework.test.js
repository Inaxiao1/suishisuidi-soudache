import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { readFile } from 'node:fs/promises'
import { installGallery } from '../src/galleryArchive.js'
import { library, previewFromHash, newGallery } from '../src/armory.js'
import { mountGallery } from '../src/galleryArt.js'
import { project, screenIslands } from '../tools/prop-art/islands.mjs'
import { swatches, visual } from '../tools/prop-art/variants.mjs'
import { silhouette } from '../tools/prop-art/profile.js'

const bytes = await readFile(new URL('../assets/gallery.bin', import.meta.url))
const collection = installGallery(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))

// Studio silhouette measurements only. These are relative to the previous
// Spillway drawing (2521dea2…), using the same orthographic frame.
test('独立画稿保留收窄的侧影与厚度，曲线在背面仍然连续', () => {
  const archived = { area: 108851, depth: 0.07612726 }
  const shape = collection.get(1)
  const { n } = silhouette(shape, 1024)
  assert.ok(n / archived.area < 0.86)
  assert.ok(shape.depth / archived.depth < 0.78)
  const main = shape.layers.filter((l) => l.region === 0)
  assert.ok(main.some((l) => l.pigment === 'Wood'))
  assert.ok(main.some((l) => l.pigment === 'DarkWood'))
  assert.ok(shape.layers.some((l) => l.region === 1))
})

test('未叠加外观时，检视与展台在四个方向上使用同一轮廓', () => {
  const display = { optic: 0 }
  const studio = visual(1, display, 'studio')
  const player = visual(1, display, 'player')
  for (const direction of [
    [0, 0],
    [0.73, 0.32],
    [0.2, 1.42],
    [-0.6, -0.9],
  ]) {
    const view = (o) => silhouette(project(o, ...direction), 512).bits
    assert.deepEqual(view(player), view(studio))
  }
})

test('三维画稿正侧、俯视和斜后方保持连续，细小浮片不可见', () => {
  for (const [id] of collection) {
    const root = new T.Group()
    mountGallery(root, swatches(), library[id])
    for (const dir of [
      [0, 0],
      [0, 1.57],
      [-0.81, 0.33],
      [0.44, -1.41],
    ]) {
      const pieces = screenIslands(project(root, ...dir), 736)
      assert.ok(pieces.length > 0)
      assert.ok(
        !pieces.slice(1).some((p) => p.size > 12),
        JSON.stringify({ id, dir, extra: pieces.slice(1, 3) }),
      )
    }
  }
})

test('图鉴直达链接只改变预览项，保留收藏与当前配装，忽略房间和无效地址', () => {
  const q = Object.freeze({
    collection: Object.freeze({ primary: 5, sidearm: 29 }),
    starredDesigns: Object.freeze([3, 11]),
  })
  for (const id of Object.keys(library).map(Number)) {
    const preview = previewFromHash(q, '#gallery=' + id)
    assert.deepEqual(preview, { ...newGallery(q, id), origin: 'ready', flat: true, reverse: true })
    assert.equal(newGallery(q).id, 5)
  }
  for (const url of [
    null,
    '',
    '#room=22',
    '#gallery',
    '#gallery=',
    '#gallery=-1',
    '#gallery=01',
    '#gallery=1.1',
    '#gallery=0x1',
    '#gallery=999',
    '#gallery=1&room=x',
    '#room=x&gallery=1',
    '#gallery= 1',
    '#gallery=1%20',
  ]) {
    assert.equal(previewFromHash(q, url), null)
  }
})
