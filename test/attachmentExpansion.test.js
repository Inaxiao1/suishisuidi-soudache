import test from 'node:test'
import assert from 'node:assert/strict'
import { loadProfile } from '../src/application/profile.js'
import { gearId, kitSlots, levels, accessorySlots, compatible, slotsFor, overviewSlots, parts } from '../src/kitCatalog.js'
import {
  kitQuote,
  applyKit,
  outfit,
  selectCopy,
  encodeKit,
  decodeKit,
  equipLoot,
  previewKit,
} from '../src/kit.js'
import { applyStored, previewStored } from '../src/workshop.js'
import { newPlayer } from '../src/rules.js'
import { deposit, storeLoot } from '../src/cargo.js'
import { kitArt } from '../src/kitArt.js'
import { buyQuote } from '../src/exchange.js'
import { lootCatalog } from '../src/content/loot.js'
import { lookKey } from '../src/collectionArt.js'

const addons = Object.values(parts).filter((p) => accessorySlots.includes(p.k))
function start() {
  const q = loadProfile().profile
  q.credits = 2000000
  return q
}
function commit(q, plan) {
  const report = kitQuote(q, plan)
  assert.ok(report.ready, report.reason)
  assert.ok(applyKit(q, plan, report))
}
test('全目录逐款筛选，所有可用组合中的单件可独立往返方案码', () => {
  const q = start()
  assert.equal(accessorySlots.length, 18)
  assert.equal(addons.length, 58)
  assert.equal(levels.weapon, 69)
  const keys = new Set()
  const counts = []
  for (let weapon = 1; weapon <= levels.weapon; weapon++) {
    const slots = slotsFor(weapon)
    const choices = addons.filter((p) => compatible(weapon, p.k, p.t))
    counts.push(choices.length)
    assert.deepEqual(new Set(slots), new Set(choices.map((p) => p.k)))
    for (const p of addons) {
      const candidate = { gear: { ...q.gear, weapon, [p.k]: p.t } }
      const code = encodeKit(candidate)
      if (choices.includes(p)) {
        assert.deepEqual(decodeKit(code), candidate)
        keys.add(lookKey(candidate.gear))
      } else {
        assert.equal(code, '')
        assert.equal(kitQuote(q, candidate), undefined)
      }
    }
  }
  assert.equal(keys.size, 58)
  assert.equal(Math.min(...counts.slice(0,24)), 32)
  assert.equal(Math.min(...counts), 23)
  assert.equal(Math.max(...counts), 58)
})
test('新增图标、市场报价与掉落池不缺项，普通与稀有池的总配件权重保持不变', () => {
  const q = start()
  const art = addons.map(({ k, t, id }) => {
    assert.ok(buyQuote(q, id)?.cost > 0)
    assert.ok(lootCatalog.tradeItems.includes(id))
    assert.ok(lootCatalog.pools.工具箱.weights[id] > 0)
    const icon = kitArt(k, t)
    // Base64 can contain "NaN" by chance. Check the binary payload and
    // the surrounding SVG attributes independently.
    const payload = icon.match(/href="data:image\/webp;base64,([A-Za-z0-9+/]+={0,2})"/)?.[1]
    assert.ok(payload, id)
    const file = Buffer.from(payload, 'base64')
    assert.equal(file.toString('ascii', 0, 4), 'RIFF', id)
    assert.equal(file.readUInt32LE(4) + 8, file.length, id)
    assert.doesNotMatch(icon.replace(payload, ''), /NaN|undefined/)
    return icon
  })
  assert.equal(new Set(art).size, 58)
  for (const [name, budget] of [
    ['工具箱', 5.335],
    ['设备箱', 5.335],
    ['勘测包', 5.335],
    ['保险箱', 0.561],
  ]) {
    const weight = addons.reduce((a, p) => a + (lootCatalog.pools[name].weights[p.id] || 0), 0)
    assert.ok(Math.abs(weight - budget) < 1e-10)
  }
})
test('九栏档案无损升级，旧方案码不能意外解锁新编号', () => {
  const q = start()
  commit(q, { gear: { ...q.gear, mag: 2, muzzle: 2, support: 1 } })
  const legacy = structuredClone(q)
  for (const k of kitSlots.slice(9)) delete legacy.gear[k]
  assert.deepEqual(loadProfile(legacy).profile, q)
  assert.deepEqual(decodeKit(encodeKit(outfit(q))), outfit(q))
  assert.equal(decodeKit('DL2-01-00300000'), null)
  assert.equal(decodeKit('DL2-01-00020000'), null)
  legacy.gear.muzzle = 3
  assert.throws(() => loadProfile(legacy))
  delete legacy.gear.muzzle
  assert.throws(() => loadProfile(legacy))
})
test('单件补购严格核价，错误型号、资金不足及过期报价均保留原库存', () => {
  const q = start()
  deposit(q, gearId('weapon', 17))
  const uid = q.layout.stash.at(-1).uid
  const request = { optic: 'buy:' + gearId('optic', 3), guard: 'buy:' + gearId('guard', 2) }
  const ticket = previewStored(q, uid, request)
  assert.ok(ticket?.ready && ticket.cost > 0)
  const before = structuredClone(q)
  assert.equal(previewStored(q, uid, { ...request, mount: 'buy:' + gearId('mount', 1) }), undefined)
  assert.equal(applyStored(q, uid, request, ticket.cost + 1), false)
  assert.deepEqual(q, before)
  q.credits = ticket.cost - 1
  assert.equal(applyStored(q, uid, request, ticket.cost), false)
  q.credits = before.credits
  assert.deepEqual(q, before)
  assert.ok(applyStored(q, uid, request, ticket.cost))
  assert.equal(q.credits, before.credits - ticket.cost)
  const at = q.layout.stash.at(-1)
  assert.equal(at.uid, uid)
  assert.ok(at.attached.optic.bound)
  assert.notEqual(at.attached.optic.uid, at.attached.guard.uid)
  assert.deepEqual(loadProfile(q).profile, q)
})
test('满栏组合返仓、重载再穿戴，所有实物编号完整保留', () => {
  let q = start()
  const plan = outfit(q)
  for (const k of accessorySlots) plan.gear[k] = levels[k]
  commit(q, plan)
  const equipped = structuredClone(q.gearUids)
  const remove = outfit(q)
  selectCopy(q, remove, 'weapon', 0)
  commit(q, remove)
  q = loadProfile(q).profile
  const i = q.layout.stash.findIndex((at) => at.uid === equipped.weapon)
  const items = q.layout.stash[i].attached
  assert.equal(Object.keys(items).length, 18)
  const next = outfit(q)
  selectCopy(q, next, 'weapon', 1, i)
  assert.equal(kitQuote(q, next).cost, 0)
  commit(q, next)
  assert.deepEqual(q.gearUids, equipped)
  assert.deepEqual(q.gear, plan.gear)
})
test('对局内拒绝不适配的游戏物品，原物留在格子里', () => {
  const q = start()
  commit(q, { gear: { ...q.gear, weapon: 17 } })
  const p = newPlayer(q)
  assert.ok(storeLoot(p, gearId('mount', 1)))
  const before = structuredClone(p.bag)
  assert.match(equipLoot(p, 0), /不支持/)
  assert.deepEqual(p.bag, before)
  assert.equal(p.gear.mount, 0)
})
test('携行和整件出库为一个事务，校验索引、位置重叠、锁定、绑定及撤销', () => {
  const q = start()
  deposit(q, gearId('weapon', 3))
  const plan = outfit(q)
  selectCopy(q, plan, 'weapon', 3, q.stash.length - 1)
  plan.gear.optic = 2
  const a = { from: 'stash', i: 0, to: 'rig', at: { x: 0, y: 0 } }
  const b = { ...a, i: 1 }
  plan.moves = [a, b]
  const before = structuredClone(q)
  const blocked = kitQuote(q, plan)
  assert.ok(!blocked.ready)
  assert.equal(applyKit(q, plan, blocked), false)
  assert.deepEqual(q, before)
  for (const bad of [
    a,
    { ...b, i: -1 },
    { ...b, from: 'other' },
    { ...b, to: 'world' },
    { ...b, i: q.stash.length - 1 },
  ]) {
    assert.equal(previewKit(q, { ...plan, moves: [a, bad] }), null)
  }
  q.layout.stash[0].locked = true
  assert.equal(previewKit(q, plan), null)
  delete q.layout.stash[0].locked
  plan.moves = [a, { ...b, to: 'safe' }]
  commit(q, plan)
  assert.deepEqual(q.prepared, ['aid'])
  assert.deepEqual(q.secured, ['aid'])
  assert.ok(q.layout.secured[0].bound)
  assert.deepEqual(loadProfile(q).profile, q)
  commit(q, {
    ...outfit(q),
    moves: [
      { from: 'secured', i: 0, to: 'stash' },
      { from: 'prepared', i: 0, to: 'pack' },
    ],
  })
  assert.deepEqual(q.secured, [])
  assert.equal(q.layout.prepared[0].zone, 'pack')
  assert.equal(q.stash.at(-1), 'aid')
  assert.ok(q.layout.stash.at(-1).bound)
})

test('改装概览只显示该款常用位，已装、预卸和图鉴定位的附加位始终可见', () => {
  assert.deepEqual(overviewSlots(0), [])
  assert.deepEqual(slotsFor(levels.weapon + 1), [])
  const sizes = new Set()
  for (let i = 1; i <= levels.weapon; i++) {
    const full = slotsFor(i)
    const main = overviewSlots(i)
    sizes.add(main.length)
    assert.ok(main.length >= (i === 57 ? 3 : 6) && main.length <= 10)
    assert.deepEqual(overviewSlots(i, Object.fromEntries(accessorySlots.map((k) => [k, 1]))), full)
    for (const slot of accessorySlots) {
      const expected = full.filter((k) => main.includes(k) || k === slot)
      assert.deepEqual(overviewSlots(i, { [slot]: 1 }), expected)
      assert.deepEqual(overviewSlots(i, {}, { [slot]: 1 }), expected)
      assert.deepEqual(overviewSlots(i, {}, {}, slot), expected)
    }
  }
  assert.ok(sizes.size >= 4)
})
