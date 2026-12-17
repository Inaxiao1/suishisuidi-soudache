import test from 'node:test'
import assert from 'node:assert/strict'
import { createRoom } from '../server/room.js'
import { spillwayWorld } from '../server/map.js'
import { loadProfile } from '../src/application/profile.js'
import { level } from '../src/basin.js'
import { buildings } from '../src/content/maps/index.js'
import { createPrediction } from '../src/online/prediction.js'
import { createTimeline, createGait } from '../src/online/peerMotion.js'
import { floorAt, nearRect } from '../src/simulation/geometry.js'
import { jump, advanceMovement } from '../src/simulation/locomotion.js'
import { newPlayer } from '../src/simulation/player.js'
import { command } from '../src/simulation/protocol.js'
import { encodeFrame, decodeFrame } from '../src/simulation/replication.js'
import { STEP } from '../src/simulation/timing.js'
import { findTraversal } from '../src/simulation/traversal.js'

const world = spillwayWorld()
const { solids } = world
const fresh = (spawn = { x: 0, z: 0 }) => newPlayer(loadProfile().profile, spawn)
const hall = { x: 3, z: -106.34, yaw: 0 }
const upstairs = { x: -36, z: -107.7, y: level, yaw: Math.PI }

function cuboid(z, d, h, y = 0, x = 0, w = 2) {
  return { x, y, z, w, d, h, left: x - w / 2, right: x + w / 2, top: z - d / 2, bottom: z + d / 2 }
}
function overlaps(p, boxes) {
  return (boxes.local?.(p.x, p.z) ?? boxes).some(
    (b) => nearRect(p.x, p.z, 0.319, b) && b.y + b.h > p.y + 0.04 && b.y < p.y + p.height + 0.055,
  )
}
function land(p, boxes) {
  let impacts = 0
  for (let i = 0; i < 150 && !p.ground; i++) {
    if (advanceMovement(p, boxes, STEP, {})) impacts++
    assert.equal(overlaps(p, boxes), false, '碰撞发生在第 ' + i + ' 帧')
  }
  assert.equal(p.ground, true)
  assert.equal(p.traversal, null)
  return impacts
}

test('宽台面先撑起再向前，站稳后能继续移动，中途不能二次起跳', () => {
  const p = fresh()
  const boxes = [cuboid(-1.2, 1.2, 1.45)]
  const initial = p.stamina
  assert.ok(jump(p, boxes))
  assert.equal(p.traversal.vault, false)
  assert.equal(jump(p, boxes), false)
  assert.equal(p.stamina, initial - 10)
  for (let i = 0; i < 12; i++) advanceMovement(p, boxes, STEP, { dx: 1, run: true })
  assert.equal(p.x, 0)
  assert.ok(p.y > 0 && p.y < 1.45 && p.z >= -0.28)
  assert.equal(land(p, boxes), 0)
  assert.equal(p.y, 1.45)
  assert.equal(p.crouch, 0)
  const last = p.z
  advanceMovement(p, boxes, STEP, { dz: 1 })
  assert.ok(p.z < last && p.ground)
})

test('过高、过远、背对、贴窗柱、低窗楣、对面封堵及地图边界均不触发翻越', () => {
  const sill = cuboid(-0.75, 0.3, 1)
  const wall = cuboid(-0.75, 0.3, 0.6, 2.49)
  const p = fresh()
  assert.ok(findTraversal(p, [sill, wall]).vault)
  for (const boxes of [
    [], [cuboid(-1.2, 1.2, 1.85)], [cuboid(-1.4, 0.3, 1)], [cuboid(0.75, 0.3, 1)],
    [sill, cuboid(-0.75, 0.3, 2.9, 0, 0.35, 0.2)], [sill, cuboid(-0.75, 0.3, 1, 2.13)],
    [sill, cuboid(-1.42, 0.45, 3)], [sill, cuboid(-1.42, 0.45, 0.6, 2.5)],
    [{ ...sill, boundary: true }], [{ ...sill, stairs: true }],
  ]) {
    assert.equal(findTraversal(p, boxes), null)
    const other = fresh()
    assert.ok(jump(other, boxes) && other.vy > 0)
    assert.equal(other.traversal, null)
  }
  p.stamina = 9
  assert.equal(jump(p, [sill]), false)
  assert.equal(p.ground, true)
})

test('行政中心一楼可以翻入，二楼翻出落在街面或雨棚，窗台挡住普通步行', () => {
  for (const [spawn, floor] of [[hall, 0], [upstairs, 0], [{ ...upstairs, x: -20.5 }, 3.73]]) {
    const p = fresh(spawn)
    for (let i = 0; i < 35; i++) advanceMovement(p, solids, STEP, { dz: 1 })
    assert.equal(p.y, spawn.y ?? 0)
    assert.ok(Math.abs(p.z - spawn.z) < 0.35)
    assert.ok(jump(p, solids) && p.traversal.vault)
    assert.equal(land(p, solids), 1)
    assert.ok(Math.abs(p.y - floor) < 0.001)
    assert.ok(spawn === hall ? p.z < -107.5 : p.z > -106.3)
  }
})

test('北侧独立办公室的窗外没有第二道护栏，翻出后落在院子里', () => {
  const p = fresh({ x: -40, z: -146.5, y: level, yaw: 0 })
  assert.ok(jump(p, solids) && p.traversal.vault)
  assert.equal(land(p, solids), 1)
  assert.ok(p.z < -148.32)
  assert.equal(p.y, 0)
})

// Walk all four faces, skipping furniture, window piers and disconnected floors.
// Start slightly farther away outside to account for projecting masonry.
function canCrossFacade(p, [x, z, w, d], floor, entering) {
  const inset = entering ? 0.86 : -0.64
  for (const sign of [-1, 1]) {
    const facing = entering ? -sign : sign
    for (const east of [true, false]) {
      const half = (east ? d : w) / 2
      for (let u = -half + 0.7; u < half; u += 0.43) {
        Object.assign(p, {
          x: x + (east ? sign * (w / 2 + inset) : u),
          z: z + (east ? u : sign * (d / 2 + inset)),
          y: floor * level,
          yaw: east ? -facing * Math.PI / 2 : facing === 1 ? Math.PI : 0,
          stamina: 100,
        })
        if (overlaps(p, solids) || Math.abs(floorAt(p, solids) - p.y) > 0.15) continue
        if (!findTraversal(p, solids)?.vault) continue
        jump(p, solids)
        land(p, solids)
        const outside = Math.max(Math.abs(p.x - x) - w / 2, Math.abs(p.z - z) - d / 2)
        if (entering ? outside < -0.2 : outside > 0.2) return true
      }
    }
  }
  return false
}

test('逐栋逐层至少有一处从室内翻到室外的无碰撞落点', () => {
  const p = fresh()
  for (const block of buildings) {
    for (let floor = 0; floor < (block[6] ?? 1); floor++)
      assert.ok(canCrossFacade(p, block, floor, false), block[4] + ' 号建筑的 ' + (floor + 1) + ' 层')
  }
})

test('每栋建筑都能从室外至少一处一楼窗户翻入', () => {
  const p = fresh()
  for (const block of buildings) assert.ok(canCrossFacade(p, block, 0, true), block[4])
})

test('联机由房间判定翻窗，自己和旁观者均能通过增量帧进入和退出动作', () => {
  const room = createRoom({ world, seed: 40, id: 'vault' })
  const a = room.admit('A', loadProfile().profile, 0, hall)
  const b = room.admit('B', loadProfile().profile, 0, { ...hall, z: -104 })
  function delta(peer, prev) {
    const next = peer.read()
    const decoded = decodeFrame(prev, JSON.parse(JSON.stringify(encodeFrame(prev, next))))
    assert.deepEqual(decoded, next)
    return decoded
  }
  const before = a.read(), observer = b.read()
  const p = fresh(hall)
  const prediction = createPrediction(p, solids, { x: 0, z: 0 })
  prediction.accept(before, true)
  a.send(command('vault', 1, 'jump'))
  jump(p, solids)
  prediction.impulse(1, 'jump')
  p.yaw = Math.PI
  for (let i = 0; i < 8; i++) {
    advanceMovement(p, solids, STEP, {})
    prediction.record({})
    room.step()
  }
  prediction.accept(before)
  const mid = delta(a, before), other = delta(b, observer)
  assert.equal(mid.self.traversal.step, 8)
  assert.equal(p.traversal.step, 8)
  assert.ok(Math.abs(mid.self.z - p.z) < 0.001 && Math.abs(mid.self.y - p.y) < 0.001)
  assert.equal(other.players[0].traversal, undefined)
  assert.ok(other.players[0].climbPhase > 0)
  const timeline = createTimeline()
  timeline.push(other, 0)
  const [remote] = timeline.sample(100)
  assert.ok(createGait()(remote, 100).climb.reach > 0)
  a.send(command('vault', 2, 'jump'))
  room.step()
  assert.equal(a.read().receipts.at(-1).code, 'denied')
  for (let i = 0; i < 74; i++) room.step()
  const end = delta(a, mid)
  assert.equal(end.self.traversal, null)
  assert.equal(end.self.ground, true)
  assert.ok(end.self.z < -107.5)
  assert.equal(delta(b, other).players[0].climbPhase, undefined)
})
