import test from 'node:test'
import assert from 'node:assert/strict'
import { makePatrols } from '../server/patrols.js'
import { planSpawns } from '../server/placements.js'
import { patrolDuty } from '../server/patrolDuty.js'
import { callBackup, observe } from '../server/patrolMind.js'
import { advancePatrol } from '../server/patrolMotion.js'
import { resolveContact, sweepContacts } from '../server/contest.js'
import { sharedNavigation } from '../server/raiderNavigation.js'
import { spillwayWorld } from '../server/map.js'
import { dispatch } from '../src/dispatch.js'
import { patrols } from '../src/content/maps/patrols.js'
import { armorBonus, gearId, validGear, gearOf } from '../src/kitCatalog.js'
import { validUid } from '../src/equipmentCopies.js'
import { SpatialGrid } from '../src/simulation/spatial.js'
import { distance, nearRect } from '../src/simulation/geometry.js'
import { TICK_HZ } from '../src/simulation/timing.js'
import { openContainer } from '../src/simulation/loot.js'
const { solids } = spillwayWorld()
function setup(seed = 34) {
  const state = { actors: new SpatialGrid(), tick: 0, radius: 120, traces: [] }
  const team = makePatrols(state, solids, dispatch(seed))
  const guards = state.actors.around({ x: 0, z: 0 }, 2000)
  return { state, team, guards }
}

test('货场两翼守卫巡查内道时不会直接锁定出生队形的前排', () => {
  const seats = planSpawns(spillwayWorld(), 3, { squadEntries: [0, 0, 0] })
  const squad = new Set(seats.map(({ spawn }) => ({
    ...spawn, height: 1.69, crouch: 0, ground: true, vx: 0, vz: 0, hp: 100,
  })))
  // West loading lane, west containers and the eastern sentry facing the entry.
  for (const seed of [355691, 103, 426921]) {
    const { state, team, guards } = setup(seed)
    for (state.tick = 1; state.tick <= 30 * TICK_HZ; state.tick++) {
      team.advance(squad)
      const watcher = guards.find(g => g.target)
      if (watcher) assert.fail(`${watcher.id} 在第 ${state.tick} 帧直接锁定了入场点`)
    }
    assert.equal(state.traces.length, 0)
    assert.ok(guards.some(g => g.awake && g.index !== 1))
  }
})

test('外围、常规、重点楼宇与核心守卫装备分级，防护来自实际装备，随班次变化', () => {
  const { guards } = setup()
  assert.deepEqual(new Set(guards.map(g => g.rank)), new Set([0, 1, 2, 3]))
  const light = guards[0]
  assert.equal(light.armor, 0)
  const core = guards.filter(g => g.rank === 3)
  assert.ok(core.some(g => g.y < 0) && core.some(g => g.y > 7))
  for (const g of guards) {
    assert.ok(validGear(gearOf(g)))
    assert.equal(g.armor, armorBonus(g.gear, g.condition))
    assert.ok(g.bag.length && g.ammo === g.magSize)
  }
  for (const g of core) {
    assert.ok(g.gear.vest >= 3 && g.gear.helmet >= 3)
    assert.ok(g.duty.reaction < light.duty.reaction && g.duty.error < light.duty.error)
    assert.ok(g.duty.watch > light.duty.watch && g.bag.length > light.bag.length)
  }
  const roll = seed => patrolDuty(patrols[10], false, seed)
  assert.deepEqual(roll(27), roll(27))
  assert.notDeepEqual(roll(28), roll(27))
})

test('守卫阵亡只生成一个背包，装具、耐久、枪的配件及剩余物资一一对应', () => {
  const { state, team, guards } = setup()
  const g = guards.find(q => q.rank === 3)
  const shooter = { slot: 0, hits: 0, kills: 0, botKills: 0, x: g.x - 4, z: g.z }
  resolveContact({ from: shooter, to: g, points: 10, armorPoints: 15 }, 1)
  assert.ok(g.condition.helmet < 100 && g.condition.vest < 100)
  resolveContact({ from: shooter, to: g, points: 500, armorPoints: 0 }, 2)
  const drops = []
  team.collect(box => drops.push(box))
  team.collect(box => drops.push(box))
  assert.equal(shooter.botKills, 1)
  assert.equal(drops.length, 1)
  assert.ok(!state.actors.around(g, 1).includes(g))
  const [pack] = drops
  openContainer(pack)
  for (const slot of ['weapon', 'helmet', 'vest', 'rig', 'pack']) {
    const i = pack.layout.contents.findIndex(it => it.lootAt?.slot === slot)
    assert.equal(pack.contents[i], gearId(slot, g.gear[slot]))
    const copy = pack.layout.contents[i]
    assert.ok(validUid(copy.uid) && copy.bound && !copy.brought)
    if (g.condition[slot]) assert.equal(copy.condition, g.condition[slot])
    if (slot === 'weapon') {
      assert.equal(copy.attached.optic.id, gearId('optic', g.gear.optic))
      assert.ok(validUid(copy.attached.optic.uid))
    }
  }
  assert.deepEqual(pack.contents.filter((_, i) => !pack.layout.contents[i].lootAt?.slot).sort(), [...g.bag].sort())
})

test('高阶守卫在短距离横移中保持低姿，遇到遮挡和近身目标才重新站起', () => {
  const { guards } = setup()
  const g = guards.find(g => g.rank >= 2)
  const state = { actors: new SpatialGrid(), tick: 0 }
  const contact = { x: 0, y: 0, z: -10, height: 1.69, ground: true }
  Object.assign(g, { x: 0, y: 0, z: 0, yaw: 0, mode: 'track', target: contact, seen: contact })
  const boxes = []
  const step = () => advancePatrol(g, null, boxes, { ...state, tick: ++state.tick }, distance(g, contact))
  for (let n = 0; n < TICK_HZ * 3; n++) {
    step()
    if (n > 18) assert.ok(g.crouch > 0.9)
  }
  assert.ok(Math.abs(g.x) > 0.1, '实际向侧面移动')
  boxes.push({ left: -9, right: 9, top: -1.6, bottom: -1.5, y: 0, h: 1.26 })
  for (let n = 0; n < 20; n++) step()
  assert.ok(g.crouch < 0.1)
  boxes.length = 0
  for (let n = 0; n < 20; n++) step()
  assert.ok(g.crouch < 0.1, '刚离开窗沿不立即又蹲下')
  contact.z = -2
  for (let n = 0; n < 90; n++) step()
  assert.ok(g.crouch < 0.1)
})

test('守卫换弹消耗备弹和背包补给，弹尽后不会自动补满', () => {
  const { state, team, guards } = setup()
  const g = guards[0]
  const people = new Set([{ x: g.x + 65, z: g.z, y: 0, crouch: 0, height: 1.65, sprint: 0 }])
  const step = n => {
    for (let i = 0; i < n; i++) {
      state.tick++
      team.advance(people)
    }
  }
  g.ammo = 0
  g.reserve = 4
  g.bag = ['wire']
  step(160)
  assert.equal(g.ammo, 4)
  assert.equal(g.reserve, 0)
  g.ammo = 0
  step(160)
  assert.equal(g.ammo, 0)
  assert.equal(g.reload, 0)
  g.bag.push('ammo')
  step(160)
  assert.deepEqual(g.bag, ['wire'])
  assert.equal(g.ammo, Math.min(30, g.magSize))
  assert.equal(g.ammo + g.reserve, 30)
})

test('多层楼宇巡查走完室内实际路点，走楼梯换层，不穿过墙体和柜子', () => {
  const { state, guards } = setup()
  const grid = sharedNavigation(solids)
  const multi = guards.filter(g => g.way.some(p => p.y === 4.2) && g.way.some(p => p.y === 0))
  assert.ok(multi.length >= 22)
  for (const g of multi) {
    const seen = new Set()
    for (state.tick = 1; state.tick < TICK_HZ * 190 && seen.size < g.way.length; state.tick++) {
      const index = g.index, next = g.way[index], y = g.y
      advancePatrol(g, grid, solids, state, Infinity)
      if (g.index !== index && distance(g, next) < 1 && Math.abs(g.y - next.y) < 0.4) seen.add(index)
      assert.ok(Math.abs(g.y - y) < 0.28)
      if (state.tick % 6 === 0) assert.ok(!solids.local(g.x, g.z).some(b =>
        !b.stairs && b.y + b.h > g.y + 0.046 && b.y < g.y + 1.65 && nearRect(g.x, g.z, 0.318, b)), g.id)
    }
    assert.equal(seen.size, g.way.length, g.id)
  }
})

test('支援通知只留同层队友的位置，隔层不响应，隔墙不凭通知锁人', () => {
  const actors = new SpatialGrid()
  const state = { actors, tick: 90, radius: 120 }
  const guard = (x, y = 0) => ({ bot: true, hp: 100, mode: 'patrol', rank: 2, x, y, z: 0,
    phase: 0, yaw: 0, listen: 0, height: 1.69, crouch: 0 })
  const leader = guard(0), up = guard(1, 4.2), local = guard(4), other = guard(6)
  for (const g of [leader, up, local, other]) actors.update(g)
  callBackup(leader, state, [])
  assert.ok(!other.call && !up.call)
  assert.deepEqual(local.call.point, { x: 0, y: 0, z: 0 })
  leader.x += 8
  const wall = [{ left: -10, right: 10, top: -4, bottom: -3, y: 0, h: 4 }]
  const person = { ...guard(4), bot: false, z: -8 }
  observe(local, [person], state, wall)
  assert.equal(local.mode, 'patrol')
  state.tick += 18
  observe(local, [person], state, wall)
  assert.equal(local.mode, 'investigate')
  assert.equal(local.target, null)
  assert.deepEqual(local.seen, { x: 0, y: 0, z: 0 })
})

test('守卫从自身物品消耗急救包，开火消耗弹匣，射线遇到友军停止', () => {
  const { state, team, guards } = setup()
  const g = guards[0]
  g.hp = 30
  g.bag = ['wire', 'aid']
  const watcher = { x: g.x, z: g.z + 58, y: 0, crouch: 0, height: 1.69, sprint: 0 }
  const people = new Set([watcher])
  state.tick = 180
  for (let i = 0; i < 150; i++) {
    state.tick++
    team.advance(people)
  }
  assert.equal(g.hp, 85)
  assert.deepEqual(g.bag, ['wire'])
  const target = { ...watcher, x: g.x, z: g.z - 2, hp: 100, ground: true }
  g.yaw = 0
  state.actors.update(target)
  people.clear()
  people.add(target)
  state.traces.length = 0
  for (let t = 0; t < 150 && g.ammo === g.magSize; t++) {
    state.tick++
    team.advance(people)
  }
  assert.equal(g.ammo, g.magSize - 1)
  const trace = state.traces.find(t => t.from === g)
  assert.ok(trace?.stats.speed > 0)
  state.traces = [trace]
  const { x, y, z } = trace.origin
  trace.dir = { x: 0, y: 0, z: -1 }
  state.actors.update({ bot: true, hp: 100, x, y: y - 1, z: z - 0.6, height: 1.7 })
  const hits = []
  sweepContacts(state, [], hits)
  assert.deepEqual(hits, [])
  assert.equal(state.traces.length, 0)
})
