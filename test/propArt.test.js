import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { library } from '../src/armory.js'
import { outline } from '../src/artOutline.js'
import { contactMask } from '../src/galleryFinish.js'
import { inspectClip, portraitPose } from '../src/portraitPose.js'
import { mountGallery, studioFrame } from '../src/galleryArt.js'
import { installGallery, unpackGallery, unpackCavity } from '../src/galleryArchive.js'
import { review, silhouette } from '../tools/prop-art/audit.mjs'
import { screenIslands, project as projectActor } from '../tools/prop-art/islands.mjs'
import { visual, variants } from '../tools/prop-art/variants.mjs'
import { drawing, studies } from '../tools/prop-art/compose.mjs'
import { reliefField } from '../tools/prop-art/cavity.mjs'

const file = await readFile(new URL('../assets/gallery.bin', import.meta.url))
const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
const models = installGallery(bytes)
const material = { slate: new T.MeshStandardMaterial() }
test('全部原创轮廓与导出编号完全相符，两两投影无近重复', () => {
  assert.deepEqual([...models.keys()], Object.keys(studies).map(Number))
  const { pairs, oldPair } = review(models)
  assert.equal(pairs.length, (models.size * (models.size - 1)) / 2)
  assert.ok(pairs[0].iou < 0.85, JSON.stringify(pairs[0]))
  assert.equal(oldPair.overlap, 0)
  assert.ok(oldPair.iou < 0.6)
  for (const [id, model] of models) {
    const pieces = screenIslands(model)
    assert.equal(pieces.length, 1, id + ' ' + JSON.stringify(pieces.slice(1, 3)))
  }
})
test('展台每件独立绘制，合并颜色层保留三角形、印记与遮蔽通道', () => {
  for (const [id, model] of models) {
    assert.equal(model.legacy, false)
    assert.equal(model.mark.length, 5)
    const pigments = new Set(model.layers.map((l) => l.pigment))
    const gallery = mountGallery(new T.Group(), material, library[id])
    assert.equal(gallery.body.children.length, pigments.size)
    for (const o of gallery.body.children) {
      const a = o.geometry.attributes
      assert.equal(a.normal.normalized, true)
      assert.equal(a.artEdge.normalized, true)
      assert.equal(a.artLayout.normalized, true)
      assert.equal(a.artChart.normalized, false)
      assert.ok(a.artChart.array instanceof Int16Array)
      assert.equal(o.material.userData.studioId, id)
      assert.deepEqual(o.material.userData.stamp, model.mark.slice(1))
      assert.ok(a.position.count > 0 && a.position.count % 3 === 0)
    }
  }
})
test('双面遮蔽按需解包，错误的遮蔽数据拒绝安装', () => {
  for (const [id, model] of models) {
    const { width, height } = model.cavity
    const pixels = unpackCavity(model.cavity)
    assert.equal(pixels.length, width * height * 2)
    assert.ok(
      pixels.subarray(0, width * height).some((x) => x > 68),
      String(id),
    )
    assert.ok(
      pixels.subarray(width * height).some((x) => x > 68),
      String(id),
    )
  }
  const bad = bytes.slice(0)
  new Uint8Array(bad)[models.get(0).cavity.packed.byteOffset] = 128
  assert.throws(() => unpackGallery(bad), /Invalid gallery artwork/)
  const tiny = unpackCavity({ width: 4, height: 1, packed: [3, 0xb5] })
  assert.deepEqual([...tiny], [0, 0, 0, 0, 85, 85, 85, 85])
})
test('第一人称与展台使用同一段可动绘制数据，变更外观不污染缓存', () => {
  const item = library[0]
  const size = (variant, view) => {
    const root = new T.Group()
    const { ribbon } = mountGallery(root, material, item, { mag: variant }, view)
    if (view) root.add(ribbon)
    return new T.Box3().setFromObject(root).getSize(new T.Vector3())
  }
  const first = size(0, false)
  const other = size(2, false)
  assert.ok(other.y > first.y)
  assert.ok(size(2, 'view').distanceTo(other) < 1e-6)
  assert.ok(first.distanceTo(size(0, false)) < 1e-6)
})
test('所有基础手持模型保持连续的侧面投影', () => {
  for (const id of models.keys()) {
    if (library[id].slot !== 'primary') continue
    const actor = visual(id, undefined, 'actor')
    assert.ok(actor.getObjectByName('GalleryProp-' + id))
    assert.equal(
      actor.getObjectsByProperty('isMesh', true).filter((o) => o.material.userData.studioId === id).length >
        0,
      true,
    )
    const pieces = screenIslands(projectActor(actor))
    assert.ok(
      !pieces.slice(1).some((piece) => piece.size > 21),
      id + ' ' + JSON.stringify(pieces.slice(1, 3)),
    )
  }
})

// Render-space regression for floating gloves. This probes the unlit drawing
// at nine locations under the palm. Skeleton collision is tested separately.
test('第一人称手套与全部长枪画稿及其试装外观保持接触', () => {
  const width = 512
  let seen = 0
  assert.equal(portraitPose(null), null)
  for (const [id, shape] of models) {
    const item = library[id]
    if (item.slot !== 'primary') {
      assert.equal(portraitPose(studioFrame(item)), null)
      continue
    }
    const { mask } = silhouette(shape, width)
    const plain = portraitPose(studioFrame(item))
    for (const gear of [undefined, ...variants(id, true)]) {
      const frame = studioFrame(item, gear)
      const { y, z } = portraitPose(frame)
      let covered = 0
      for (const dy of [-0.02, 0, 0.019])
        for (const dz of [-0.014, 0, 0.014]) {
          const x = Math.round((width * (frame.x - z - dz)) / frame.width)
          const row = Math.round(
            width * (0.5 + ((frame.mark[0] - 0.5) * frame.height + y + dy) / frame.width),
          )
          covered += mask[row * width + x]
        }
      assert.ok(covered >= 7, JSON.stringify({ id, gear, covered }))
    }
    assert.deepEqual(portraitPose(studioFrame(item)), plain)
    seen++
  }
  assert.equal(seen, 69)
})

test('展台、缩略图与手持共用接触阴影，最后一处释放时回收显存', () => {
  const a = new T.MeshStandardMaterial(),
    b = a.clone()
  const map = contactMask(3, a)
  let disposed = 0
  map.addEventListener('dispose', () => disposed++)
  assert.equal(contactMask(3, a), map)
  assert.equal(contactMask(3, b), map)
  a.dispose()
  a.dispose()
  assert.equal(disposed, 0)
  b.dispose()
  assert.equal(disposed, 1)
  const next = contactMask(3, b)
  assert.notEqual(next, map)
  assert.equal(next.image.data.length, map.image.data.length)
  b.dispose()
})

// Project all visible triangles into the real camera, including both holds
// and the midpoint of the turn. No browser or external files are required.
test('24 件主装备的检视近景覆盖足够宽度，两面和翻腕中点都留在画内', () => {
  const v = new T.Vector3(),
    m = new T.Matrix4(),
    eye = new T.PerspectiveCamera(57, 16 / 9, 0.009, 3)
  const results = []
  for (let id = 0; id < 24; id++) {
    const model = visual(id, { optic: 0 }, 'player')
    const root = new T.Group()
    root.rotation.order = 'YXZ'
    root.add(model)
    const clip = inspectClip(model, eye)
    for (const aspect of [16 / 9, 16 / 10, 4 / 3, 21 / 9, 32 / 9, 390 / 844]) {
      eye.aspect = aspect
      eye.fov = aspect < 1.25 ? 70 : 57
      eye.updateProjectionMatrix()
      const projection = eye.projectionMatrix.clone()
      const desktop = aspect >= 4 / 3 && aspect <= 16 / 9
      for (const [side, age, minWidth] of [
        [0, 0.373, 0.67],
        [0, 1.5, 0.67],
        [0.5, 2.476, 0.47],
        [1, 2.697, 0.58],
        [1, 3.5, 0.58],
      ]) {
        root.position.set(0.1, -0.15, -0.6)
        root.rotation.set(0.1, 0.125, -0.02)
        clip(root, 1, side, age)
        root.updateMatrixWorld()
        let peak = 0,
          left = Infinity,
          right = -Infinity
        model.traverseVisible((node) => {
          if (!node.isMesh) return
          const pos = node.geometry.attributes.position
          m.multiplyMatrices(eye.projectionMatrix, node.matrixWorld)
          for (let j = 0; j < pos.count; j++) {
            v.fromBufferAttribute(pos, j).applyMatrix4(m)
            left = Math.min(left, v.x)
            right = Math.max(right, v.x)
            peak = Math.max(peak, Math.abs(v.x), Math.abs(v.y))
            if (Math.abs(v.z) >= 1) peak = Infinity
          }
        })
        const width = (right - left) / 2
        // Measure the projected object alone. Gloves can fill the bottom
        // of the screen even when the held item is much too far away.
        if (!(peak > 0.25 && peak < 0.986) || (desktop && width < minWidth))
          results.push({ id, aspect, age, width, peak })
        assert.ok(eye.projectionMatrix.equals(projection))
        assert.deepEqual(root.scale.toArray(), [1, 1, 1])
      }
    }
  }
  assert.deepEqual(results, [])
})

// A projected name should live on one surface on each side of the item.
// Test the inked area of the cell, excluding its transparent margins.
test('双侧角标位于连续色面，更新画稿不会把字样投在断层上', () => {
  const width = 1280
  for (const id of models.keys()) {
    const { meshes, size, registration } = drawing(id)
    const h = size.y / size.x,
      height = Math.ceil(h * width)
    const [, x, y, w, t] = registration
    const midX = Math.round(x * width),
      midY = Math.round(y * height)
    const rx = Math.ceil(w * width * 0.46),
      ry = Math.ceil(t * height * 0.4)
    const compiled = models.get(id).mark
    assert.ok(
      registration.every((v, i) => Math.abs(compiled[i] - v) < 1 / 65535),
      id + ' 未重新打包',
    )
    for (const side of [1, -1]) {
      const relief = reliefField(meshes, width, height, height / h, side)
      let gaps = 0
      for (let j = midY - ry + 1; j <= midY + ry; j++) {
        for (let i = midX - rx + 1; i <= midX + rx; i++) {
          const k = j * width + i,
            z = relief[k]
          if (!z || Math.abs(z - relief[k - 1]) > 1.2 || Math.abs(z - relief[k - width]) > 1.2) gaps++
        }
      }
      assert.equal(gaps, 0, id + ' / ' + side + ' / ' + gaps)
    }
  }
})

test('M4A1 四面通风孔有真实深度，枪托的开口在打包后仍然通透', () => {
  const root = new T.Group()
  const { frame } = mountGallery(root, material, library[0])
  const ray = new T.Raycaster()
  root.updateMatrixWorld(true)
  // Probe the shipped vertex data. A painted dot would hit at the same
  // radius as the web between two holes.
  function depth(x, angle, y = 0) {
    const side = new T.Vector3(Math.cos(angle), Math.sin(angle), 0)
    ray.set(new T.Vector3(0, y, frame.x - x * frame.width).addScaledVector(side, 0.12), side.negate())
    return ray.intersectObject(root)[0]?.distance ?? Infinity
  }
  for (let i = 0; i < 4; i++) {
    const theta = Math.PI * (0.25 + i * 0.5)
    for (let j = 0; j < 9; j++) {
      const x = 0.594 + 0.0196 * j
      const through = depth(x, theta)
      assert.ok(Number.isFinite(through) && through > depth(x + 0.0098, theta) + 0.006)
    }
  }
  assert.equal(depth(0.085, 0, -0.041), Infinity)
  assert.ok(Number.isFinite(depth(0.085, 0, -0.079)))
})

test('第三人称照门和配件底座在手套裁切后仍连到护木', () => {
  const variants = [
    [13, { mag: 1 }],
    [13, { barrel: 2 }],
    [13, { leftRail: 1 }],
    [13, { stock: 2 }],
  ]
  for (const id of [0, 1]) variants.push([id, { device: 2 }], [id, { topRail: 1 }])
  for (const [id, gear] of variants) {
    const actor = visual(id, gear, 'actor')
    const pieces = screenIslands(projectActor(actor), 736)
    assert.ok(pieces.length && !pieces.slice(1).some((p) => p.size > 12), JSON.stringify(gear))
  }
})

test('护木在正投影下保持顶轨连续和木护片前后厚度', () => {
  // Sample several teeth rather than mistaking a slot floor for the crown.
  function profile(id) {
    const frame = studioFrame(library[id])
    const sample = outline(frame)
    return (start, end) => {
      const band = Array.from({ length: 32 }, (_, i) =>
        sample((frame.x - frame.width * (start + ((end - start) * i) / 31)) * 1000),
      )
      return {
        crown: Math.max(...band.map((p) => p.high)),
        underside: Math.min(...band.map((p) => p.low)),
        width: Math.max(...band.map((p) => p.half)),
      }
    }
  }
  const carbine = profile(0)
  const upper = carbine(0.37, 0.48)
  for (const from of [0.6, 0.67, 0.725]) {
    const guard = carbine(from, from + 0.035)
    assert.ok(Math.abs(upper.crown - guard.crown) < 0.3)
    assert.ok(-guard.underside > 0.9 * upper.crown)
    assert.ok(guard.width > 0.85 * upper.crown)
  }
  // The side silhouette should return to the thin barrel after the front sight.
  assert.ok(carbine(0.798, 0.81).crown > 1.5 * upper.crown)
  assert.ok(carbine(0.83, 0.86).crown < 0.55 * upper.crown)
  const wood = profile(1)
  const mid = wood(0.625, 0.65)
  const front = wood(0.69, 0.71)
  assert.ok(front.crown > wood(0.32, 0.36).crown)
  assert.ok(front.width >= 0.96 * mid.width)
  assert.ok(-front.underside >= -0.96 * mid.underside)

  // The upper wood starts later than the palm swell and finishes at its front band.
  const model = models.get(1)
  const crown = []
  for (const { pigment, points } of model.layers) {
    if (pigment !== 'Wood') continue
    for (let i = 0; i < points.length; i += 4) {
      const u = points[i] / 65535
      const high = (points[i + 1] / 65535 - model.mark[0]) * model.h
      if (u > 0.5 && high > 0.02) crown.push(u)
    }
  }
  assert.ok(Math.abs(Math.min(...crown) - 0.605) < 0.01)
  assert.ok(Math.abs(Math.max(...crown) - 0.72) < 0.01)
})
