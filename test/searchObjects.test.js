import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { createRoom } from '../server/room.js'
import { spillwayWorld } from '../server/map.js'
import { loadProfile } from '../src/application/profile.js'
import { command } from '../src/simulation/protocol.js'
import { inReach } from '../src/simulation/interaction.js'
import { caseTitle, furnishing, searchPoint } from '../src/content/maps/furnishing.js'
import { poseSearchObject, updateSearchObject } from '../src/searchObjects.js'
import { validateGeometry } from '../src/content/maps/geometry.js'

const world = spillwayWorld()
const { map, solids } = world
const fixtures = [
  ['field.6.76:-129:0', '一件衣服', 'pocket', 6.19, 0, -127.46],
  ['field.0:-113.85:4.2', '电脑机箱', 'panel', 7.4, 4.2, -109.56],
  ['admin.boardroom', '档案匣', 'drawer', 3.39, 8.4, -115.77],
  ['admin.accounts', '便携电脑', 'screen', 3.5, 4.2, -119.61],
]
for (const [box, title, motion, x, y, z] of fixtures) {
  test(title + '的可视位置、多人搜索、取走与重连状态一致', () => {
    const c = map.containers.find((c) => c.id === box)
    assert.equal(caseTitle(c), title)
    assert.equal(furnishing(c).motion, motion)
    const spawn = { x, y, z, height: 1.65 }
    assert.equal(inReach(spawn, c, solids), true)
    assert.equal(inReach({ ...spawn, y: y + 4.2 }, c, solids), false)
    const obj = solids.find((b) => b.socket === box)
    assert.ok(inReach(spawn, c, [obj]))
    assert.ok(!inReach(spawn, c, [obj, { ...obj, socket: 'adjacent' }]))
    const barrier = {
      left: x - 2,
      right: x + 2,
      top: (z + c.z) / 2 - 0.05,
      bottom: (z + c.z) / 2 + 0.05,
      y,
      h: 2.8,
    }
    assert.ok(!inReach(spawn, c, [obj, barrier]))
    assert.equal(searchPoint(c).socket, box)
    let seed = 0
    while (seed < 50 && world.populate(seed).boxes.find((b) => b.id === box).contents.length < 2) seed++
    assert.ok(seed < 50)
    const room = createRoom({ world, id: 'office', seed })
    const [a, b] = ['A', 'B'].map((actor) => room.admit(actor, loadProfile().profile, 0, spawn))
    const send = (client, n, type, extra = {}) =>
      assert.equal(client.send(command('office', n, type, { box, ...extra })), 'queued')
    send(a, 1, 'open')
    room.step()
    assert.equal(b.read().containers.find((q) => q.id === box)?.opened, true)
    assert.equal(b.read().search, null)
    send(b, 1, 'open')
    for (let i = 0; i < 300; i++) room.step()
    const before = a.read().search
    assert.ok(before.items.length >= 2)
    assert.deepEqual(b.read().search, before)
    for (const client of [a, b]) send(client, 2, 'take', { index: 0, revision: before.revision })
    room.step()
    assert.deepEqual([a, b].map((c) => c.read().receipts.at(-1).code).sort(), ['ok', 'stale'])
    const rest = b.read().search
    assert.equal(rest.total, before.total - 1)
    const view = room
      .connect('B')
      .read()
      .containers.find((q) => q.id === box)
    assert.equal(view.revision, rest.revision)
    assert.equal(view.opened, true)
  })
}

test('固定物件碰撞必须对应唯一编号和真实尺寸，不能通过同尺寸替换编号', () => {
  const sample = { mapId: map.id, version: map.version, boxes: solids.slice(), steps: solids.terrain.steps }
  const i = sample.boxes.findIndex((b) => b.socket === 'admin.boardroom')
  const original = sample.boxes[i]
  const w = original.w + 0.01
  sample.boxes[i] = { ...original, w, left: original.x - w / 2, right: original.x + w / 2 }
  assert.throws(() => validateGeometry(sample, map), /尺寸/)
  for (const socket of [null, 'made-up', 'admin.accounts']) {
    sample.boxes[i] = { ...original, socket }
    assert.throws(() => validateGeometry(sample, map), /物资箱/)
  }
})

test('每种搜索动作可从初始状态独立地打开、收回和重置', () => {
  const motions = new Set(map.containers.map((c) => furnishing(c).motion))
  assert.equal(motions.size, 6)
  for (const motion of motions) {
    const c = { motion, lid: new Group(), opened: true }
    const position = () => [...c.lid.position.toArray(), ...c.lid.quaternion.toArray()]
    poseSearchObject(c, 0)
    const start = position()
    updateSearchObject(c, 1 / 60)
    assert.ok(c.openProgress > 0 && c.openProgress < 1)
    for (let i = 0; i < 130; i++) updateSearchObject(c, 1 / 60)
    assert.equal(c.openProgress, 1)
    assert.notDeepEqual(position(), start)
    c.opened = false
    for (let i = 0; i < 130; i++) updateSearchObject(c, 1 / 60)
    assert.deepEqual(position(), start)
  }
})
