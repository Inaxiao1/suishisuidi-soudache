import test from 'node:test'
import assert from 'node:assert/strict'
import {
  candidateHit,
  grades,
  gunInfo,
  matrix,
  patterns,
  simulate,
  survey,
  tiers,
  weapons,
  zones,
} from '../tools/balance/combat.mjs'
import { duels, economy, supply } from '../tools/balance/audit.mjs'
import { armorBonus } from '../src/kitCatalog.js'
import { gameImpact } from '../src/simulation/fieldEffects.js'
import { resolveContact } from '../src/simulation/room/contest.js'
import { characterOf } from '../src/content/characters.js'

const starter = { weapon: 1 }

test('离线评估所用的现行伤害与房间逐发结算一致，含混合部位与残甲', () => {
  for (const { gear } of weapons)
    for (const grade of grades)
      for (const [vest, helmet, life, distance] of [
        [0, 0, 100, 10],
        [4, 4, 100, 10],
        [6, 0, 50, 80],
        [0, 3, 100, 30],
        [2, 5, 1, 10],
      ]) {
        const from = { gear, slot: gear.weapon ? 0 : 2, hits: 0, kills: 0, x: 0, z: 0 }
        const condition = { vest: life, helmet: life }
        const to = {
          hp: characterOf({}).maxHp,
          gear: { vest, helmet },
          condition,
          armor: armorBonus({ vest, helmet }, condition),
          x: 0,
          z: distance,
          yaw: 0,
        }
        const { stats } = gunInfo(gear)
        const s = simulate({ gear, vest, helmet, life, distance, grade, pattern: 'mixed', trace: true })
        for (const [i, shot] of s.history.entries()) {
          const zone = patterns.mixed[i % patterns.mixed.length]
          resolveContact(
            {
              from,
              to,
              zone,
              precise: zone === 'head',
              ...gameImpact(stats, distance, zone),
              ammoLevel: grade,
            },
            i + 1,
          )
          assert.equal(to.hp, shot.hp)
          assert.equal(to.armor, shot.total)
          if (i + 1 < s.count) assert.ok(to.hp > 0)
        }
        assert.equal(to.hp, 0)
      }
})

test('候选规则只消耗对应部位的防具，最后一点耐久不会抵掉整发伤害', () => {
  for (const zone of zones)
    for (const grade of grades) {
      const {
        history: [hit],
      } = simulate({ gear: starter, grade, pattern: zone, trace: true, candidate: true, helmet: 3, vest: 4 })
      const head = armorBonus({ helmet: 3 }),
        body = armorBonus({ vest: 4 })
      assert.equal(hit.head, head - (zone === 'head' ? hit.armorLoss : 0))
      assert.equal(hit.body, body - (zone === 'body' ? hit.armorLoss : 0))
      if (zone === 'limb') assert.equal(hit.armorLoss, 0)
      for (const tier of tiers.slice(1)) {
        const impact = gameImpact(gunInfo(starter).stats, 10, zone)
        const result = candidateHit(100, 1, tier, impact, grade, zone)
        assert.ok(result.healthLoss >= impact.points - 2)
        assert.equal(result.armorLoss, zone === 'limb' ? 0 : 1)
      }
    }
})

test('全枪库每一段射程、满甲和残甲，升级弹不增加所需发数，升甲不降低所需发数', () => {
  assert.equal(weapons.length, 77)
  for (const { gear, name } of weapons) {
    const { stats } = gunInfo(gear)
    for (const { to: distance } of stats.falloff)
      for (const life of [1, 50, 100]) {
        const data = {}
        for (const pattern of Object.keys(patterns)) {
          const rows = matrix({ gear, distance, pattern, life, candidate: true })
          data[pattern] = rows
          for (let g = 0; g < 3; g++)
            for (const t of tiers) {
              const result = rows[g][t]
              const context = [name, distance, life, pattern, g, t].join(' ')
              if (t) assert.ok(result.count >= rows[g][t - 1].count, context)
              if (g) assert.ok(result.count <= rows[g - 1][t].count, context)
              if (!t || pattern === 'limb') assert.equal(result.count, rows[0][0].count, context)
              if (result.count > stats.capacity) assert.equal(result.time, null)
              if (pattern === 'head' || pattern === 'opening')
                assert.ok(result.count <= data.body[g][t].count, context)
            }
        }
      }
  }
})

test('候选弹甲表保留无甲伤害与低档反制，4 级甲示例能区别三档弹', () => {
  const m = matrix({ gear: starter, candidate: true })
  assert.deepEqual(
    m.map((r) => r[0].count),
    [3, 3, 3],
  )
  assert.deepEqual(
    m.map((r) => r[4].count),
    [6, 5, 4],
  )
  assert.deepEqual(
    m.map((r) => r[4].time),
    [370, 296, 222],
  )
  assert.ok(m[0][6].count <= 7)
  const trial = survey(weapons, { candidate: true })
  assert.ok(trial.same13 < 0.12 * trial.cases)
  assert.ok(trial.same23 < 0.45 * trial.cases)
  for (const { gear } of weapons)
    for (const vest of [1, 2, 3])
      for (const grade of grades) {
        const n = (pattern) => simulate({ gear, vest, grade, candidate: true, pattern }).count
        assert.ok(n('limb') >= n('body'))
      }
})

test('评估读取游戏中的实际补给、竞技场预设与地图，种子可复算', () => {
  const e = economy()
  assert.equal(e.before.grade, 1)
  assert.equal(e.after.grade, 3)
  assert.equal(e.before.reserve + e.before.mag, e.after.reserve + e.after.mag)
  assert.ok(e.kit[1].pair < e.cash && e.kit[2].pair > e.cash)
  const d = duels()
  assert.equal(d.length, 10)
  assert.ok(d.every((p) => p.grade === 1))
  const a = supply(4)
  assert.deepEqual(supply(4), a)
  assert.ok(a.places.every((p) => p.ids.length === 5 && p.upgrade <= p.fit && p.fit <= p.ammo))
  assert.ok(a.guards.vsStarter[0] >= a.guards.trial[0])
})
