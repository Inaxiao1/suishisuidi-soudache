import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, MeshStandardMaterial, Vector3 } from 'three'
import { fieldHands } from '../src/gloves.js'
import { artMaterials } from '../src/modelArt.js'
import { library } from '../src/armory.js'
import { meleeGrip } from '../src/meleeMotion.js'

// Use the real hand skeleton and weapon meshes. Only canvas painting is skipped.
function rig() {
  const doc = globalThis.document
  const ctx = new Proxy(
    {
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      createRadialGradient: () => ({ addColorStop() {} }),
    },
    { get: (o, k) => o[k] ?? (() => {}) },
  )
  const scene = new Group()
  let animate
  try {
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
    animate = fieldHands(scene, artMaterials(), new MeshStandardMaterial())
  } finally {
    if (doc === undefined) delete globalThis.document
    else globalThis.document = doc
  }
  const hand = scene.getObjectByName('FieldRight')
  const wrist = hand.getObjectByName('Wrist')
  const forearm = scene.getObjectByName('RightForearm')
  const at = (name) => hand.getObjectByName(name).getWorldPosition(new Vector3())
  const axis = (node, i) => new Vector3().setFromMatrixColumn(node.matrixWorld, i).normalize()
  function frame(id, p = {}) {
    animate(
      {
        slot: 1,
        collection: { melee: id },
        bob: 0,
        phase: 0,
        sprint: 0,
        switching: 0,
        heal: 0,
        swayX: 0,
        swayY: 0,
        ...p,
      },
      0,
      0,
    )
    scene.updateMatrixWorld(true)
    const prop = hand.getObjectByName(library[id].code)
    const handle = prop.getWorldPosition(new Vector3())
    return {
      prop,
      handle,
      up: axis(prop, 2).negate(),
      palm: axis(wrist, 1),
      forward: axis(wrist, 0),
      edge: axis(prop, 1).negate(),
    }
  }
  return { hand, wrist, forearm, axis, at, frame }
}
const weapons = library.filter((d) => d.slot === 'melee')

test('近战右手用拇指一侧对着镜头，四指绕到握柄远侧，食指高于小指', () => {
  const { frame, at } = rig()
  for (const { id, code } of weapons) {
    const { handle, palm, forward, up, edge } = frame(id)
    assert.ok(palm.x < -0.75 && forward.z < -0.8, code + ' 手心或腕骨方向')
    assert.ok(up.y > 0.8 && edge.z < -0.55, code + ' 握柄和刃口方向')
    assert.ok(at('Index1').y > at('Little1').y + 0.04, code + ' 食指与小指朝向')
    const base = at('Thumb1'),
      tip = at('Thumb3')
    assert.ok(base.x > handle.x && tip.x < handle.x && tip.z > handle.z + 0.014, code + ' 拇指横扣近侧')
    for (const finger of ['Index', 'Middle', 'Ring', 'Little'])
      assert.ok(at(finger + '2').z < handle.z, code + ' ' + finger + ' 应从远侧包住握柄')
  }
})
test('检视、冲刺、挥砍和翻越切换均保持腕骨和握柄的相对位置', () => {
  const { frame, axis, wrist, forearm } = rig()
  const grip = new Vector3(meleeGrip.x, meleeGrip.y, 0)
  for (const { id, code } of weapons) {
    for (let i = 0; i <= 24; i++) {
      const u = i / 24
      for (const sample of [
        { sprint: 1, phase: 2 * Math.PI * u, bob: 1 },
        { inspectWeight: 1, inspectAge: 2.26 + 0.43 * u, inspectTurn: u },
        { swing: 1 - u },
      ]) {
        const { handle, up, prop, edge } = frame(id, sample)
        assert.ok(wrist.worldToLocal(handle).distanceTo(grip) < 1e-6, code + ' 手与柄分离')
        assert.ok(up.dot(axis(wrist, 2)) < -0.999, code + ' 握柄倒置')
        assert.ok(edge.dot(axis(wrist, 0)) > 0.85, code + ' 刃口朝向手腕')
        assert.ok(
          forearm.position.distanceTo(wrist.getWorldPosition(new Vector3())) < 1e-6,
          code + ' 腕部脱节',
        )
        assert.ok(prop.parent.visible)
      }
    }
    assert.ok(!frame(id, { climbTime: 0.35, contactPoint: { x: 0, y: 0.06, z: -0.45 } }).prop.parent.visible)
    assert.ok(frame(id).palm.x < -0.75, code + ' 攀爬后没有恢复握姿')
  }
})
