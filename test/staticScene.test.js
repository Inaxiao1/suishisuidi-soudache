import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { fixTransform, freezeSubtree, spatialSectors, visibilityRanges } from '../src/staticScene.js'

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

test('freezeSubtree 烘焙世界矩阵并跳过后续子树递归', () => {
  const root = new Group(),
    branch = new Group(),
    leaf = new Group()
  branch.position.set(2, 3, 4)
  leaf.position.set(1, 0, -2)
  root.add(branch)
  branch.add(leaf)
  freezeSubtree(root)
  assert.deepEqual(leaf.matrixWorld.elements.slice(12, 15), [3, 3, 2])
  assert.equal(root.matrixAutoUpdate, false)
  assert.equal(branch.matrixAutoUpdate, false)
  assert.equal(leaf.matrixAutoUpdate, false)
  branch.position.set(99, 0, 0)
  root.updateMatrixWorld(true)
  assert.deepEqual(leaf.matrixWorld.elements.slice(12, 15), [3, 3, 2])
})

test('spatialSectors 分区冻结静态子节点并按距离 conservative 显隐', () => {
  const root = new Group()
  const near = new Group(),
    far = new Group()
  const sectors = spatialSectors(root, 100)
  sectors.add(near, 10, 10, 50)
  sectors.add(far, 420, 420, 50)
  sectors.finish()
  assert.equal(root.children.length, 2)
  sectors.update({ x: 0, z: 0 })
  assert.equal(near.parent.visible, true)
  assert.equal(far.parent.visible, false)
  // Small move below 3m gate keeps cached visibility.
  sectors.update({ x: 1, z: 1 })
  assert.equal(near.parent.visible, true)
  assert.equal(far.parent.visible, false)
  sectors.update({ x: 400, z: 400 })
  assert.equal(near.parent.visible, false)
  assert.equal(far.parent.visible, true)
})
