import test from 'node:test'
import assert from 'node:assert/strict'
import {
  deposit,
  arrange,
  warehouse,
  storeLoot,
  worth,
  mass,
  carriedMass,
  slots,
  withdraw,
} from '../src/cargo.js'
import { gearId, gearOf, accessorySlots } from '../src/kitCatalog.js'
import { loadProfile } from '../src/application/profile.js'
import { beginRun, finishRun, saveRun } from '../src/application/expedition.js'
import { newPlayer, collected, sell } from '../src/rules.js'
import { applyKit, kitQuote, selectCopy, outfit, equipLoot, encodeKit, decodeKit } from '../src/kit.js'
import { childrenOf, validUid } from '../src/equipmentCopies.js'
import { detachCopy, applyStored, previewStored } from '../src/workshop.js'
import { collectMail, disposal } from '../src/outpost.js'
import { blockedReason } from '../src/exchange.js'
import { fallenPack } from '../server/inventory.js'
import { openContainer, takeLoot } from '../src/simulation/loot.js'

function fresh() {
  const q = loadProfile().profile
  q.credits = 2000000
  q.stash = []
  q.layout.stash = []
  return q
}
function apply(q, plan) {
  const before = structuredClone(q)
  const quote = kitQuote(q, plan)
  assert.deepEqual(q, before)
  assert.ok(quote.ready, quote.reason)
  assert.ok(applyKit(q, plan, quote))
  return quote
}
function ids(q) {
  const all = Object.values(q.gearUids)
  for (const at of [...Object.values(q.layout).flat(), ...q.inbox]) {
    if (at.uid) all.push(at.uid)
    all.push(...childrenOf(at).map((c) => c.uid))
  }
  assert.ok(all.every(validUid))
  assert.equal(all.length, new Set(all).size)
  return all.sort()
}
const baseItem = gearId('weapon', 1)
const firstSet = { mag: 2, support: 1, muzzle: 2 }
function assembled() {
  const q = fresh()
  apply(q, { gear: { ...q.gear, ...firstSet } })
  return q
}
function swap(q, i) {
  const draft = outfit(q)
  selectCopy(q, draft, 'weapon', 1, i)
  return apply(q, draft)
}

test('同型号的两件独立保存组合，反复整理、互换和重载均不重复扣款', () => {
  let q = assembled()
  deposit(q, baseItem)
  const first = { ...q.gearUids }
  const second = q.layout.stash[0].uid
  assert.equal(swap(q, 0).cost, 0)
  assert.equal(q.gearUids.weapon, second)
  assert.equal(q.gear.mag, 0)
  assert.equal(q.stash.length, 1)
  assert.equal(q.layout.stash[0].uid, first.weapon)
  assert.equal(q.layout.stash[0].attached.mag.uid, first.mag)
  apply(q, { gear: { ...q.gear, mag: 1 } })
  const wanted = ids(q)
  const wallet = q.credits
  for (let n = 0; n < 12; n++) {
    assert.ok(arrange([warehouse(q)], true))
    q = loadProfile(JSON.parse(JSON.stringify(q))).profile
    const bill = swap(q, 0)
    assert.equal(bill.cost, 0)
    assert.equal(bill.returns.length, 1)
    assert.equal(q.credits, wallet)
    assert.equal(q.gear.mag, n % 2 ? 1 : 2)
    assert.equal(q.gearUids.weapon, n % 2 ? second : first.weapon)
    if (!(n % 2)) assert.deepEqual(q.gearUids, first)
    assert.deepEqual(ids(q), wanted)
  }
})
test('分享码只描述目标型号，取用已含的物品不会重复采购，改掉的一件单独退回', () => {
  const q = assembled()
  const original = { ...q.gearUids }
  const template = encodeKit(outfit(q))
  apply(q, { gear: gearOf(null) })
  assert.equal(q.stash.length, 1)
  assert.equal(q.layout.stash[0].uid, original.weapon)
  const bill = apply(q, decodeKit(template))
  assert.equal(bill.cost, 0)
  assert.deepEqual(q.gearUids, original)
  apply(q, { gear: gearOf(null) })
  const replacement = decodeKit(template)
  replacement.gear.support = 0
  const result = apply(q, replacement)
  assert.equal(result.cost, 0)
  assert.deepEqual(q.stash, [gearId('support', 1)])
  assert.equal(q.layout.stash[0].uid, original.support)
  assert.equal(q.gearUids.mag, original.mag)
  assert.equal(q.gearUids.support, undefined)
  assert.deepEqual(ids(q), Object.values(original).sort())
})
test('仓库满时整件退至待收取，单独取下保留编号，禁止误回收、寄售和重复领取', () => {
  const q = assembled()
  const original = { ...q.gearUids }
  for (let i = 0; i < 90; i++) assert.ok(deposit(q, 'wire'))
  assert.equal(apply(q, { gear: gearOf(null) }).mail, 1)
  assert.equal(q.inbox[0].attached.mag.uid, original.mag)
  for (let i = 0; i < 18; i++) withdraw(q, 0)
  assert.ok(collectMail(q, 0))
  const i = q.stash.length - 1
  assert.equal(sell(q, i), 0)
  assert.equal(disposal(q, [i, 0]), 0)
  assert.match(blockedReason(q, i), /所含/)
  while (deposit(q, 'wire')) {}
  q.inbox.pop()
  const pos = q.layout.stash[i]
  pos.locked = true
  assert.equal(detachCopy(q, original.weapon, original.mag), false)
  pos.locked = false
  assert.ok(detachCopy(q, original.weapon, original.mag))
  assert.equal(q.layout.stash[i].attached.mag, undefined)
  assert.equal(detachCopy(q, original.weapon, original.mag), false)
  assert.equal(q.inbox[0].uid, original.mag)
  assert.deepEqual(ids(q), Object.values(original).sort())
})
test('两名玩家整件掉落、拾取、局内换穿和撤离，估值与来源逐件结算且不重复', () => {
  const a = assembled(),
    b = assembled()
  const left = { ...a.gearUids },
    right = { ...b.gearUids }
  const pa = newPlayer(a),
    pb = newPlayer(b)
  beginRun(a, pa, 'loss')
  beginRun(b, pb, 'win')
  assert.deepEqual(a.gearUids, {})
  const box = fallenPack(pa, [])
  assert.deepEqual(box.contents, [baseItem])
  assert.ok(finishRun(a, pa, false))
  assert.deepEqual(ids(a), [])
  openContainer(box)
  box.revealed = 1
  assert.equal(takeLoot(pb, box, 0, 0), 'ok')
  assert.equal(takeLoot(pb, box, 0, 0), 'stale')
  const found = [baseItem, ...accessorySlots.filter((k) => firstSet[k]).map((k) => gearId(k, firstSet[k]))]
  assert.equal(slots(pb.bag), slots([baseItem]))
  assert.equal(worth(pb.bag, pb.layout.bag), worth(found))
  assert.equal(carriedMass(pb), mass(found))
  assert.deepEqual(collected(pb), found)
  assert.equal(equipLoot(pb, 0), '')
  assert.deepEqual(pb.gearUids, left)
  assert.equal(pb.layout.bag[0].uid, right.weapon)
  assert.deepEqual(collected(pb), found)
  const extra = gearId('mag', 1)
  assert.ok(storeLoot(pb, extra))
  const extraUid = pb.layout.bag[1].uid
  assert.equal(equipLoot(pb, 1), '')
  assert.equal(pb.layout.bag[1].uid, left.mag)
  assert.equal(equipLoot(pb, 0), '')
  assert.deepEqual(pb.gearUids, right)
  assert.equal(pb.layout.bag[0].attached.mag.uid, extraUid)
  assert.deepEqual(collected(pb).sort(), [...found, extra].sort())
  saveRun(b, pb)
  const result = finishRun(b, pb, true)
  assert.equal(result.value, worth([...found, extra]))
  assert.equal(finishRun(b, pb, true), null)
  assert.deepEqual(
    ids(loadProfile(b).profile),
    [...Object.values(left), ...Object.values(right), extraUid].sort(),
  )
})
test('带入的组合混入新搜获单件后，整件进包、撤离只计新增物品', () => {
  const q = assembled(),
    p = newPlayer(q)
  beginRun(q, p)
  const extra = gearId('mag', 1)
  assert.ok(storeLoot(p, extra))
  assert.equal(equipLoot(p, 0), '')
  assert.ok(storeLoot(p, baseItem))
  assert.equal(equipLoot(p, 1), '')
  assert.deepEqual(collected(p).sort(), [extra, baseItem].sort())
  const result = finishRun(q, p, true)
  assert.equal(result.value, worth([extra, baseItem]))
  assert.equal(ids(q).length, 6)
})
test('旧存档补齐装备编号后再次加载不变，重复编号和错误栏位被拒绝', () => {
  const legacy = fresh()
  legacy.gear = { ...legacy.gear, ...firstSet }
  delete legacy.gearUids
  delete legacy.copyVersion
  for (let i = 0; i < 2; i++) {
    deposit(legacy, baseItem)
    delete legacy.layout.stash.at(-1).uid
  }
  const q = loadProfile(legacy).profile
  assert.equal(ids(q).length, 6)
  assert.deepEqual(loadProfile(q).profile, q)
  assert.equal(legacy.gearUids, undefined)
  const corrupt = structuredClone(q)
  corrupt.layout.stash[0].uid = q.gearUids.mag
  assert.throws(() => loadProfile(corrupt), /重复/)
  q.layout.stash[0].attached = { mag: { id: gearId('vest', 1) } }
  assert.throws(() => loadProfile(q), /栏位/)
})
test('确认之前换成同型号同耐久的另一件，旧报价不得生效', () => {
  const q = fresh()
  for (let i = 0; i < 2; i++) deposit(q, gearId('vest', 3), { condition: 35 })
  const plan = outfit(q)
  selectCopy(q, plan, 'vest', 3, 0)
  const ticket = kitQuote(q, plan)
  q.layout.stash.reverse()
  const before = structuredClone(q)
  assert.equal(applyKit(q, plan, ticket), false)
  assert.deepEqual(q, before)
})

test('仓库直接编辑多栏时按编号取货，保留原格位、当前穿戴、金额和同款另一件', () => {
  const q = assembled()
  const add = (id) => {
    deposit(q, id)
    return q.layout.stash.at(-1).uid
  }
  const a = add(gearId('mag', 1)),
    b = add(gearId('support', 1)),
    parent = add(baseItem),
    spare = add(baseItem)
  const first = structuredClone(q)
  const check = previewStored(q, parent, { mag: a, support: b })
  assert.equal(check.take.length, 2)
  assert.deepEqual(q, first)
  const wanted = ids(q)
  assert.ok(applyStored(q, parent, { mag: a, support: b }))
  const anchor = q.layout.stash[0]
  assert.deepEqual([anchor.x, anchor.y], [first.layout.stash[2].x, first.layout.stash[2].y])
  assert.equal(anchor.uid, parent)
  assert.equal(anchor.attached.mag.uid, a)
  assert.equal(anchor.attached.support.uid, b)
  assert.equal(q.layout.stash[1].uid, spare)
  assert.equal(q.layout.stash[1].attached, undefined)
  assert.deepEqual(q.gearUids, first.gearUids)
  assert.deepEqual(q.gear, first.gear)
  assert.equal(q.credits, first.credits)
  assert.deepEqual(ids(q), wanted)
  const c = add(gearId('mag', 1))
  const change = { mag: c, support: null }
  const edited = previewStored(q, parent, change)
  assert.equal(edited.back.length, 2)
  assert.ok(applyStored(q, parent, change))
  assert.equal(q.layout.stash[0].attached.mag.uid, c)
  assert.equal(q.layout.stash[0].attached.support, undefined)
  assert.deepEqual(ids(q), [...wanted, c].sort())
})
test('单件编辑不能跨组合借用、绕过锁定、凭空生成或在一栏失败时写入其他栏', () => {
  const q = assembled()
  apply(q, { gear: gearOf(null) })
  const pos = q.layout.stash[0]
  deposit(q, baseItem)
  deposit(q, gearId('mag', 1))
  deposit(q, gearId('support', 1), { locked: true })
  const [, other, a, b] = q.layout.stash
  const start = structuredClone(q)
  for (const edit of [
    null,
    [],
    {},
    { weapon: a.uid },
    { mag: { id: gearId('mag', 1) } },
    { mag: 1 },
    { mag: a.uid, support: b.uid },
    { mag: a.uid, muzzle: a.uid },
    { mag: '3'.repeat(32) },
    { support: pos.attached.support.uid },
  ]) {
    assert.equal(applyStored(q, pos.uid, edit), false)
    assert.deepEqual(q, start)
  }
  assert.equal(applyStored(q, other.uid, { mag: pos.attached.mag.uid }), false)
  assert.deepEqual(q, start)
})
