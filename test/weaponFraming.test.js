import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Group, PerspectiveCamera, Vector3 } from 'three'
import { base } from '../src/rules.js'
import { library } from '../src/armory.js'
import { sightFov } from '../src/opticView.js'
import { foregroundLens, framingFor } from '../src/weaponFraming.js'
import { gestureShutter } from '../src/gestureShutter.js'

const focal = (fov) => 294 / Math.tan((fov * Math.PI) / 360)
test('靶场未开镜和机瞄采用相同的焦距比例，保留视野偏好与镜片倍率', () => {
  const start = base().settings.fov
  assert.ok(Math.abs(focal(start) - 437) < 2)
  assert.ok(Math.abs(focal(sightFov(start, 1)) - 582) < 2)
  for (const fov of [55, 68, 77, 95]) {
    assert.equal(sightFov(fov, 0), fov)
    for (const mag of [1, 2, 3, 4, 8]) {
      const ratio = focal(sightFov(fov, 1, mag)) / focal(fov)
      assert.ok(Math.abs(ratio - (4 / 3) * mag) < 1e-8)
    }
  }
})

test('持枪时准星与照门在参考画幅中的落点，切换宽高比不拉伸', () => {
  // Pixels measured on the unscaled 1280 x 588 frames. The AK reference
  // is an AKM, so compare the two sight landmarks, not silhouette masks.
  for (const [id, h, front, back, ref] of [
    [1, 0.054, -0.51, -0.095, [692, 315, 749, 336]],
    [0, 0.087, -0.47, 0.065, [710, 310, 826, 319]],
  ]) {
    for (const aspect of [1280 / 588, 16 / 9, 16 / 10]) {
      const eye = new PerspectiveCamera(57, aspect, 0.009, 3)
      const [x, y, z, pitch, yaw, zoom] = framingFor(library[id], 0)
      foregroundLens(eye, zoom, 1)
      function point(offset) {
        const p = new Vector3(0, h * 1.14 - 0.105 * 0.14, offset * 1.14)
        p.applyEuler(new Euler(pitch, yaw, -0.036, 'YXZ'))
          .add(new Vector3(x, y, -z))
          .project(eye)
        return [640 + p.x * 294 * aspect, 294 - p.y * 294]
      }
      const points = [...point(front), ...point(back)]
      points.forEach((v, i) =>
        assert.ok(Math.abs(v - ref[i]) < 10, library[id].code + ' ' + points.join(' ')),
      )
      foregroundLens(eye, zoom, 0)
      assert.equal(eye.zoom, 1)
    }
  }
})

test('变焦时手和枪的快门重投影包含上次显示的焦距，恢复时无残留', () => {
  const eye = new PerspectiveCamera(57, 16 / 9, 0.009, 3)
  const root = new Group(),
    hand = new Group(),
    scene = new Group()
  scene.add(root)
  root.add(hand)
  scene.updateMatrixWorld()
  const motion = gestureShutter(eye)
  for (const [i, zoom, expected] of [
    [0, 1.14, 0],
    [1, 1.06, 1.14 / 1.06],
    [2, 1, 1.06],
    [3, 1, 1],
  ]) {
    foregroundLens(eye, zoom, 1)
    motion.track(root, hand, i / 60, 1)
    motion.present()
    if (!i) continue
    for (const key of ['palmHistory', 'armHistory']) {
      const m = motion.uniforms[key].value.elements
      assert.ok(Math.abs(m[0] - expected) < 1e-9)
      assert.equal(m[0], m[5])
      assert.equal(m[10], 1)
    }
  }
})
