import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  base,
  buy,
  newPlayer,
  prepare,
  sell,
  settle,
  slots,
  worth,
  move,
  floorAt,
  rayBlock,
  clearLine,
  navigation,
} from '../src/rules.js'

test('撤离带回背包和保险格，达到合约目标只发一次奖励', () => {
  const profile = base(),
    p = newPlayer(profile)
  p.bag = ['plate', 'drive']
  p.safe = 'gold'
  const report = settle(profile, p, true)
  assert.equal(report.bonus, 6500)
  assert.equal(report.value, worth(['plate', 'drive', 'gold']))
  assert.deepEqual(profile.stash, ['plate', 'drive', 'gold'])
  assert.equal(profile.credits, 16500)
  assert.equal(profile.mission, 1)
  assert.equal(settle(profile, newPlayer(profile), true).bonus, 0)
})
test('失利仅保留保险格，不推进合约', () => {
  const profile = base(),
    p = newPlayer(profile)
  p.bag = ['gold', 'gold', 'gold']
  p.safe = 'pass'
  const report = settle(profile, p, false)
  assert.equal(report.bonus, 0)
  assert.deepEqual(profile.stash, ['pass'])
  assert.equal(profile.total, 8450)
  assert.equal(profile.runs, 1)
  assert.equal(profile.wins, 0)
})
test('整备仅接受补给和门卡，不能超载，已带入物品不能重复出售', () => {
  const profile = base()
  profile.stash = ['pass', 'plate', 'ammo', 'aid', 'core']
  assert.ok(!prepare(profile, 4))
  for (let i = 0; i < 3; i++) assert.ok(prepare(profile, 0))
  assert.equal(slots(profile.prepared), 4)
  assert.ok(!prepare(profile, 0))
  assert.equal(sell(profile, 'all'), worth(['aid', 'core']))
  const p = newPlayer(profile)
  profile.prepared.length = 0
  assert.deepEqual(p.bag, ['pass', 'plate', 'ammo'])
  assert.equal(sell(profile, 'all'), 0)
})
test('升级有资金与等级上限，局内重新配装会继承', () => {
  const profile = base()
  assert.ok(!buy(profile, 0))
  profile.credits = 100000
  for (let level = 1; level <= 3; level++) {
    assert.ok(buy(profile, 0))
    assert.equal(newPlayer(profile).capacity, 12 + 4 * level)
  }
  assert.ok(!buy(profile, 0))
  assert.equal(profile.credits, 28000)
})
const solid = (left, right, top, bottom, h = 2, y = 0) => ({ left, right, top, bottom, h, y })
test('墙挡住视线，管廊下方可以通行', () => {
  const origin = { x: 0, y: 1.65, z: 0 },
    goal = { x: 0, y: 1.55, z: -12 }
  const walls = [solid(-4, 4, -7, -6), solid(-4, 4, -3, -2, 1.2, 5.6)]
  assert.equal(rayBlock(origin, { x: 0, y: 0, z: -1 }, walls), 6)
  assert.ok(!clearLine(origin, goal, walls))
  assert.ok(clearLine(origin, goal, walls.slice(1)))
  assert.ok(clearLine(origin, { ...goal, x: 11 }, walls))
})
test('地面移动受掩体约束，悬空时可越过低矮物体', () => {
  const boxes = [solid(1, 2, -4, 4, 0.6)]
  const p = { x: 0, z: 0, y: 0 }
  for (let i = 0; i < 20; i++) move(p, 0.08, 0, boxes, 0.3)
  assert.equal(p.x, 0.7)
  p.y = 0.8
  for (let i = 0; i < 10; i++) move(p, 0.08, 0, boxes, 0.3)
  assert.equal(floorAt(p, boxes), 0.6)
})
test('楼梯能逐级走上，不能从侧面穿上高台', () => {
  const stairs = Array.from({ length: 35 }, (_, j) => ({
    ...solid(j * 0.323, (j + 1) * 0.323, -1, 1, 0.196 * (j + 1)),
    stairs: true,
  }))
  const p = { x: -0.5, z: 0, y: 0, ground: true }
  for (let i = 0; i < 145; i++) {
    move(p, 0.08, 0, stairs)
    p.y = floorAt(p, stairs)
  }
  assert.ok(Math.abs(p.y - 6.86) < 0.001)
  const blocked = { x: 10, z: -1.5, y: 0, ground: true }
  for (let i = 0; i < 15; i++) move(blocked, 0, 0.05, stairs)
  assert.ok(blocked.z < -1.3)
})
test('绕开墙体，封闭目标不可达', () => {
  const to = { x: 2, z: 0 },
    from = { x: -2, z: 0 }
  assert.ok(
    navigation([solid(-0.5, 0.5, -2, 2)])
      .route(from, to)
      .some((n) => n.z > 2 || n.z < -2),
  )
  assert.equal(navigation([solid(-0.5, 0.5, -43, 43)]).route(from, to).length, 0)
})
