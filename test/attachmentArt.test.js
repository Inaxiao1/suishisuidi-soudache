import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { parts, compatible, designOf, levels } from '../src/kitCatalog.js'
import { kitArt } from '../src/kitArt.js'
import { partIcon } from '../src/kitIcon.js'
import { attachmentRenders } from '../src/attachmentRenders.js'
import { drawPart } from '../src/attachments/model.js'
import { installGallery } from '../src/galleryArchive.js'
import { studioFrame, mountGallery } from '../src/galleryArt.js'
import { swatches } from '../tools/prop-art/variants.mjs'

const data = readFileSync(new URL('../assets/gallery.bin', import.meta.url))
installGallery(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
const items = Object.values(parts).filter((p) => p.category === 'accessory')
const m = swatches()
function standalone(k, t, display = true) {
  const object = new T.Group()
  drawPart(object, m, k, t, display)
  object.updateMatrixWorld(true)
  return object
}
test('每个配件拥有独立的三维渲染图，主副武器和库存共用图标', () => {
  assert.deepEqual(Object.keys(attachmentRenders).sort(), items.map((p) => p.id).sort())
  const seen = new Set()
  for (const { id, k, t } of items) {
    const [w, h, encoded] = attachmentRenders[id]
    const buf = Buffer.from(encoded, 'base64')
    assert.equal(buf.toString('ascii', 8, 12), 'WEBP')
    assert.equal(buf.toString('ascii', 12, 16), 'VP8X')
    assert.ok(buf[20] & 16, 'missing alpha ' + id)
    assert.equal(buf.readUIntLE(24, 3) + 1, w)
    assert.equal(buf.readUIntLE(27, 3) + 1, h)
    assert.ok(!seen.has(encoded), id)
    seen.add(encoded)
    const icon = kitArt(k, t)
    assert.ok(icon.includes(encoded) && partIcon(id).includes(icon), id)
    assert.equal(kitArt('secondary.' + k, t), icon)
    assert.doesNotMatch(icon, /<path|<rect|<ellipse|<defs/)
    const size = new T.Box3().setFromObject(standalone(k, t)).getSize(new T.Vector3())
    assert.ok(
      size.toArray().every((v) => Number.isFinite(v) && v > 1),
      id,
    )
  }
})
test('六种主瞄具中心视线贯通，改枪台的反光镜面不会遮挡第一人称', () => {
  for (let t = 1; t <= levels.optic; t++) {
    const open = standalone('optic', t, false),
      display = standalone('optic', t)
    for (const x of [-8, 0, 8])
      for (const y of [-8, 0, 8]) {
        const ray = new T.Raycaster(new T.Vector3(x, y, 240), new T.Vector3(0, 0, -1))
        assert.equal(ray.intersectObject(open).length, 0, String(t))
        assert.ok(
          ray.intersectObject(display).some((hit) => hit.object.material.userData.optical),
          String(t),
        )
      }
  }
})
test('换托单独裁切原托，不缩放机匣、不移动弹匣且不污染原版缓存', () => {
  for (let n = 1; n <= levels.weapon; n++) {
    if (!compatible(n, 'stock', 1)) continue
    const item = designOf('weapon', n)
    const base = studioFrame(item, { mag: 1 })
    const dressed = studioFrame(item, { stock: 1, mag: 1 })
    assert.ok(dressed.stockCut > 0 && dressed.stockCut < base.x, item.code)
    assert.equal(dressed.x, base.x)
    assert.equal(dressed.width, base.width)
    assert.deepEqual(dressed.band, base.band)
  }
  for (const tier of [1, 47]) {
    const style = designOf('weapon', tier)
    const rear = (gear) => {
      const { body, frame } = mountGallery(new T.Group(), m, style, gear)
      return [new T.Box3().setFromObject(body).max.z, frame.stockCut]
    }
    const before = rear({})
    const [end, seam] = rear({ stock: 2 })
    assert.ok(Math.abs(end - seam) < 0.0001)
    assert.deepEqual(rear({}), before)
  }
})
