import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  arrange,
  buySupply,
  canDeposit,
  catalog,
  container,
  deposit,
  equipPlan,
  fits,
  metadata,
  personal,
  prices,
  quote,
  remove,
  storeLoot,
  transfer,
  warehouse,
  withdraw,
} from '../src/cargo.js'
import {
  base,
  buy,
  checkpoint,
  collected,
  deploy,
  newPlayer,
  prepare,
  recoverInterrupted,
  sell,
  settle,
} from '../src/rules.js'
import { Raid } from '../src/raid.js'

const purchased = { source: 'shop', bound: true, locked: false }
const fromRaid = { source: 'raid', bound: false, locked: false }
const fresh = () => {
  const q = base()
  q.credits = 1000000
  catalog(q)
  return q
}

function checkStash(q) {
  const d = warehouse(q)
  assert.equal(q.stash.length, q.layout.stash.length)
  for (const [i, id] of q.stash.entries()) {
    const p = q.layout.stash[i]
    assert.equal(p.zone, 'stash')
    assert.ok(fits(d, id, p.x, p.y, p.rot, i))
  }
}

function raidFor(p) {
  // An existing ground pile avoids constructing a WebGL mesh.
  const pile = { x: p.x, z: p.z, base: p.y, contents: [], revealed: 0, opened: true, node: {} }
  return Object.assign(Object.create(Raid.prototype), {
    p,
    drops: [pile],
    queue: [],
    emit() {},
    sound: { effect() {} },
  })
}

test('新档整备高阶升级需要对应设施，旧档保留既有整备', () => {
  const q = fresh()
  q.baseLevels = { store: 0, work: 0, med: 0, tech: 0 }
  for (const [i, building] of ['store', 'work', 'med', 'tech'].entries()) {
    assert.ok(buy(q, i))
    for (const required of [1, 2]) {
      const before = structuredClone(q)
      assert.equal(buy(q, i), false)
      assert.deepEqual(q, before)
      q.baseLevels[building] = required
      assert.ok(buy(q, i))
    }
    assert.equal(buy(q, i), false)
  }
  q.baseLevels = {}
  catalog(q)
  assert.deepEqual(q.levels, [3, 3, 3, 3])
  assert.equal(newPlayer(q).capacity, 24)
})

test('旧档超容迁移保留每件来源、手动位置和既有收件，重复加载无额外物资', () => {
  const q = base()
  q.stash = Array(1000).fill('wire')
  q.inbox = [{ id: 'pass', ...purchased }]
  q.layout.stash = q.stash.map((_, i) => ({
    source: 'copy-' + i,
    bound: i % 2 === 0,
    locked: i % 7 === 0,
    zone: 'stash',
    x: i % 9,
    y: 50 + Math.floor(i / 9),
    rot: false,
  }))
  q.layout.stash[999].y = 2
  q.layout.stash[999].x = 4
  catalog(q)
  checkStash(q)
  assert.equal(q.stash.length, 90)
  assert.equal(q.inbox.length, 911)
  assert.equal(q.inbox[0].id, 'pass')
  const all = [...q.layout.stash, ...q.inbox.slice(1)]
  assert.equal(new Set(all.map((item) => item.source)).size, 1000)
  for (const entry of all) {
    const index = +entry.source.slice(5)
    assert.equal(entry.bound, index % 2 === 0)
    assert.equal(entry.locked, index % 7 === 0)
  }
  const manual = q.layout.stash.find((item) => item.source === 'copy-999')
  assert.deepEqual([manual.x, manual.y], [4, 2])
  const copy = JSON.parse(JSON.stringify(q))
  catalog(copy)
  assert.deepEqual(copy, q)
  q.baseLevels = { store: 2 }
  assert.equal(warehouse(q).rows, 14)
  assert.equal(canDeposit(q, 'wire', 36), true)
  assert.equal(canDeposit(q, 'wire', 37), false)
})

test('仓库锁定物不移动、不出售、不领出，普通物按件取回并保持来源', () => {
  const q = fresh()
  q.stash = ['wire']
  catalog(q)
  assert.equal(q.layout.stash[0].bound, false)
  assert.ok(deposit(q, 'plate', { ...fromRaid, locked: true }))
  assert.ok(deposit(q, 'kit', purchased))
  const fixed = structuredClone(q.layout.stash[1])
  assert.equal(transfer(warehouse(q), 1, personal(q)[0]), false)
  assert.equal(prepare(q, 1), false)
  assert.equal(withdraw(q, 1), null)
  assert.equal(withdraw(q, -1), null)
  assert.equal(sell(q, 1), 0)
  assert.ok(arrange([warehouse(q)], true))
  assert.deepEqual(q.layout.stash[1], fixed)
  assert.deepEqual(withdraw(q, 2), { id: 'kit', ...purchased })
  assert.equal(sell(q, 'all'), 960)
  assert.deepEqual(q.stash, ['plate'])
  assert.deepEqual(q.layout.stash, [fixed])
})

test('批量采购预检连续空格，失败不扣款、不发邮件，满仓到货带原始属性进收件箱', () => {
  const q = fresh()
  q.stash = Array(89).fill('wire')
  catalog(q)
  const before = structuredClone(q)
  assert.equal(canDeposit(q, 'aid', 2), false)
  assert.equal(buySupply(q, 'aid', 2), false)
  assert.deepEqual(q, before)
  assert.ok(buySupply(q, 'aid'))
  assert.equal(q.credits, before.credits - prices.aid)
  assert.deepEqual(metadata(q.layout.stash.at(-1)), purchased)
  assert.equal(deposit(q, 'kit', purchased), false)
  assert.deepEqual(q.inbox, [{ id: 'kit', ...purchased }])
  const keep = q.layout.stash.map((p, i) => ((p.x + p.y) % 2 ? i : -1))
  for (const i of keep.reverse()) if (i >= 0) withdraw(q, i)
  assert.equal(q.stash.length, 45)
  assert.equal(canDeposit(q, 'plate'), false)
  assert.equal(buySupply(q, 'plate'), false)
  checkStash(q)
})

test('定制方案优先绑定副本，不动锁定及保险箱，从库存取用并只为缺额付费', () => {
  const q = fresh()
  deposit(q, 'aid', fromRaid)
  deposit(q, 'aid', purchased)
  deposit(q, 'plate', { ...purchased, locked: true })
  q.secured.push('pass')
  catalog(q)
  const ids = ['plate', 'aid', 'pass']
  const initial = structuredClone(q)
  const order = quote(q, ids)
  assert.deepEqual(order.missing, ['plate', 'pass'])
  assert.equal(order.price, prices.plate + prices.pass)
  assert.ok(order.valid)
  assert.deepEqual(q, initial)
  assert.ok(equipPlan(q, ids))
  assert.equal(q.credits, initial.credits - order.price)
  assert.deepEqual(q.prepared, ids)
  assert.deepEqual(
    q.layout.prepared.map((pos) => metadata(pos)),
    [purchased, purchased, purchased],
  )
  assert.deepEqual(q.stash, ['aid', 'plate'])
  assert.deepEqual(q.secured, ['pass'])
  assert.deepEqual(q.layout.stash[1], initial.layout.stash[2])
  assert.equal(quote(q, ids).price, 0)
  const p = newPlayer(q)
  deploy(q, p)
  ids.pop()
  assert.deepEqual(q.lastPlan, ['plate', 'aid', 'pass'])
  assert.ok(p.layout.bag.every((pos) => pos.brought && pos.bound))
})

test('非法物资、形状超容、满仓撤回和锁定随身物均阻止方案，拒绝后库存完全不变', () => {
  const q = fresh()
  for (const ids of [['horse'], ['unknown'], Array(25).fill('ammo'), Array(5).fill('kit')]) {
    const copy = structuredClone(q)
    assert.equal(quote(q, ids).valid, false)
    assert.equal(equipPlan(q, ids), false)
    assert.deepEqual(q, copy)
  }
  q.stash = Array(90).fill('aid')
  q.prepared = ['kit']
  catalog(q)
  const before = structuredClone(q)
  assert.equal(equipPlan(q, []), false)
  assert.deepEqual(q, before)
  q.layout.prepared[0].locked = true
  withdraw(q, 0)
  assert.equal(equipPlan(q, ['aid']), false)
  assert.ok(equipPlan(q, ['kit']))
  assert.ok(q.layout.prepared[0].locked)
})

test('丢弃、再拾取、容器转移和撤离不洗掉绑定，也不把自带副本计作新搜获', () => {
  const q = fresh()
  assert.ok(buySupply(q, 'aid'))
  assert.ok(prepare(q, 0))
  const p = newPlayer(q)
  deploy(q, p)
  const raid = raidFor(p)
  const [bag, , pack, safe] = personal(p)
  const bought = p.layout.bag[0]
  raid.dropItem(remove(bag, 0), bought)
  const pile = raid.drops[0]
  assert.deepEqual(metadata(pile.layout.contents[0]), { ...purchased, brought: true })
  raid.takeAll(pile)
  const box = { name: '补给箱', contents: ['aid'] }
  raid.search(box)
  box.revealed = 1
  raid.takeAll(box)
  assert.ok(transfer(bag, 0, container(pile)))
  assert.ok(transfer(container(pile), 0, pack))
  assert.ok(transfer(pack, 1, safe))
  assert.ok(arrange(personal(p), true))
  assert.deepEqual(collected(p), ['aid'])
  const result = settle(q, p, true)
  assert.equal(result.overflow, 0)
  assert.deepEqual(result.found, ['aid'])
  assert.deepEqual(metadata(q.layout.stash[0]), fromRaid)
  assert.deepEqual(metadata(q.layout.stash[1]), { ...purchased, brought: true })
})

test('中断恢复只保留随身保险箱，溢出进收件箱且重新打开不会重复发放', () => {
  const q = fresh()
  q.stash = Array(90).fill('wire')
  catalog(q)
  const p = newPlayer(q)
  deploy(q, p)
  assert.ok(storeLoot(p, 'gold'))
  assert.ok(storeLoot(p, 'aid', { ...purchased, brought: true }))
  const [bag, , , safe] = personal(p)
  assert.ok(transfer(bag, 1, safe))
  checkpoint(q, p)
  const copy = JSON.parse(JSON.stringify(q))
  assert.equal(recoverInterrupted(copy).overflow, 1)
  assert.equal(recoverInterrupted(copy), null)
  assert.deepEqual(copy.inbox, [{ id: 'aid', ...purchased, brought: true }])
  assert.equal(copy.total, 0)
})

test('开启机密箱先消费绑定门卡，锁定门卡不消耗', () => {
  const p = newPlayer(fresh())
  assert.ok(storeLoot(p, 'pass', fromRaid))
  assert.ok(storeLoot(p, 'pass', { ...purchased, brought: true }))
  assert.ok(storeLoot(p, 'pass', { ...fromRaid, locked: true }))
  const raid = raidFor(p)
  assert.ok(raid.unlock({ name: '机密箱' }))
  assert.equal(p.layout.bag[0].bound, false)
  assert.ok(raid.unlock({ name: '机密箱' }))
  assert.equal(raid.unlock({ name: '机密箱' }), false)
  assert.ok(p.layout.bag[0].locked)
})
