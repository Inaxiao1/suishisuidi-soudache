import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, fits, packs, slots, storeLoot, worth } from '../src/cargo.js'
import { gearId, gearOf } from '../src/kitCatalog.js'
import { equipLoot, wearCost } from '../src/kit.js'
import { confirmReturn, initOutpost } from '../src/outpost.js'
import { base, checkpoint, collected, deploy, newPlayer, recoverInterrupted, settle } from '../src/rules.js'

function start(gear = {}, condition = {}, secured = []) {
  const q = initOutpost(base())
  q.gear = { ...gearOf(null), ...gear }
  q.condition = condition
  q.secured = secured
  catalog(q)
  const p = newPlayer(q)
  deploy(q, p)
  return { q, p }
}

function wear(p, id, condition) {
  assert.ok(storeLoot(p, id, { condition }))
  assert.equal(equipLoot(p, p.bag.length - 1), '')
}

function rejected(p, index) {
  const snapshot = structuredClone(p)
  assert.match(equipLoot(p, index), /[\u4e00-\u9fff]/)
  assert.deepEqual(p, snapshot)
}

const sorted = (ids) => ids.slice().sort()

test('局内穿上新搜获的护具后，估值、合约和结算只计一次，不再复制入仓', () => {
  const { q, p } = start()
  const id = gearId('helmet', 4)
  wear(p, id, 72)
  assert.deepEqual(p.bag, [])
  assert.equal(p.gear.helmet, 4)
  assert.equal(p.gearFound.helmet, true)
  assert.equal(p.maxArmor, 15)
  assert.equal(p.armor, p.maxArmor)
  assert.deepEqual(collected(p), [id])
  assert.ok(storeLoot(p, 'wire'))
  assert.ok(storeLoot(p, 'aid'))
  const report = confirmReturn(q, p, settle(q, p, true))
  assert.deepEqual(report.kit.found, [id])
  assert.deepEqual(sorted(report.found), sorted([id, 'wire', 'aid']))
  assert.deepEqual(report.recovered, ['wire', 'aid'])
  assert.equal(report.returned, 0)
  assert.equal(report.value, worth([id, 'wire', 'aid']))
  assert.equal(q.total, report.value)
  assert.ok(report.bonus > 0)
  assert.equal(q.credits, base().credits + report.bonus)
  assert.deepEqual(q.stash, ['wire', 'aid'])
  assert.equal(q.gear.helmet, 4)
  assert.equal(q.condition.helmet, 72)
  const next = newPlayer(q)
  deploy(q, next)
  assert.deepEqual(collected(next), [])
  assert.deepEqual(settle(q, next, true).found, [])
  assert.equal(q.total, report.value)
})

test('换下自带护具时保留损耗和绑定，仓库只收到原件，穿戴的新件计作搜获', () => {
  const { q, p } = start({ vest: 1 }, { vest: 80 }, ['aid'])
  const old = gearId('vest', 1),
    id = gearId('vest', 3)
  wearCost(p, 5)
  const before = p.condition.vest
  assert.ok(before < 80 && before > 0)
  wear(p, id, 91)
  assert.equal(p.condition.vest, 91)
  assert.deepEqual(p.bag, [old])
  assert.equal(p.layout.bag[0].condition, before)
  assert.equal(p.layout.bag[0].bound, true)
  assert.equal(p.layout.bag[0].brought, true)
  assert.deepEqual(collected(p), [id])
  wearCost(p, 3)
  const remaining = p.condition.vest
  assert.ok(remaining < 91)
  const report = confirmReturn(q, p, settle(q, p, true))
  assert.deepEqual(report.found, [id])
  assert.deepEqual(report.recovered, [old, 'aid'])
  assert.equal(report.returned, 2)
  assert.equal(report.safe, 1)
  assert.deepEqual(q.stash, [old, 'aid'])
  assert.equal(q.layout.stash[0].condition, before)
  assert.equal(q.layout.stash[0].bound, true)
  assert.equal(q.condition.vest, remaining)
})

test('同款不同耐久连续换穿后再穿回自带件，绑定与来源跟随每件实物', () => {
  const { q, p } = start({ helmet: 2 }, { helmet: 34 })
  const id = gearId('helmet', 2)
  wear(p, id, 57)
  wear(p, id, 89)
  assert.equal(p.condition.helmet, 89)
  const dropped = p.layout.bag.find((x) => x.condition === 57)
  assert.ok(dropped.bound)
  assert.ok(!dropped.brought)
  assert.deepEqual(collected(p), [id, id])
  const original = p.layout.bag.findIndex((x) => x.brought)
  assert.ok(original >= 0)
  assert.equal(equipLoot(p, original), '')
  assert.equal(p.condition.helmet, 34)
  assert.ok(!p.gearFound.helmet)
  assert.deepEqual(collected(p), [id, id])
  const report = confirmReturn(q, p, settle(q, p, true))
  assert.deepEqual(report.kit.found, [])
  assert.deepEqual(report.recovered, [id, id])
  assert.equal(report.returned, 0)
  assert.equal(report.value, 2 * worth([id]))
  assert.deepEqual(sorted(q.layout.stash.map((x) => x.condition)), [57, 89])
  assert.ok(q.layout.stash.every((x) => x.bound && !x.brought))
  assert.equal(q.condition.helmet, 34)
})

test('新搜到的多件携具立即扩容，满仓撤离仍穿在身上，收件箱仅接收入库物资', () => {
  const { q, p } = start()
  q.stash = Array(90).fill('wire')
  catalog(q)
  const body = [gearId('rig', 1), gearId('pack', 2)]
  for (const id of body) wear(p, id)
  assert.equal(
    packs(p).reduce((n, zone) => n + zone.rows * zone.cols, 0),
    36,
  )
  assert.ok(storeLoot(p, 'aid'))
  const report = confirmReturn(q, p, settle(q, p, true))
  assert.deepEqual(sorted(report.kit.found), sorted(body))
  assert.deepEqual(sorted(report.found), sorted([...body, 'aid']))
  assert.deepEqual(report.recovered, ['aid'])
  assert.equal(report.returned, 0)
  assert.equal(report.overflow, 1)
  assert.deepEqual(
    q.inbox.map((item) => item.id),
    ['aid'],
  )
  assert.equal(q.gear.rig, 1)
  assert.equal(q.gear.pack, 2)
})

test('替换小容量背包放不下时原样回滚，腾空后再换可保留旧包并重排物资', () => {
  const { p } = start({ pack: 3 })
  const small = gearId('pack', 1),
    large = gearId('pack', 3)
  assert.ok(storeLoot(p, small))
  for (let i = 0; i < 25; i++) assert.ok(storeLoot(p, 'aid'))
  assert.equal(slots(p.bag), 29)
  rejected(p, 0)
  p.bag.pop()
  p.layout.bag.pop()
  assert.equal(equipLoot(p, 0), '')
  assert.equal(p.gear.pack, 1)
  assert.equal(p.bag.filter((x) => x === large).length, 1)
  assert.equal(slots(p.bag), 28)
  assert.equal(
    packs(p).reduce((n, z) => n + z.cols * z.rows, 0),
    28,
  )
  assert.ok(!storeLoot(p, 'aid'))
  for (const [i, pos] of p.layout.bag.entries()) {
    const grid = packs(p).find((z) => z.zone === pos.zone)
    assert.ok(fits(grid, p.bag[i], pos.x, pos.y, pos.rot, i))
  }
})

test('只接受普通背包内可独立穿戴或已满足前置栏位的物资，拒绝无效下标和普通货物', () => {
  const { p } = start({}, {}, [gearId('helmet', 3)])
  rejected(p, 0)
  assert.ok(storeLoot(p, 'wire'))
  rejected(p, 0)
  for (const k of ['mag', 'muzzle', 'support']) {
    assert.ok(storeLoot(p, gearId(k, 1)))
    rejected(p, p.bag.length - 1)
  }
  assert.ok(storeLoot(p, gearId('vest', 1)))
  for (const index of [-1, 0.5, p.bag.length]) rejected(p, index)
  p.layout.bag.at(-1).locked = true
  rejected(p, p.bag.length - 1)
})

test('失利及中断均只回收保险箱，不复制场内新穿件或已换下的自带件', () => {
  for (const disconnect of [false, true]) {
    const { q, p } = start({ helmet: 1 }, { helmet: 55 })
    wear(p, gearId('helmet', 5))
    wear(p, gearId('vest', 3))
    assert.ok(storeLoot(p, 'gold'))
    p.safe = 'watch'
    assert.deepEqual(collected(p, false), ['watch'])
    checkpoint(q, p)
    const loaded = JSON.parse(JSON.stringify(q))
    const report = disconnect ? recoverInterrupted(loaded) : settle(loaded, p, false)
    assert.deepEqual(report.found, ['watch'])
    assert.deepEqual(report.recovered, ['watch'])
    assert.ok(!report.kit?.found?.length)
    assert.equal(report.value, worth(['watch']))
    assert.deepEqual(loaded.stash, ['watch'])
    assert.deepEqual(loaded.gear, gearOf(null))
    assert.equal(loaded.credits, base().credits)
    assert.equal(loaded.runs, 1)
    const snapshot = structuredClone(loaded)
    assert.equal(recoverInterrupted(loaded), null)
    assert.deepEqual(loaded, snapshot)
  }
})
