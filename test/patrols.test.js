import test from 'node:test'
import assert from 'node:assert/strict'
import { spillwayWorld } from '../server/map.js'
import { makePatrols } from '../server/patrols.js'
import { observe, watchDirection } from '../server/patrolMind.js'
import { dispatch } from '../src/dispatch.js'
import { SpatialGrid } from '../src/simulation/spatial.js'
import { nearRect } from '../src/simulation/geometry.js'
import { loadProfile } from '../src/application/profile.js'
import { newPlayer } from '../src/simulation/player.js'
import { advanceMovement, jump } from '../src/simulation/locomotion.js'
import { STEP, TICK_HZ } from '../src/simulation/timing.js'

const actor = (x, z) => ({ x, z, y: 0, vx: 0, vz: 0, sprint: 0, crouch: 0, ground: true, height: 1.69 })
const guard = () => ({ ...actor(0, 0), mode: 'patrol', yaw: 0, listen: 0, wait: 0 })
const wall = { x: 0, z: -2, y: 0, w: 5, d: 0.4, h: 3, left: -2.5, right: 2.5, top: -2.2, bottom: -1.8 }
const scan = (g, people, boxes = [], tick = 6) => observe(g, people, { tick, radius: 120 }, boxes)

test('巡查停下时朝向门洞，门被挡住就看另一条通路', () => {
  const g = guard()
  const openings = [{ ...wall, right: -0.44 }, { ...wall, left: 0.44 }]
  assert.equal(watchDirection(g, openings), 0)
  const room = [wall, { ...wall, left: -2, right: -1.8, top: -2, bottom: 2 },
    { ...wall, top: 1.8, bottom: 2 }]
  assert.ok(Math.sin(watchDirection(g, room)) < -0.7)
})

test('安静绕背不会被直接锁定，隔墙奔跑只留下粗略的调查位置', () => {
  const g = guard()
  const p = actor(0.6, 4)
  scan(g, [p])
  assert.equal(g.mode, 'patrol')
  p.z = -4
  scan(g, [p], [wall])
  assert.equal(g.mode, 'patrol')
  Object.assign(p, { vx: 4, sprint: 1 })
  scan(g, [p], [wall], 12)
  assert.equal(g.mode, 'investigate')
  assert.equal(g.target, null)
  assert.deepEqual(g.seen, { x: 0, y: 0, z: -5 })
  Object.assign(p, { x: 1.85, z: -5.1, sprint: 0 })
  scan(g, [p], [wall], 18)
  assert.equal(g.seen.x, 0)
  assert.equal(g.seen.z, -5)
})

test('跨楼层和远处的脚步不会拉走巡逻员，过期的声音不重复调查', () => {
  const g = guard(), p = { ...actor(0, -4), y: 4.2, sprint: 1, vx: 5 }
  const floor = { ...wall, y: 4, h: 0.2, d: 8, top: -6, bottom: 2 }
  scan(g, [p], [floor])
  assert.equal(g.mode, 'patrol')
  Object.assign(p, { y: 0, z: 15 })
  scan(g, [p])
  assert.equal(g.mode, 'patrol')
  p.z = -15
  scan(g, [p])
  assert.equal(g.mode, 'track')
  const other = guard()
  Object.assign(p, { z: 15, audible: 26, firedAt: 1 })
  scan(other, [p], [], 13)
  assert.equal(other.mode, 'patrol')
  p.firedAt = 14
  scan(other, [p], [], 18)
  assert.equal(other.mode, 'investigate')
  assert.equal(other.target, null)
})

test('身后静止或蹲行不会自动暴露，开箱、换弹和急救声只触发一次近距离调查', () => {
  const p = actor(0, 2)
  for (const motion of [{}, { crouch: 1, vx: 1.6 }]) {
    const g = guard()
    scan(g, [{ ...p, ...motion }])
    assert.equal(g.mode, 'patrol')
  }
  for (const event of [{ searching: true }, { reload: 1 }, { heal: 1 }, { switching: 1 }]) {
    const noisy = { ...p, ...event, actionTick: 1 }
    const g = guard()
    scan(g, [noisy])
    assert.equal(g.mode, 'investigate')
    assert.equal(g.target, null)
    const late = guard()
    scan(late, [noisy], [], 12)
    assert.equal(late.mode, 'patrol')
  }
})

test('相近目标交错时保持关注，视线被阻挡后记忆不再随人移动', () => {
  const a = actor(0, -9), b = actor(1, -10), g = guard()
  scan(g, [a, b])
  assert.equal(g.target, a)
  b.z = -8
  scan(g, [b, a], [], 12)
  assert.equal(g.target, a)
  a.x = 1.2
  scan(g, [a], [wall], 18)
  assert.equal(g.mode, 'investigate')
  assert.equal(g.target, null)
  assert.deepEqual(g.seen, { x: 0, y: 0, z: -9 })
  scan(g, [b], [], 24)
  assert.equal(g.target, b)
})

const { solids } = spillwayWorld()
function room() {
  const state = { tick: 0, actors: new SpatialGrid(), radius: 120 }
  const team = makePatrols(state, solids, dispatch(34))
  const bots = state.actors.around({ x: 0, z: 0 }, 2000)
  return {
    bots,
    actors: state.actors,
    step(people) {
      state.tick++
      team.advance(people, [])
    },
  }
}

test('近距离会移步和停顿，丢失目标后调查、环顾，再恢复巡逻', () => {
  const { bots, step } = room()
  const g = bots[0]
  Object.assign(g, { x: 16, z: -100, yaw: -Math.PI / 2, way: [actor(16, -100), actor(27, -100)] })
  const p = actor(24, -100), humans = new Set([p])
  let side = 0, stopped = 0
  for (let i = 0; i < 220; i++) {
    step(humans)
    side = Math.max(side, Math.abs(g.z + 100))
    if (i > 60 && Math.hypot(g.vx, g.vz) < 0.12) stopped++
  }
  assert.equal(g.mode, 'track')
  assert.ok(side > 0.65 && stopped > 3)
  p.x = 87
  const modes = new Set()
  for (let i = 0; i < TICK_HZ * 8; i++) {
    step(humans)
    modes.add(g.mode)
    if (g.seen) assert.equal(g.seen.x, 24)
  }
  assert.deepEqual([...modes], ['investigate', 'search', 'patrol'])
  assert.equal(g.seen, null)
})

test('实际地图巡逻不会被网格终点、台阶或近距离目标永久卡住', () => {
  const { bots, step } = room()
  const people = new Set()
  for (const g of bots) {
    if (![...people].some(p => Math.hypot(p.x - g.x, p.z - g.z) < 100))
      people.add({ ...actor(g.x - 55, g.z), crouch: 1, height: 1.09 })
  }
  const paused = new Int32Array(bots.length)
  for (let tick = 0; tick < TICK_HZ * 60; tick++) {
    step(people)
    for (const [index, g] of bots.entries()) {
      if (!g.awake) continue
      paused[index] = Math.hypot(g.vx, g.vz) < 0.006 ? paused[index] + 1 : 0
      if (paused[index] > 5.5 * TICK_HZ) assert.fail(g.id + ' 长时间停滞')
      if (tick % 6 !== g.phase) continue
      const blocked = solids.local(g.x, g.z).some((b) =>
        !b.stairs && b.y + b.h > g.y + 0.046 && b.y < g.y + 1.65 && nearRect(g.x, g.z, 0.318, b),
      )
      assert.equal(blocked, false, g.id)
    }
  }
})

test('目睹翻窗后独立判断能否跟随，临街高窗和被占用的落点不可跳下', () => {
  for (const [floor, occupied] of [[0, false], [4.2, false], [0, true]]) {
    const { bots, actors, step } = room()
    const player = newPlayer(loadProfile().profile, floor
      ? { x: -36, z: -107.7, y: floor, yaw: Math.PI }
      : { x: 3, z: -106.34, y: 0, yaw: 0 })
    const humans = new Set([player])
    const origin = { x: player.x, y: floor, z: player.z + 2.2 * Math.cos(player.yaw), yaw: player.yaw }
    const g = bots[0]
    Object.assign(g, origin, { way: [origin, { ...origin, x: origin.x + 2 }] })
    actors.update(g)
    if (occupied) actors.update({ ...actor(3, -107.92), id: 'other' })
    let witnessed = false, followed = false
    for (let i = 0; i < 190; i++) {
      if (i === 18) assert.ok(jump(player, solids) && player.traversal.vault)
      advanceMovement(player, solids, STEP, { dz: i > 58 && i < 135 ? 1 : 0 })
      actors.update(player)
      step(humans)
      witnessed ||= !!g.crossing
      followed ||= !!g.traversal
      if (g.traversal) {
        assert.equal(g.target, null)
        assert.ok(g.traversal.vault && !g.ground)
      }
    }
    assert.ok(witnessed)
    assert.equal(followed, !floor && !occupied)
    assert.ok(g.ground && g.y === floor)
    if (followed) assert.ok(g.z < -107.5)
  }
})
