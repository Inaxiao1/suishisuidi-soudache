import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { fixTransform, visibilityRanges } from '../src/staticScene.js'

test('静态节点保留初始变换，跟随父级，子级动画仍可独立播放', () => {
  const scene = new Group(),
    trunk = new Group(),
    lid = new Group(),
    led = new Group()
  scene.add(trunk)
  trunk.add(lid)
  lid.add(led)
  trunk.position.set(3, 4, 5)
  led.position.y = 1
  for (const node of [scene, trunk, led]) fixTransform(node)
  scene.updateMatrixWorld()
  assert.deepEqual(led.matrixWorld.elements.slice(12, 15), [3, 5, 5])
  lid.position.x = 4
  scene.updateMatrixWorld()
  assert.deepEqual(led.matrixWorld.elements.slice(12, 15), [7, 5, 5])
  const drop = trunk.clone()
  drop.matrixAutoUpdate = true
  scene.add(drop)
  drop.position.z = 17
  scene.updateMatrixWorld()
  assert.equal(drop.children[0].children[0].matrixWorld.elements[14], 17)
})

test('可见距离缓存对静止、临界点、持续移动、传送与后加入物体和全量计算一致', () => {
  const ranges = visibilityRanges()
  const entries = []
  function add(x, z, r) {
    const node = { boundingSphere: { center: { x, z } } }
    ranges.add(node, r)
    entries.push({ x, z, r, node })
  }
  add(0, 0, 58)
  for (let i = 0; i < 130; i++) add(i * 3 - 132, Math.sin(i) * 120, 5 + i * 3)
  function check(x, z) {
    ranges.update({ x, z })
    for (const e of entries) assert.equal(e.node.visible, Math.hypot(e.x - x, e.z - z) < e.r)
  }
  for (const x of [46, 46, 57.99, 58, 58.01, 70, 58, 57.99, -58, 0, 427]) check(x, 0)
  for (let i = 0; i < 800; i++) check(140 - i * 0.35, Math.sin(i * 0.01) * 113)
  check(0, 0)
  add(2, 4, 5)
  check(0, 0)
})
