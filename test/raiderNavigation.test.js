import test from 'node:test'
import assert from 'node:assert/strict'
import { spillwayWorld } from '../server/map.js'
import { createRaiderNavigation, sharedNavigation, stepToCase } from '../server/raiderNavigation.js'
import { base, newPlayer } from '../src/rules.js'
import { distance, nearRect } from '../src/simulation/geometry.js'
import { inReach } from '../src/simulation/interaction.js'
import { advanceMovement } from '../src/simulation/locomotion.js'
import { STEP } from '../src/simulation/timing.js'

test('开箱前根据柜面方向收步，不推挤桌角、跨层或越过阻挡物', () => {
  const world = { inside: () => true, solids: [] }
  const p = { x: 0, z: 0, y: 0, ground: true, height: 1.69 }
  const box = { x: 0, z: -1.05, name: '工具箱', room: 'depot' }
  assert.ok(stepToCase(p, box, world) > 0)
  assert.equal(stepToCase(p, { ...box, x: 1.05, z: 0 }, world), 0)
  assert.equal(stepToCase(p, { ...box, base: 1 }, world), 0)
  assert.equal(stepToCase({ ...p, ground: false }, box, world), 0)
  world.solids.push({ left: -1, right: 1, top: -0.67, bottom: -0.36, y: 0, h: 0.8 })
  assert.equal(stepToCase(p, box, world), 0)
  assert.deepEqual([p.x, p.y, p.z], [0, 0, 0])
})

function follow(p, world, next, goal, check) {
  for (let i = 0; i < 1800; ++i) {
    const at = [p.x, p.y, p.z]
    const target = next(p, goal, 1.7)
    assert.deepEqual([p.x, p.y, p.z], at)
    assert.ok(target, '无路可走 ' + goal.id)
    const d = distance(p, target)
    if (!d) return
    p.yaw = Math.atan2(p.x - target.x, p.z - target.z)
    const input = { dz: Math.min(1, d * 0.97), run: d > 1.7 }
    for (let j = 0; j < 6; ++j) {
      advanceMovement(p, world.solids, STEP, input)
      check?.(p)
    }
  }
  assert.fail('超时 ' + goal.id)
}

test('模拟队员按真实移动规则穿越楼梯搜箱，再沿可行路线前往外围撤离口', () => {
  const world = spillwayWorld()
  const next = createRaiderNavigation(world)
  const p = newPlayer(base(), world.map.entries[0])
  const box = world.populate(42).boxes.find(b => b.id === 'yard.gallery-equipment')
  const exit = world.map.exits.find(e => e.id === 'D')
  follow(p, world, next, box)
  assert.ok(inReach(p, box, world.solids))
  assert.ok(p.y > 6)
  follow(p, world, next, exit)
  assert.ok(distance(p, exit) < 1.7 && Math.abs(p.y) < 1.1)
})

test('行政中心转向撤离时即便停在半层台阶，也从当前楼梯下楼', () => {
  const world = spillwayWorld()
  const p = newPlayer(base(), { x: 6.024, y: 7.6, z: -118.028, yaw: 3.068 })
  const exit = world.map.exits.find(e => e.id === 'C')
  follow(p, world, createRaiderNavigation(world), exit)
  assert.ok(distance(p, exit) < 1.7 && Math.abs(p.y) < 1.1)
})

test('交火移到护栏另一侧后，从新的落脚点继续前往原定的西峡出口', () => {
  const world = spillwayWorld()
  const next = createRaiderNavigation(world)
  const p = newPlayer(base(), { x: -433.05, y: 0, z: -127.93, yaw: 0 })
  const exit = world.map.exits.find(e => e.id === 'A')
  assert.ok(next(p, exit))
  // The combat controller moved the actor while route following was paused.
  Object.assign(p, { x: -436.086, z: -125.346 })
  follow(p, world, next, exit)
  assert.ok(distance(p, exit) < 1.7)
})

test('行政中心二楼护栏和隔断间能沿窄缝到达偏轴的通行格，再下楼撤离', () => {
  const world = spillwayWorld()
  const exit = world.map.exits.find(e => e.id === 'C')
  for (const z of [-116, -116.15, -116.75]) {
    const p = newPlayer(base(), { x: -3.103, y: 4.2, z, yaw: 0 })
    follow(p, world, createRaiderNavigation(world), exit)
    assert.ok(distance(p, exit) < 1.7 && Math.abs(p.y) < 1.1)
  }
})

test('被挤进西岸公寓的家具和窗台之间后，先回到室内可通行格再撤离', () => {
  const world = spillwayWorld()
  const next = createRaiderNavigation(world)
  for (const exit of world.map.exits.filter(e => ['A', 'B', 'D'].includes(e.id))) {
    const p = newPlayer(base(), { x: -102.52, y: 0, z: -13.48, yaw: 0 })
    follow(p, world, next, exit)
    assert.ok(distance(p, exit) < 1.7 && Math.abs(p.y) < 1.1)
  }
})

test('水障与实体墙需要绕行，贴墙目标不能透墙搜取', () => {
  const bank = { left: -1, right: 1, top: -4, bottom: 4, y: -0.3, h: 1.1, water: true }
  const wall = { left: 4, right: 4.2, top: -3, bottom: 3, y: 0, h: 3 }
  const world = { solids: [bank, wall], inside: () => true }
  const next = createRaiderNavigation(world)
  const p = newPlayer(base(), { x: -5, z: 0 })
  const box = { id: 'desk', x: 5, z: 0, contents: ['ammo'] }
  follow(p, world, next, box, (actor) => assert.ok(!nearRect(actor.x, actor.z, 0.31, bank)))
  assert.ok(p.x > wall.right && inReach(p, box, world.solids))
})

test('无解或长期卡住时放弃目标，有限搜索不会污染下一次地图导航', () => {
  const blocked = { solids: [{ left: -1, right: 1, top: -50, bottom: 50, y: 0, h: 3 }], inside: () => true }
  const p = newPlayer(base(), { x: -6, z: 0 })
  const next = createRaiderNavigation(blocked)
  assert.equal(next(p, { x: 8, z: 0 }), null)
  let target
  for (let i = 0; i < 9; i++) target = next(p, { x: -17, z: 3 })
  assert.equal(target, null)
  const world = spillwayWorld()
  const nav = sharedNavigation(world.solids)
  assert.equal(sharedNavigation(world.solids), nav)
  const start = world.map.entries[0], end = world.map.exits[0]
  assert.deepEqual(nav.route(start, end, null, 1), [])
  assert.ok(nav.route(start, end).length)
})
