import test from 'node:test'
import assert from 'node:assert/strict'
import { ammoBoxes, ammunition, ammoFor } from '../src/content/ammunition.js'
import { parts } from '../src/kitCatalog.js'
import { lootCatalog } from '../src/content/loot.js'
import { loadProfile } from '../src/application/profile.js'
import { newPlayer } from '../src/simulation/player.js'
import { canReload, fillMagazine, openAmmo, refreshAmmo } from '../src/simulation/ammo.js'
import { losses, createTrace, advanceTrace } from '../src/simulation/fieldEffects.js'
import { selectSlot } from '../src/simulation/weaponSlots.js'
import { formatPlan, parsePlan } from '../src/loadouts.js'

test('全枪库每把枪唯一对应一种规格，三个等级可交易、可掉落、可保存', () => {
  const guns = Object.values(parts).filter(it => ['weapon', 'sidearm'].includes(it.k))
  assert.equal(guns.length, 77)
  const groups = new Set()
  for (const { k, t } of guns) {
    const family = ammoFor({ [k]: t }, k)
    assert.deepEqual(family.map(id => ammunition[id].level), [1, 2, 3])
    assert.equal(new Set(family.map(id => ammunition[id].caliber)).size, 1)
    if (k === 'weapon') assert.equal(family, ammoFor({ secondary: t }, 'secondary'))
    groups.add(family)
  }
  assert.equal(groups.size, 20)
  assert.equal(ammoBoxes.length, 60)
  const { tradeGroups, prices, pools } = lootCatalog
  assert.deepEqual(tradeGroups.弹药, ammoBoxes.map(b => b.id))
  for (const ids of groups) {
    const [low, mid, high] = ids
    assert.ok(prices[low] < prices[mid] && prices[mid] < prices[high])
    const pool = pools.补给箱.weights
    assert.ok(pool[low] > pool[mid] && pool[mid] > pool[high] && pool[high] > 0)
    assert.deepEqual(parsePlan(formatPlan('套装', ids)).ids, ids)
  }
  assert.deepEqual(parsePlan(formatPlan('旧包', ['ammo']).replace(ammunition.ammo.name, '弹药补给')).ids, ['ammo'])
})

test('同规格共用库存，装填不混级，搜获和锁定弹药不会被自动拆盒', () => {
  const q = loadProfile().profile
  q.gear.secondary = 3
  q.prepared = ['ammo556_3', 'ammo556_2']
  q.layout.prepared = [{}, { locked: true }]
  const p = newPlayer(q)
  assert.equal(fillMagazine(p), true)
  assert.equal(p.ammoLevel, 3)
  p.ammo--
  assert.equal(canReload(p), false)
  selectSlot(p, 3)
  assert.equal(p.ammoLevel, 1)
  p.ammo -= 7
  fillMagazine(p)
  assert.equal(p.reserve, 113)
  selectSlot(p, 0)
  assert.equal(p.ammo, 29)
  assert.equal(p.reserve, 113)
  assert.equal(p.ammoLevel, 3)
  p.ammo = 0
  p.layout.bag[0] = { brought: false }
  fillMagazine(p)
  assert.equal(p.ammoLevel, 1)
  assert.equal(p.reserve, 83)
  assert.deepEqual(p.bag, ['ammo556_2'])
  assert.equal(openAmmo(p, 'ammo762n_3'), false)
  assert.equal(openAmmo(p, p.bag.pop()), true)
  refreshAmmo(p)
  assert.equal(p.reserve, 113)
  fillMagazine(p)
  assert.equal(p.ammoLevel, 2)
})

test('等级只提高有甲目标受到的生命伤害，命中采用发射时的等级', () => {
  const hits = [1, 2, 3].map(level => losses(100, 80, 40, 26, level))
  assert.ok(hits[0].healthLoss < hits[1].healthLoss && hits[1].healthLoss < hits[2].healthLoss)
  for (const level of [1, 2, 3]) assert.equal(losses(100, 0, 40, 26, level).healthLoss, 40)
  const p = newPlayer(loadProfile().profile)
  p.ammoLevel = 3
  const trace = createTrace(p, { x: 0, y: 1, z: 0 }, { yaw: 0, pitch: 0 }, [], 1)
  p.ammoLevel = 1
  const target = { x: 0, y: 0, z: -1.2, hp: 100 }
  const hit = advanceTrace(trace, [target])
  assert.equal(hit?.to, target)
  assert.equal(hit.ammoLevel, 3)
})
