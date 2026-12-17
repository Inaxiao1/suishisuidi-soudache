import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  applyKit,
  available,
  decodeKit,
  encodeKit,
  kitQuote,
  wearCost,
  outfit,
  refreshCost,
  storedKits,
  writeKit,
} from '../src/kit.js'
import {
  armorBonus,
  extraSlots,
  gearId,
  gearOf,
  kitSlots,
  kitValue,
  levels,
  designOf,
  itemForDesign,
  magSize,
  parts,
} from '../src/kitCatalog.js'
import {
  arrange,
  catalog,
  deposit,
  equipPlan,
  fits,
  items,
  packs,
  personal,
  quote,
  roll,
  slots,
  storeLoot,
  warehouse,
  withdraw,
} from '../src/cargo.js'
import { base, checkpoint, deploy, newPlayer, recoverInterrupted, settle } from '../src/rules.js'
import {
  blockedReason,
  buyExchange,
  buyQuote,
  consign,
  fees,
  marketQuote,
  settleExchange,
  tradeGroups,
} from '../src/exchange.js'
import { collectMail, initOutpost, matches, splitStock, stockGroups, suggestions } from '../src/outpost.js'
import { formatPlan, parsePlan } from '../src/loadouts.js'

function fresh(credits = 1e6) {
  const q = initOutpost(base())
  q.credits = credits
  catalog(q)
  settleExchange(q)
  return q
}

const roundtrip = (obj) => JSON.parse(JSON.stringify(obj))
const blank = gearOf({})
const complete = {
  weapon: 24,
  sidearm: 4,
  mag: 3,
  muzzle: 2,
  support: 1,
  helmet: 6,
  vest: 6,
  rig: 3,
  pack: 3,
}
const plan = (gear, options = {}) => ({ gear: { ...blank, ...gear }, ...options })
function commit(q, p) {
  const before = structuredClone(q)
  const ticket = kitQuote(q, p)
  assert.deepEqual(q, before)
  assert.equal(ticket.ready, true, ticket.reason)
  assert.ok(applyKit(q, p, ticket))
  return ticket
}

test('24 栏共 153 件实物，仓库与交易所的品名、价格、格数和稀有度一致，批量回收跳过装备', () => {
  const q = fresh()
  assert.deepEqual(kitSlots.slice(0, 9), Object.keys(complete))
  assert.equal(kitSlots.length, 24)
  assert.deepEqual(levels, {
    ...complete,
    weapon: 69,
    sidearm: 8,
    muzzle: 4,
    support: 3,
    optic: 6,
    barrel: 3,
    stock: 3,
    frontGrip: 3,
    rearGrip: 3,
    leftRail: 3,
    rightRail: 3,
    topRail: 3,
    leftPanel: 3,
    rightPanel: 3,
    device: 3,
    mount: 3,
    sideSight: 3,
    magwell: 3,
    guard: 3,
  })
  assert.deepEqual([tradeGroups.枪械.length, tradeGroups.配件.length, tradeGroups.护具.length], [77, 58, 18])
  assert.deepEqual(
    new Set([...tradeGroups.枪械, ...tradeGroups.配件, ...tradeGroups.护具]),
    new Set(Object.keys(parts)),
  )
  assert.equal(Object.keys(parts).length, 153)
  let price = 0
  for (const k of kitSlots) {
    for (let t = 1; t <= levels[k]; t++) {
      const id = gearId(k, t),
        part = parts[id]
      assert.equal(part.id, id)
      assert.deepEqual(items[id], part.spec)
      const [name, value, area, grade, , , w, h] = items[id]
      assert.equal(name, part.name)
      assert.equal(value, part.value)
      assert.ok(value > 0)
      assert.equal(area, w * h)
      assert.equal(grade, part.grade)
      assert.ok(grade >= 0 && grade <= 5)
      if (k === 'weapon' || k === 'sidearm') assert.equal(itemForDesign(designOf(k, t)), part)
      if (t === levels[k]) price += value
      const book = marketQuote(q, id)
      assert.equal(book.base, value)
      assert.ok(book.best > value)
      assert.ok(deposit(q, id, { source: 'raid' }))
      assert.ok(matches(q, 0, 'gear', name))
      assert.ok(!matches(q, 0, 'goods'))
      assert.deepEqual(suggestions(q), [])
      assert.equal(withdraw(q, 0).id, id)
    }
  }
  assert.equal(kitValue(levels), price)
  assert.ok(deposit(q, gearId('pack', 2)))
  assert.ok(deposit(q, 'wire'))
  assert.deepEqual(suggestions(q), [1])
  assert.deepEqual(suggestions(q, 'gear'), [])
})

test('两类护具分六级，品级、基础价格、满耐久防护逐级上升，耐久耗尽时没有防护', () => {
  const q = fresh()
  for (const k of ['helmet', 'vest']) {
    let lastPrice = 0,
      lastProtection = 0
    for (let t = 1; t <= 6; t++) {
      const { grade, value } = parts[gearId(k, t)]
      assert.equal(grade, t - 1)
      assert.ok(value > lastPrice)
      q.gear = { ...blank, [k]: t }
      q.condition = { [k]: 100 }
      const current = newPlayer(q).maxArmor
      assert.equal(current, armorBonus(q.gear, q.condition))
      assert.ok(current > lastProtection)
      q.condition[k] = 0
      assert.equal(newPlayer(q).maxArmor, 0)
      lastPrice = value
      lastProtection = current
    }
  }
})

test('配装和对局使用相同的容量值，空装不自动补回装备', () => {
  const q = fresh()
  q.gear = { ...blank }
  assert.equal(magSize(q.gear), 0)
  assert.equal(newPlayer(q).ammo, 0)
  for (const [mag, size] of [30, 35, 40, 50].entries()) {
    q.gear = { ...blank, weapon: 1, mag }
    const p = newPlayer(q)
    assert.equal(magSize(q.gear), size)
    assert.equal(p.magSize, size)
    assert.equal(p.ammo, size)
  }
})

test('四份方案仅传递九栏物品编号，拒绝越界、缺栏、孤立配件与伪造分享码', () => {
  const q = fresh(),
    before = structuredClone(q)
  const saved = [
    plan({}),
    plan({ sidearm: 2, rig: 1 }),
    plan({ weapon: 11, helmet: 3, pack: 1 }),
    plan(complete),
  ]
  const codes = ['DL2-00-00000000', 'DL2-00-20000010', 'DL2-11-00003001', 'DL2-24-43216633']
  for (const [i, wanted] of saved.entries()) {
    const v = plan(wanted.gear, { credits: 1, refresh: { vest: true }, pick: { helmet: 2 } })
    assert.equal(encodeKit(v), codes[i])
    assert.ok(writeKit(q, i, v))
    v.gear.helmet = 99
    assert.deepEqual(decodeKit('  ' + codes[i].toLowerCase() + '  '), wanted)
  }
  const q2 = roundtrip(q)
  assert.deepEqual(storedKits(q2), saved)
  storedKits(q2)[1].gear.helmet = 99
  assert.deepEqual(storedKits(q2), saved)
  assert.equal(writeKit(q2, -1, saved[0]), false)
  assert.equal(writeKit(q2, 4, saved[0]), false)
  for (const invalid of [
    undefined,
    [],
    {},
    { gear: {} },
    plan({ rig: '2' }),
    plan({ pack: 0.1 }),
    plan({ helmet: -1 }),
    ...kitSlots.map((k) => plan({ ...complete, [k]: levels[k] + 1 })),
    ...['mag', 'muzzle', 'support'].map((k) => plan({ [k]: 1 })),
  ]) {
    assert.equal(encodeKit(invalid), '')
    assert.equal(writeKit(q2, 0, invalid), false)
    assert.equal(applyKit(q2, invalid, {}), false)
  }
  assert.deepEqual(q2, q)
  for (const invalid of [
    null,
    {},
    5,
    'DL17-00-12301230',
    'DL17-25-12301230',
    'DL17-01-1111111',
    'DL17-01-31114111',
    'DL2-00-01000000',
    'DL2-25-00000000',
    'DL2-01-00007000',
    'DL2-01-0000000',
    'DL2-01-00000000\ncredits=1',
  ])
    assert.equal(decodeKit(invalid), null)
  assert.ok(writeKit(q2, 2, null))
  assert.deepEqual(storedKits(q2), [saved[0], saved[1], null, saved[3]])
  delete q2.kitPlans
  assert.deepEqual(q2, before)
})

test('配装直购共享交易所最低档、深度和流水，跳过临时仓位，不重复结算', () => {
  const q = fresh(),
    id = gearId('pack', 2)
  q.stash = Array(90).fill('wire')
  catalog(q)
  const before = marketQuote(q, id)
  const ordinary = buyQuote(q, id)
  assert.ok(!buyExchange(q, ordinary))
  const p = plan({ pack: 2 })
  const ticket = commit(q, p)
  assert.equal(ticket.cost, ordinary.cost)
  assert.deepEqual(outfit(q), p)
  assert.equal(q.credits, 1e6 - ordinary.cost)
  assert.equal(q.exchange.history[0].delta, -ordinary.cost)
  assert.equal(q.exchange.history[0].id, id)
  assert.equal(q.exchange.purchased[id], 1)
  assert.equal(marketQuote(q, id).available, before.available - 1)
  assert.equal(q.stash.length, 90)
  assert.equal(q.inbox.length, 0)
  const after = structuredClone(q)
  assert.equal(applyKit(q, p, ticket), false)
  assert.equal(kitQuote(q, p).changed, false)
  assert.deepEqual(q, after)
  p.gear.pack = 0
  assert.equal(q.gear.pack, 2)
})

test('整套购买拒绝篡改、跨期、余额不足、库存变化及售罄订单，既不预扣也不部分提交', () => {
  const p = plan({ weapon: 2, pack: 2, vest: 3 })
  const q = fresh(),
    ticket = kitQuote(q, p),
    id = gearId('pack', 2)
  assert.ok(ticket.ready)
  function unchanged(bill) {
    const snapshot = structuredClone(q)
    assert.equal(applyKit(q, p, bill), false)
    assert.deepEqual(q, snapshot)
  }
  unchanged({ ...ticket, cost: 0 })
  unchanged(undefined)
  q.credits = ticket.cost - 1
  const short = kitQuote(q, p)
  assert.equal(short.cost, ticket.cost)
  assert.ok(!short.ready)
  unchanged(short)
  q.credits = 1e6
  q.runs++
  settleExchange(q)
  unchanged(ticket)
  const pending = kitQuote(q, p)
  assert.ok(deposit(q, id))
  unchanged(pending)
  withdraw(q, 0)
  const volume = marketQuote(q, id).available
  assert.ok(buyExchange(q, buyQuote(q, id, volume)))
  q.layout.stash.forEach((pos) => {
    pos.locked = true
  })
  assert.equal(marketQuote(q, id).available, 0)
  const soldOut = kitQuote(q, p)
  assert.equal(soldOut.ready, false)
  unchanged(soldOut)
})

test('混合取货与采购按实物计价，不消耗原料和锁定物资，替换后旧件完整入库', () => {
  const q = fresh()
  q.gear = { ...blank, weapon: 1, muzzle: 1 }
  const stock = gearId('support', 1),
    locked = gearId('helmet', 1)
  assert.ok(deposit(q, 'wire', { source: 'raid' }))
  assert.ok(deposit(q, locked, { locked: true }))
  assert.ok(deposit(q, stock))
  const p = plan({ weapon: 1, muzzle: 2, support: 1, helmet: 1 })
  const cost = buyQuote(q, locked).cost + buyQuote(q, gearId('muzzle', 2)).cost
  const paid = commit(q, p)
  assert.equal(paid.cost, cost)
  assert.equal(q.credits, 1e6 - cost)
  assert.equal(q.exchange.history.length, 2)
  assert.deepEqual(q.stash, ['wire', locked, gearId('muzzle', 1)])
  assert.equal(q.layout.stash[1].locked, true)
  assert.equal(q.layout.stash[2].bound, true)
  assert.equal(q.gear.muzzle, 2)
  assert.equal(q.gear.support, 1)
})

test('同一订单的手选和自动取货使用原仓库位置，先移出多件不改变后续所选副本', () => {
  const q = fresh(0),
    wanted = plan({ weapon: 2, sidearm: 1, mag: 1, vest: 3 }, { pick: { vest: 2 } })
  for (const [k, t, condition] of [
    ['weapon', 2],
    ['sidearm', 1],
    ['vest', 3, 46],
    ['mag', 1],
    ['vest', 3, 92],
  ]) {
    assert.ok(deposit(q, gearId(k, t), { condition }))
  }
  const ticket = commit(q, wanted)
  assert.equal(ticket.cost, 0)
  assert.equal(q.condition.vest, 46)
  assert.deepEqual(q.stash, [gearId('vest', 3)])
  assert.equal(q.layout.stash[0].condition, 92)
  const replacement = plan(q.gear, { pick: { vest: 0 } })
  const preview = kitQuote(q, replacement)
  assert.equal(preview.ready, true)
  q.layout.stash[0].locked = true
  const snapshot = structuredClone(q)
  assert.equal(kitQuote(q, replacement).ready, false)
  assert.equal(applyKit(q, replacement, preview), false)
  assert.deepEqual(q, snapshot)
  q.layout.stash[0].locked = false
  commit(q, replacement)
  assert.equal(q.condition.vest, 92)
  assert.equal(q.layout.stash[0].condition, 46)
  assert.equal(q.stash.length, 1)
})

test('同一款库存按未锁定、高耐久、优先绑定排序，卸回仓库和再装均保留耐久，不得寄售', () => {
  const q = fresh(0),
    id = gearId('helmet', 2)
  for (const meta of [
    { locked: true },
    { condition: 38, bound: true },
    { condition: 76 },
    { condition: 76, bound: true },
  ]) {
    assert.ok(deposit(q, id, meta))
  }
  assert.deepEqual(
    available(q, id).map((x) => x.i),
    [3, 2, 1],
  )
  const ticket = commit(q, plan({ helmet: 2 }))
  assert.equal(ticket.cost, 0)
  assert.equal(q.condition.helmet, 76)
  assert.equal(q.layout.stash[2].bound, false)
  const returned = commit(q, plan({}))
  assert.equal(returned.mail, 0)
  assert.equal(q.layout.stash[3].condition, 76)
  assert.ok(blockedReason(q, 3))
  assert.ok(arrange([warehouse(q)], true))
  const loaded = roundtrip(q)
  catalog(loaded)
  commit(loaded, plan({ helmet: 2 }))
  assert.equal(loaded.condition.helmet, 76)
  assert.equal(loaded.stash.length, 3)
  assert.equal(loaded.credits, 0)
})

test('满仓时卸回护具只产生一封收件，耐久为零也不会重置为满值', () => {
  const q = fresh(),
    id = gearId('vest', 3)
  q.gear = { ...blank, vest: 3 }
  q.condition = { vest: 0 }
  q.stash = Array(90).fill('wire')
  catalog(q)
  const returned = commit(q, plan({}))
  assert.equal(returned.mail, 1)
  assert.equal(q.inbox.length, 1)
  const loaded = roundtrip(q)
  catalog(loaded)
  assert.equal(loaded.inbox[0].condition, 0)
  assert.ok(!collectMail(loaded, 0))
  for (const i of [10, 9, 1, 0]) withdraw(loaded, i)
  assert.ok(collectMail(loaded, 0))
  assert.equal(loaded.inbox.length, 0)
  assert.equal(available(loaded, id)[0].life, 0)
  commit(loaded, plan({ vest: 3 }))
  assert.equal(loaded.condition.vest, 0)
  assert.equal(newPlayer(loaded).maxArmor, 0)
})

test('护具上限计入永久等级和独立耐久，只为选中的损耗件扣款', () => {
  const q = fresh()
  q.levels[1] = 2
  q.gear = { ...blank, helmet: 2, vest: 3 }
  q.condition = { helmet: 50, vest: 25 }
  assert.equal(armorBonus(q.gear, q.condition), 18)
  assert.equal(newPlayer(q).maxArmor, 48)
  const p = plan(q.gear, { refresh: { vest: true } })
  const charge = refreshCost('vest', 3, 25)
  assert.ok(charge > 0)
  q.credits = charge - 1
  const before = structuredClone(q)
  assert.ok(!applyKit(q, p, kitQuote(q, p)))
  assert.deepEqual(q, before)
  q.credits = charge
  assert.equal(commit(q, p).cost, charge)
  assert.deepEqual(q.condition, { helmet: 50, vest: 100 })
  assert.equal(newPlayer(q).maxArmor, 81)
  assert.equal(q.credits, 0)
  assert.equal(kitQuote(q, p).changed, false)
})

test('胸挂、背包和永久扩容叠加至 60 格，仓库、分享清单与行动内容量一致，保险箱不扩容', () => {
  const q = fresh()
  q.levels[0] = 3
  commit(q, plan({ rig: 3, pack: 3 }))
  const full = Array(60).fill('aid')
  assert.equal(extraSlots(q.gear), 24)
  const text = formatPlan('扩容', full)
  assert.deepEqual(parsePlan(text)?.ids, full)
  assert.equal(formatPlan('超限', [...full, 'aid']), '')
  assert.equal(quote(q, [...full, 'aid']).valid, false)
  assert.ok(equipPlan(q, full))
  const loaded = roundtrip(q)
  catalog(loaded)
  assert.equal(loaded.prepared.length, 60)
  assert.equal(loaded.inbox.length, 0)
  const p = newPlayer(loaded)
  const zones = packs(p)
  assert.deepEqual(
    zones.map((d) => d.rows * d.cols),
    [20, 4, 36],
  )
  assert.equal(personal(p).at(-1).rows * personal(p).at(-1).cols, 4)
  assert.equal(slots(p.bag), 60)
  for (const [i, pos] of p.layout.bag.entries()) {
    const zone = zones.find((z) => z.zone === pos.zone)
    assert.ok(fits(zone, p.bag[i], pos.x, pos.y, pos.rot, i))
    assert.ok(pos.brought)
  }
  assert.equal(storeLoot(p, 'wire'), false)
})

test('卸下背包后空间不足则整单回滚，余量充足时自动重新放置原先在末排的物品', () => {
  const q = fresh()
  commit(q, plan({ pack: 1 }))
  assert.ok(equipPlan(q, Array(25).fill('aid')))
  const before = structuredClone(q),
    p = plan({ helmet: 2 }),
    ticket = kitQuote(q, p)
  assert.match(ticket.reason, /空间/)
  assert.equal(applyKit(q, p, ticket), false)
  assert.deepEqual(q, before)
  assert.ok(equipPlan(q, ['aid']))
  Object.assign(q.layout.prepared[0], { zone: 'pack', y: 3, x: 2 })
  const bound = q.layout.prepared[0].bound
  commit(q, p)
  const pos = q.layout.prepared[0]
  assert.equal(q.gear.pack, 0)
  assert.equal(pos.bound, bound)
  const zone = personal(q).find((d) => d.zone === pos.zone)
  assert.ok(fits(zone, 'aid', pos.x, pos.y, pos.rot, 0))
  assert.ok(q.stash.includes(gearId('pack', 1)))
})

test('装备按容器类别随机出现，高级护具更稀少，医疗池与稀有藏品概率保持原规则', () => {
  const { 枪械, 配件, 护具 } = tradeGroups
  function pool(name, expected) {
    const counts = new Map()
    // Partition the full draw interval more finely than the rarest equipment weight.
    const n = 131072
    for (let i = 0; i < n; i++) {
      const id = roll(name, () => (i + 0.5) / n)[0]
      if (parts[id]) counts.set(id, (counts.get(id) || 0) + 1)
    }
    assert.deepEqual(new Set(counts.keys()), new Set(expected), name)
    return counts
  }
  for (const name of ['工具箱', '勘测包']) pool(name, 配件)
  pool('设备箱', [...枪械, ...配件])
  for (const name of ['巡逻背包', '补给箱']) pool(name, [...枪械, ...护具])
  const counts = pool('行李箱', 护具)
  for (const k of ['helmet', 'vest']) {
    for (let t = 2; t <= 6; t++) assert.ok(counts.get(gearId(k, t - 1)) > counts.get(gearId(k, t)))
  }
  pool(
    '保险箱',
    Object.keys(parts).filter((id) => parts[id].grade >= 3),
  )
  pool('医疗箱', [])
  const total = 17 + 14 + 11 + 18 + 11 + 7 + 8 + 5 + 2 + 5 + 1 + 0.25
  assert.equal(roll('补给箱', () => 1 - 0.249 / total)[0], 'horse')
  assert.equal(roll('补给箱', () => 1 - 0.251 / total)[0], 'gold')
  assert.equal(roll('补给箱', () => 1 - 1.251 / total)[0], 'drive')
})

test('受损头盔、护甲按各自剩余耐久扣减，超过当前防护值时最低归零', () => {
  const p = { gear: { ...blank, helmet: 2, vest: 3 }, condition: { helmet: 50, vest: 25 } }
  wearCost(p, 0)
  assert.deepEqual(p.condition, { helmet: 50, vest: 25 })
  wearCost(p, 9)
  assert.deepEqual(p.condition, { helmet: 25, vest: 12 })
  wearCost(p, 99)
  wearCost(p, 1)
  assert.deepEqual(p.condition, { helmet: 0, vest: 0 })
})

test('撤离返还实物与残余耐久，自带物资不计搜获，搜索或成套装备不再发放额外奖励', () => {
  const q = fresh(),
    wanted = plan({ ...complete, helmet: 1, vest: 1 })
  commit(q, wanted)
  assert.ok(equipPlan(q, ['pass']))
  const p = newPlayer(q)
  const start = q.credits
  deploy(q, p)
  assert.deepEqual(gearOf(q), blank)
  assert.equal(q.lastKit, encodeKit(wanted))
  assert.ok(!kitQuote(q, wanted))
  assert.equal(applyKit(q, wanted, {}), false)
  wearCost(p, 3)
  p.searches = 3
  assert.ok(storeLoot(p, 'gold'))
  assert.ok(storeLoot(p, 'wire'))
  const result = settle(q, p, true)
  assert.deepEqual(result.found, ['gold', 'wire'])
  assert.deepEqual(q.gear, wanted.gear)
  assert.deepEqual(q.condition, { vest: 90, helmet: 90 })
  assert.equal(result.kit.value, kitValue(wanted.gear))
  assert.match(result.kit.status, /90%/)
  assert.equal(q.credits, start)
  assert.equal(q.stash.length, 3)
  assert.equal(q.pending, undefined)
  p.gear.vest = 3
  p.condition.helmet = 0
  assert.equal(q.gear.vest, 1)
  assert.equal(q.condition.helmet, 90)
  assert.equal(recoverInterrupted(q), null)
})

test('失利或读档中断均只回收保险箱，装备不复制，方案可重新报价，反复恢复不重复结算', () => {
  for (const interrupt of [false, true]) {
    const q = fresh(),
      wanted = plan(complete)
    commit(q, wanted)
    const p = newPlayer(q)
    deploy(q, p)
    assert.ok(storeLoot(p, 'gold'))
    p.secured.push(gearId('helmet', 3))
    assert.ok(arrange(personal(p)))
    p.searches = 10
    checkpoint(q, p)
    const loaded = roundtrip(q)
    catalog(loaded)
    const result = interrupt ? recoverInterrupted(loaded) : settle(loaded, p, false)
    assert.deepEqual(loaded.stash, [gearId('helmet', 3)])
    assert.equal(loaded.credits, q.credits)
    assert.equal(loaded.runs, 1)
    assert.equal(loaded.wins, 0)
    assert.deepEqual(gearOf(loaded), blank)
    assert.deepEqual(result.kit, { value: kitValue(wanted.gear) })
    assert.deepEqual(decodeKit(loaded.lastKit), wanted)
    settleExchange(loaded)
    assert.ok(kitQuote(loaded, wanted).cost > 0)
    const saved = structuredClone(loaded)
    assert.equal(recoverInterrupted(loaded), null)
    assert.deepEqual(loaded, saved)
  }
})

test('撤离搜获的同款护具逐件归仓，一件寄售变现、另一件穿戴后绑定，不能重复变现', () => {
  const q = fresh(),
    id = gearId('helmet', 6)
  q.gear = { ...blank }
  const p = newPlayer(q)
  deploy(q, p)
  assert.ok(storeLoot(p, id))
  assert.ok(storeLoot(p, id, { condition: 56 }))
  assert.deepEqual(settle(q, p, true).found, [id, id])
  settleExchange(q)
  assert.deepEqual(q.stash, [id, id])
  assert.equal(blockedReason(q, 0), '')
  const before = q.credits,
    price = marketQuote(q, id).min
  const { deposit: hold, net } = fees(price, 1)
  assert.ok(consign(q, 0, id, price, 1))
  assert.equal(q.credits, before - hold)
  assert.equal(commit(q, plan({ helmet: 6 })).cost, 0)
  assert.equal(q.condition.helmet, 56)
  assert.deepEqual(q.stash, [])
  const next = newPlayer(q)
  deploy(q, next)
  settle(q, next, true)
  assert.equal(settleExchange(q).sold, 1)
  assert.equal(q.credits, before + net)
  assert.equal(settleExchange(roundtrip(q)).credits, 0)
  commit(q, plan({}))
  assert.deepEqual(q.stash, [id])
  assert.equal(q.layout.stash[0].condition, 56)
  assert.match(blockedReason(q, 0), /绑定/)
  assert.equal(consign(q, 0, id, price, 1), false)
  assert.equal(q.credits, before + net)
})

test('同一期价格相同但可售数量减少，旧配装清单失效，重新报价后才允许支付', () => {
  const q = fresh(),
    id = gearId('pack', 1),
    p = plan({ pack: 1 })
  const first = kitQuote(q, p)
  assert.ok(first.ready)
  assert.ok(marketQuote(q, id).asks[0].left > 1)
  assert.ok(buyExchange(q, buyQuote(q, id)))
  assert.equal(withdraw(q, 0).id, id)
  const next = kitQuote(q, p)
  assert.equal(first.cost, next.cost)
  assert.equal(first.round, next.round)
  assert.equal(first.lines[0].available - next.lines[0].available, 1)
  const before = structuredClone(q)
  assert.equal(applyKit(q, p, first), false)
  assert.deepEqual(q, before)
  assert.ok(applyKit(q, p, next))
  assert.equal(q.exchange.purchased[id], 2)
})

test('合并仓库时同类、同绑定状态的护具按耐久分组，拆分回收不会连带高耐久件', () => {
  const q = fresh(),
    id = gearId('helmet', 3)
  for (const condition of [95, 0, 76, 0, 95, 100]) assert.ok(deposit(q, id, { bound: true, condition }))
  const groups = stockGroups(q, 'gear')
  assert.equal(groups.length, 4)
  const low = groups.find((g) => g.indices[0] === 1)
  assert.deepEqual(low.indices, [1, 3])
  assert.equal(splitStock(q, 1, 3, 'sell'), false)
  assert.equal(splitStock(q, 1, 2, 'sell'), true)
  assert.deepEqual(
    available(q, id).map((v) => v.life),
    [100, 95, 95, 76],
  )
})
