import test from 'node:test'
import assert from 'node:assert/strict'
import { trialScore, trialTargets } from '../src/trialRange.js'
import { entries } from '../src/basin.js'
import { spillwayWorld } from '../server/map.js'
import { clearLine } from '../src/simulation/geometry.js'

test('体验场五个计分牌在真实货场内可见，每次进入独立重建', () => {
  const { solids } = spillwayWorld()
  const targets = trialTargets(solids)
  const origin = { ...entries[0], y: 1.62 }
  assert.deepEqual(
    targets.map((t) => Math.round(Math.hypot(t.x - origin.x, t.z - origin.z))),
    [4, 6, 10, 17, 42],
  )
  for (const target of targets) {
    assert.equal(target.y, 0)
    for (const offset of [-0.28, 0.28]) {
      for (const h of [0.15, 1, 1.8])
        assert.ok(clearLine(origin, { x: target.x + offset, z: target.z, y: h }, solids))
    }
  }
  targets[2].hp = 0
  targets[2].armor = 0
  const next = trialTargets(solids)
  assert.equal(next[2].hp, 100)
  assert.equal(next[2].armor, 40)
})

test('地图变化遮挡某个插槽时自动跳过冲突的计分牌', () => {
  const solids = [{ left: -0.55, right: -0.4, y: 0, h: 2.4, top: 24, bottom: 25 }]
  const targets = trialTargets(solids)
  assert.equal(targets.length, 4)
  assert.ok(!targets.some((t) => t.maxArmor === 40))
})

test('体验场统计按实际扣减累加，独立计时，复位与自动恢复互不串账', () => {
  const targets = trialTargets([])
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
