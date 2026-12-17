import test from 'node:test'
import assert from 'node:assert/strict'
import { trialScore, trialTargets } from '../src/trialRange.js'
import { entrance, hallSolids, lanes, deskZ, lobby } from '../src/trialLayout.js'
import { clearLine, floorAt, move } from '../src/simulation/geometry.js'

test('四个分隔位与侧廊的人偶均可见，重新进入恢复状态', () => {
  const solids = hallSolids()
  const targets = trialTargets()
  assert.equal(targets.length, 8)
  for (const [i, target] of targets.entries()) {
    if (i < lanes.length) assert.equal(target.x, lanes[i])
    const x =
      target.z > 0
        ? entrance.x
        : lanes.reduce((a, b) => (Math.abs(a - target.x) < Math.abs(b - target.x) ? a : b))
    const eye = { x, z: entrance.z, y: 1.62 }
    assert.equal(floorAt(target, solids), 0)
    for (const y of [1.26, 1.62]) {
      assert.ok(clearLine(eye, { ...target, y }, solids), `人偶 ${i + 1} 被遮挡`)
    }
  }
  targets[2].hp = 0
  targets[2].armor = 0
  const next = trialTargets()
  assert.equal(next[2].hp, 100)
  assert.equal(next[2].armor, 40)
})

test('入口横向贯通，分隔板、台面和走廊边界限制移动', () => {
  const boxes = hallSolids()
  const p = { ...entrance, y: 0 }
  const walk = (dx, dz, n = 80) => {
    for (let i = 0; i < n; i++) move(p, dx, dz, boxes)
  }
  for (const x of lanes) {
    walk((x - p.x) / 60, 0, 60)
    assert.ok(Math.abs(p.x - x) < 1e-6)
    walk(0, -0.1)
    assert.ok(p.z > deskZ && p.z < -3)
    const booth = { ...p }
    walk(0.1, 0)
    assert.ok(p.x > x && p.x < x + 1)
    Object.assign(p, booth)
    walk(0, -p.z / 60, 60)
  }
  walk(0.1, 0)
  assert.ok(p.x > lanes.at(-1) && p.x < lobby.right)
  walk(-0.1, 0, 160)
  assert.ok(p.x < 0 && p.x > lobby.left)
  walk(0, 0.1)
  assert.ok(p.z > 2 && p.z < lobby.back)
})

test('体验场统计按实际扣减累加，独立计时，复位与自动恢复互不串账', () => {
  const targets = trialTargets()
  const [left, , center] = targets
  const score = trialScore(targets)
  const zero = [0, 0, '0%', '0%', '0s']
  assert.deepEqual(score.values(), zero)
  function hit(target, healthLoss, armorLoss, zone) {
    score.recordShot()
    target.hp -= healthLoss
    target.armor -= armorLoss
    score.recordHit({ target, healthLoss, armorLoss, zone })
  }
  score.recordShot()
  hit(left, 25, 0, 'limb')
  score.step(0.2)
  hit(center, 20, 40, 'head')
  score.step(0.3)
  hit(center, 80, 0, 'body')
  assert.deepEqual(score.values(), [125, 40, '75%', '33.3%', '0.30s'])
  for (let n = 0; n < 98; n++) score.step(1 / 60)
  assert.equal(center.hp, 0)
  score.step(1 / 60)
  assert.equal(center.hp, 100)
  assert.equal(center.armor, 40)
  assert.equal(left.hp, 75)
  hit(left, 75, 0, 'body')
  assert.deepEqual(score.values(), [200, 40, '80%', '25%', '2.15s'])
  score.reset()
  score.step(2)
  assert.deepEqual(score.values(), zero)
  assert.equal(left.hp, 100)
})
