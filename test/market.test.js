import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { openProfiles } from '../server/profiles.js'
import { openLobby } from '../server/onlineLobby.js'
import { createRoom } from '../server/room.js'
import { approachBox } from '../src/atlas.js'
import { transit } from '../src/transit.js'
import { spillwayWorld } from '../server/map.js'
import { command } from '../src/simulation/protocol.js'
import { TICK_HZ, EXIT_SECONDS } from '../src/simulation/timing.js'
import {
  walletOnly, settlementNotice, startMarket, acceptMarket, purchaseOptions, chooseCatalogueItem, marketTicket,
} from '../src/online/market.js'
import { marketSchemaVersion } from '../server/market/schema.js'
import { auditMarket, controlMarket } from '../server/market/admin.js'
import { deposit } from '../src/cargo.js'
import { outfit, kitQuote, encodeKit } from '../src/kit.js'
import { previewStored } from '../src/workshop.js'
import { purchaseIds, gearOffer } from '../src/application/procurement.js'
import { checkout as confirmCart } from '../src/fitting/receipt.js'
import { lootCatalog } from '../src/content/loot.js'
import {
  policy,
  priceRange,
  saleTerms,
  selectLots,
  bandOf,
  tradeItems,
  historyLimit,
} from '../src/application/tradeRules.js'

const token = () => randomBytes(16).toString('hex')
const a = 'seller-10001',
  b = 'buyer-20002',
  c = 'buyer-30003'
const request = (kind, revision, fields) => ({ kind, revision, requestId: token(), ...fields })
const day = 24 * 3600 * 1000
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'spillway-trades-'))
  const path = join(dir, 'players.sqlite')
  let tick = 1800000000000
  const now = () => tick
  const open = () => openProfiles(path, { trading: true, now })
  let db = open()
  const sql = new DatabaseSync(path)
  t.after(() => {
    sql.close()
    db.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const visit = (name, fn) => db.visit(name, fn)
  const add = (name, item = 'cell', options = {}) =>
    visit(name, (p) => assert.ok(deposit(p, item, { source: 'raid', ...options })))
  const send = (name, data) => db.trade(name, data)
  const quote = (name, item = 'cell', band = 'new') => db.quotes(name, { item, band })
  const list = (name, price = 2000, item = 'cell', options) => {
    const { revision, profile } = add(name, item, options)
    const data = request('list', revision, {
      item,
      index: profile.stash.length - 1,
      price,
      policy: policy.version,
    })
    return { ...send(name, data), data }
  }
  const buy = (name, count = 1, item, band) =>
    request('buy', visit(name).revision, selectLots(quote(name, item, band).book, count))
  return {
    path,
    sql,
    now,
    visit,
    add,
    send,
    quote,
    list,
    buy,
    advance: (n) => {
      tick += n
    },
    restart: () => {
      db.close()
      db = open()
    },
  }
}

test('交易行补给只有一个条目，同价优先玩家，主动选定的货源与确认金额不随刷新变化', (t) => {
  const { visit, quote, list, send } = fixture(t)
  const data = visit(b)
  const market = startMarket(data.profile)
  const model = { market, data }
  const refresh = () => acceptMarket(market, { market: quote(b, 'aid') }, false)
  chooseCatalogueItem(market, 'aid')
  refresh()
  const supply = { key: 'aid', quantity: 1, total: 1450 }
  assert.deepEqual(purchaseOptions(market).quote, supply)
  list(a, 1600, 'aid')
  refresh()
  assert.equal(purchaseOptions(market).system, true)
  market.source = 'player'
  assert.equal(marketTicket(model, 'buy').command.total, 1600)
  market.source = null
  list(a, 1450, 'aid')
  refresh()
  assert.equal(purchaseOptions(market).system, false)
  market.ticket = marketTicket(model, 'buy')
  assert.equal(market.ticket.command.kind, 'buy')
  assert.equal(market.ticket.command.total, 1450)
  list(a, 1300, 'aid')
  refresh()
  assert.equal(purchaseOptions(market).quote.total, 1300)
  assert.equal(market.ticket.command.total, 1450)
  market.source = 'system'
  market.count = 2
  refresh()
  assert.deepEqual(marketTicket(model, 'buy').command, {
    kind: 'supply', revision: data.revision, key: 'aid', quantity: 2, total: 2900,
  })
  assert.equal(marketTicket({ ...model, locked: true }, 'buy'), null)
  chooseCatalogueItem(market, 'aid')
  assert.equal(market.source, null)
  assert.equal(market.count, 1)
  market.snapshot.paused = true
  assert.equal(marketTicket(model, 'buy').command.kind, 'supply')
  market.snapshot.paused = false
  const receipt = send(b, marketTicket(model, 'buy').command).receipt
  assert.equal(receipt.kind, 'buy')
  assert.equal(receipt.total, 1300)
})

test('目录与规则对齐，价格、费用和实物成色均有明确定义', () => {
  assert.equal(priceRange('unknown'), null)
  for (const id of tradeItems) {
    const { min, max, suggested } = priceRange(id)
    assert.ok(lootCatalog.byId[id].value <= min && min <= suggested && suggested <= max)
    for (const bad of [min - 1, max + 1, null, '450', 1.2, NaN, 1e20]) assert.equal(saleTerms(id, bad), null)
    for (const price of [min, suggested, max]) {
      const { listing, fee, payout, net } = saleTerms(id, price)
      assert.equal(payout + fee, price)
      assert.equal(net + listing, payout)
      assert.ok(net > 0)
    }
  }
  assert.deepEqual(
    [100, 99, 80, 79, 0].map((n) => bandOf('modvest1', n)),
    ['new', 'used', 'used', 'worn', 'worn'],
  )
})

test('旧存档原样打开，迁移可重复，未来版本停止启动且不重置', (t) => {
  const { path, sql, restart, visit } = fixture(t)
  const legacy = join(path, '../legacy.sqlite')
  const previous = openProfiles(legacy)
  const before = previous.visit(a, (p) => deposit(p, 'cell'))
  previous.close()
  const first = openProfiles(legacy, { trading: true })
  assert.deepEqual(first.visit(a), before)
  assert.equal(first.quotes(a, {}).book, null)
  first.close()
  visit(a)
  restart()
  assert.equal(sql.prepare('SELECT version FROM market_schema').get().version, marketSchemaVersion)
  sql.exec('UPDATE market_schema SET version=200')
  assert.throws(() => openProfiles(path, { trading: true }), /版本过新/)
  assert.equal(sql.prepare('SELECT version FROM market_schema').get().version, 200)
})

test('两人同看一份库存，先成交者获得原编号和真实耐久，卖家离线跨重启到账一次', (t) => {
  const { send, list, buy, visit, quote, restart, sql } = fixture(t)
  const id = 'modvest1'
  const uid = token()
  const { receipt, data } = list(a, 1600, id, { uid, condition: 83 })
  assert.equal(receipt.listing, 48)
  assert.equal(visit(a).profile.credits, 9952)
  assert.equal(quote(a, id, 'used').book.lots.length, 0)
  assert.equal(quote(b, id, 'new').book.lots.length, 0)
  const publicView = quote(b, id, 'used')
  assert.equal(publicView.book.lots[0].life, 83)
  assert.ok(!JSON.stringify(publicView).includes(uid))
  assert.ok(!JSON.stringify(publicView).includes(a))
  const first = buy(b, 1, id, 'used'),
    stale = buy(c, 1, id, 'used')
  const won = send(b, first)
  assert.equal(won.profile.credits, 8400)
  assert.deepEqual([won.profile.stash.at(-1), won.profile.layout.stash.at(-1).uid], [id, uid])
  assert.equal(won.profile.layout.stash.at(-1).bound, true)
  assert.equal(won.profile.layout.stash.at(-1).condition, 83)
  assert.throws(() => send(c, stale), /挂单/)
  assert.equal(visit(c).profile.credits, 10000)
  assert.equal(quote(c, id, 'used').stock.length, 0)
  assert.equal(sql.prepare('SELECT delivered FROM market_orders').get().delivered, null)
  restart()
  const seller = visit(a)
  assert.equal(seller.profile.credits, 11392)
  assert.deepEqual(
    quote(a).history.map(({ kind, delta }) => [kind, delta]),
    [
      ['sold', 1440],
      ['listed', -48],
    ],
  )
  assert.equal(seller.profile.credits + won.profile.credits + receipt.fee + receipt.listing, 20000)
  assert.deepEqual(visit(a), seller)
  assert.deepEqual(send(b, first).profile, won.profile)
  assert.equal(send(b, first).receipt.replayed, true)
  assert.equal(send(a, data).receipt.replayed, true)
  assert.throws(() => send(b, { ...first, total: 1500 }), /编号已使用/)
  const relist = request('list', won.revision, {
    item: id,
    index: won.profile.stash.length - 1,
    policy: 1,
    price: 1600,
  })
  assert.throws(() => send(b, relist), /绑定/)
  restart()
  assert.deepEqual(visit(a), seller)
  assert.equal(sql.prepare('SELECT count(*) AS n FROM market_events').get().n, 3)
  assert.equal(sql.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
})

test('相同时间按序号成交，跨价购买按实付汇总，禁止指定后排、自买或客户端改价', (t) => {
  const { list, buy, send, visit, quote } = fixture(t)
  const x = list(a, 2000).receipt
  const y = list(c, 1800).receipt
  const z = list(a, 1800).receipt
  const order = buy(b, 2)
  assert.deepEqual(order.orders, [y.order, z.order])
  assert.deepEqual(
    quote(b).book.depth.map((r) => [r.price, r.quantity]),
    [
      [1800, 2],
      [2000, 1],
    ],
  )
  assert.equal(quote(a).stock[0].quantity, 1)
  assert.throws(() => send(b, { ...order, orders: [z.order, y.order] }), /变化/)
  assert.throws(() => send(b, { ...order, orders: [x.order, z.order], total: 3800 }), /变化/)
  assert.throws(() => send(b, { ...order, total: 1 }), /变化/)
  assert.throws(() => send(b, { ...order, orders: [y.order, y.order] }), /变化/)
  assert.throws(() => send(b, { ...order, seller: a }), /参数/)
  assert.throws(() => send(a, { ...order, revision: visit(a).revision }), /变化/)
  assert.deepEqual(
    quote(b).book.lots.map((r) => r.order),
    [y.order, z.order, x.order],
  )
  const done = send(b, buy(b, 3))
  assert.equal(done.profile.credits, 4400)
  assert.equal(done.profile.stash.filter((id) => id === 'cell').length, 4)
  assert.equal(visit(c).profile.credits, 10000 - 54 + 1620)
  assert.equal(visit(a).profile.credits, 10000 - 60 - 54 + 1800 + 1620)
})

test('新低价、同价替换、仓库版本变更一律拒绝旧报价，未确认前不扣款', (t) => {
  const { list, buy, visit, quote, send } = fixture(t)
  const initial = list(a)
  const order = buy(b)
  const cancel = request('cancel', initial.revision, { order: initial.receipt.order })
  assert.throws(() => send(c, { ...cancel, revision: visit(c).revision }), /撤回/)
  send(a, cancel)
  list(a)
  assert.throws(() => send(b, order), /挂单/)
  const other = buy(b)
  list(c, 1800)
  assert.throws(() => send(b, other), /挂单/)
  const before = buy(b)
  visit(b, (p) => p.credits++)
  assert.throws(() => send(b, before), /仓库已更新/)
  assert.equal(visit(b).profile.credits, 10001)
  assert.equal(quote(b).stock[0].quantity, 2)
})

test('精确到期边界，逾期自动退原件，撤回与满仓转收件都只处理一次', (t) => {
  const { list, buy, advance, visit, send, quote, restart } = fixture(t)
  const uid = token()
  const old = list(a, 1600, 'modvest1', { uid, condition: 45 })
  const order = buy(b, 1, 'modvest1', 'worn')
  const active = list(a)
  const undo = request('cancel', active.revision, { order: active.receipt.order })
  assert.equal(send(a, undo).receipt.mailed, false)
  assert.equal(send(a, undo).receipt.replayed, true)
  assert.equal(visit(a).profile.layout.stash.at(-1).bound, false)
  visit(a, (p) => {
    while (deposit(p, 'wire')) {}
    p.inbox.pop()
  })
  advance(day - 1)
  assert.equal(quote(b, 'modvest1', 'worn').book.lots[0].order, old.receipt.order)
  advance(1)
  assert.throws(() => send(b, order), /变化/)
  assert.equal(quote(b, 'modvest1', 'worn').book.lots.length, 0)
  restart()
  const { profile } = visit(a)
  assert.equal(profile.credits, 10000 - 48 - 60)
  assert.equal(profile.inbox.length, 1)
  assert.equal(profile.inbox[0].condition, 45)
  assert.equal(profile.inbox[0].uid, uid)
  assert.equal(profile.inbox[0].bound, false)
  assert.equal(quote(a).history[0].kind, 'expired')
  assert.equal(quote(a).history[0].mailed, 1)
  assert.deepEqual(visit(a).profile, profile)
})

test('注入写入中断，托管、买家入库、订单、重试凭证和卖家入账一同回滚', (t) => {
  const { add, visit, sql, send, buy, quote, restart } = fixture(t)
  const before = add(a)
  const listing = request('list', before.revision, {
    item: 'cell',
    index: before.profile.stash.length - 1,
    price: 2000,
    policy: 1,
  })
  const interrupt = () =>
    sql.exec(`CREATE TRIGGER trip BEFORE UPDATE ON room_profiles
    BEGIN SELECT RAISE(ABORT,'test rollback'); END`)
  const resume = () => sql.exec('DROP TRIGGER trip')
  interrupt()
  assert.throws(() => send(a, listing), /test rollback/)
  resume()
  assert.deepEqual(visit(a), before)
  assert.equal(quote(a).orders.length, 0)
  assert.equal(sql.prepare('SELECT count(*) AS n FROM market_requests').get().n, 0)
  send(a, listing)
  const buyer = visit(b)
  const offer = buy(b)
  interrupt()
  assert.throws(() => send(b, offer), /test rollback/)
  resume()
  assert.deepEqual(visit(b), buyer)
  assert.equal(quote(a).orders.length, 1)
  assert.equal(quote(b).history.length, 0)
  assert.equal(sql.prepare('SELECT count(*) AS n FROM market_requests').get().n, 1)
  send(b, offer)
  interrupt()
  assert.throws(() => visit(a), /test rollback/)
  assert.equal(sql.prepare('SELECT delivered FROM market_orders').get().delivered, null)
  resume()
  restart()
  assert.equal(visit(a).profile.credits, 11740)
  assert.equal(quote(a).history.length, 2)
})

test('余额与仓位不足、绑定物品、特殊物品、锁定和套件都不会产生半笔委托', (t) => {
  const { list, add, send, visit, buy, quote } = fixture(t)
  const post = (index, item, price) =>
    send(a, request('list', visit(a).revision, { index, item, price, policy: 1 }))
  assert.throws(() => post(0, 'aid', 1500), /绑定/)
  for (const [id, meta, pattern] of [
    ['cell', { locked: true }, /锁定/],
    ['core', {}, /特殊/],
    ['modweapon1', { attached: { optic: { id: 'modoptic1', uid: token() } } }, /所含/],
  ]) {
    const state = add(a, id, meta)
    assert.throws(() => post(state.profile.stash.length - 1, id, 2000), pattern)
    assert.deepEqual(visit(a), state)
  }
  assert.equal(quote(a).orders.length, 0)
  const q = add(a)
  const i = q.profile.stash.length - 1
  assert.throws(() => post(i, 'cell', 1), /寄售价/)
  visit(a, (p) => (p.credits = 59))
  assert.throws(() => post(i, 'cell', 2000), /上架费/)
  visit(a, (p) => (p.credits = 10000))
  list(a)
  list(a)
  const poor = visit(b, (p) => (p.credits = 3999))
  assert.throws(() => send(b, buy(b, 2)), /余额/)
  assert.deepEqual(visit(b), poor)
  const full = visit(b, (p) => {
    p.credits = 10000
    while (deposit(p, 'wire')) {}
    p.inbox.pop()
  })
  assert.throws(() => send(b, buy(b, 2)), /仓库没有/)
  assert.deepEqual(visit(b), full)
  assert.equal(quote(b).stock[0].quantity, 2)
  assert.equal(quote(b).history.length, 0)
})

test('受限的寄售位、当日跨局保留、只返回最近 50 笔，旧重试长期有效', (t) => {
  const { list, visit, send, quote } = fixture(t)
  const first = list(a)
  for (let i = 0; i < 4; i++) list(a)
  assert.throws(() => list(a), /寄售位已满/)
  assert.equal(quote(a).orders.length, 5)
  visit(a, (p) => (p.baseLevels.trade = 3))
  for (let i = 5; i < 15; i++) list(a)
  assert.throws(() => list(a), /寄售位已满/)
  const cancel = (order) => send(a, request('cancel', visit(a).revision, { order }))
  for (const row of quote(a).orders) cancel(row.order)
  for (let i = 0; i < 26; i++) cancel(list(a, 1200, 'wire').receipt.order)
  assert.equal(quote(a).history.length, historyLimit)
  assert.ok(quote(a).history.every((row) => row.order !== first.receipt.order))
  const money = visit(a).profile.credits
  assert.equal(send(a, first.data).receipt.replayed, true)
  assert.equal(visit(a).profile.credits, money)
  assert.equal(quote(a).orders.length, 0)
})

test('卖家已入场时成交，房间持有档案，买家仍能结账，房间写回不覆盖卖家收入', (t) => {
  const { path, list, send, buy, visit, sql } = fixture(t)
  list(a)
  const room = openProfiles(path)
  t.after(() => room.close())
  const p = room.acquire(a)
  p.pending = { runId: 'map/1', secured: [], layout: { secured: [] }, kills: 0 }
  assert.equal(room.commit(a, p), true)
  const accepted = send(b, buy(b))
  assert.equal(accepted.profile.credits, 8000)
  assert.equal(sql.prepare('SELECT delivered FROM market_orders').get().delivered, null)
  assert.equal(p.credits, 9940)
  assert.throws(() => visit(a), /正在其他房间/)
  p.credits += 777
  p.runs++
  delete p.pending
  assert.equal(room.commit(a, p), true)
  assert.equal(visit(a).profile.credits, 11740 + 777)
  assert.equal(visit(a).profile.runs, 1)
})

test('准备后禁止交易，排队时拒绝匹配前的旧订单，状态心跳不附带整本行情', async (t) => {
  const { path, now, list } = fixture(t)
  const lobby = openLobby({ profileFile: path, now })
  t.after(() => lobby.close())
  list(a)
  const user = { id: b, name: '买家' }
  const action = (op, data = {}) => lobby.action(user, op, data)
  const market = action('market', { item: 'cell' })
  const command = request('buy', market.revision, selectLots(market.market.book, 1))
  assert.equal(action('state').market, undefined)
  action('create', { mode: 'squad', capacity: 1 })
  action('ready', { ready: true, revision: action('state').revision })
  assert.throws(() => action('trade', command), /准备/)
  action('queue')
  assert.throws(() => action('trade', command), /匹配/)
  action('dequeue')
  action('ready', { ready: false })
  assert.equal(action('trade', command).profile.credits, 8000)
})

function supplyFixture(t) {
  const db = fixture(t)
  const lobby = openLobby({ profileFile: db.path, now: db.now })
  t.after(() => lobby.close())
  const act = (op, data) => lobby.action({ id: b, name: '买家' }, op, data)
  const preview = () => {
    const { profile, revision, offers } = act('supply')
    const q = { ...profile, marketOffers: offers }
    return { q, revision, draft: outfit(q) }
  }
  const ticket = ({ q, draft, revision }) => {
    const report = kitQuote(q, draft)
    assert.ok(report.ready, report.reason)
    return {
      revision,
      code: encodeKit(draft),
      cost: report.cost,
      moves: draft.moves,
      orderLife: draft.orderLife,
      orders: purchaseIds(report),
    }
  }
  return { ...db, act, preview, ticket }
}

test('主副武器各补购一件同型号配件，依次成交并保留两件独立的市场编号', (t) => {
  const { list, preview, ticket, act } = supplyFixture(t)
  const main = token(), second = token()
  const one = list(a, 1810, 'modoptic1', { uid: main }).receipt
  const two = list(c, 1820, 'modoptic1', { uid: second }).receipt
  const cart = preview()
  Object.assign(cart.draft.gear, { secondary: 1, optic: 1, 'secondary.optic': 1 })
  const purchase = ticket(cart)
  assert.deepEqual(purchase.orders, [one.order, two.order])
  const { profile } = act('kit', purchase)
  assert.equal(profile.gearUids.optic, main)
  assert.equal(profile.gearUids['secondary.optic'], second)
  assert.equal(profile.credits, cart.q.credits - purchase.cost)
})

test('整套补购混用两名卖家和系统补给，保留实际耐久、实物编号、卖家应收和最终价格', (t) => {
  const { list, act, visit, preview, ticket, quote, restart } = supplyFixture(t)
  const uid = token()
  const vest = list(a, 1500, 'modvest1', { condition: 92, uid }).receipt
  const first = list(c, 1300, 'aid').receipt
  const second = list(a, 1400, 'aid').receipt
  const expensive = list(a, 1500, 'aid').receipt
  const before = preview()
  const { q, draft } = before
  assert.ok(!JSON.stringify(q.marketOffers).includes(uid))
  draft.gear.vest = 1
  draft.orderLife = { vest: 85 }
  draft.moves = Array.from({ length: 3 }, () => ({ from: 'shop', id: 'aid', to: 'pack' }))
  const command = ticket(before)
  assert.equal(command.cost, 1500 + 1300 + 1400 + 1450)
  assert.deepEqual(command.orders, [vest.order, first.order, second.order])
  const report = kitQuote(q, draft)
  const selected = confirmCart({ q, draft, report, ui: { omitted: new Set(['s:0']) } })
  assert.equal(selected.report.cost, 1500 + 1300 + 1400)
  assert.deepEqual(
    selected.lines.filter((l) => l.checked && l.key.startsWith('s:')).map((l) => l.cost),
    [1300, 1400],
  )
  assert.equal(selected.lines.filter((l) => l.checked && l.note.includes('玩家寄售')).length, 3)
  const { profile } = act('kit', command)
  assert.equal(profile.credits, 10000 - command.cost)
  assert.equal(profile.gearUids.vest, uid)
  assert.equal(profile.condition.vest, 92)
  assert.ok(!Object.hasOwn(profile, 'marketOffers'))
  assert.deepEqual(
    profile.layout.prepared.map((i) => i.source),
    ['market', 'market', 'shop'],
  )
  assert.ok(profile.layout.prepared.every((i) => i.bound))
  assert.equal(quote(b).history.length, 3)
  assert.equal(visit(c).profile.credits, 10000 - 39 + 1170)
  assert.equal(visit(a).profile.credits, 10000 - 45 - 42 - 45 + 1350 + 1260)
  assert.deepEqual(
    quote(a).orders.map((o) => o.order),
    [expensive.order],
  )
  assert.throws(() => act('kit', command), /仓库已更新/)
  restart()
  assert.deepEqual(visit(b).profile, profile)
})

test('已选商品被抢走且同价新单补位，配装拒绝整笔付款，卖家和其他挂单不受影响', (t) => {
  const { list, act, preview, ticket, send, buy, visit, quote, sql } = supplyFixture(t)
  const first = list(a, 1400, 'modvest1').receipt
  list(a, 1300, 'aid')
  const v = preview()
  v.draft.gear.vest = 1
  v.draft.moves = [{ from: 'shop', id: 'aid', to: 'pack' }]
  const command = ticket(v)
  const buyer = visit(b)
  const stolen = buy(c, 1, 'aid')
  send(c, stolen)
  list(a, 1300, 'aid')
  assert.throws(() => act('kit', command), /挂单已变化/)
  assert.deepEqual(visit(b), buyer)
  assert.equal(quote(b).history.length, 0)
  assert.equal(quote(b, 'modvest1').book.lots[0].order, first.order)
  const next = preview()
  next.draft = v.draft
  const updated = ticket(next)
  sql.exec(`CREATE TRIGGER fail_second BEFORE UPDATE ON market_orders
    WHEN NEW.state='sold' AND NEW.item='aid' BEGIN SELECT RAISE(ABORT,'second line failed'); END`)
  assert.throws(() => act('kit', updated), /second line failed/)
  sql.exec('DROP TRIGGER fail_second')
  assert.deepEqual(visit(b), buyer)
  assert.equal(quote(b).history.length, 0)
  assert.equal(quote(b, 'modvest1').book.lots[0].order, first.order)
  assert.equal(act('kit', updated).profile.credits, buyer.profile.credits - 2700)
})

test('仓库内整件补购从同一市场提货，拆出仍为原编号绑定件', (t) => {
  const { add, list, preview, act, visit, quote } = supplyFixture(t)
  const uid = token()
  const listed = list(a, 1810, 'modoptic1', { uid }).receipt
  const parent = add(b, 'modweapon1').profile.layout.stash.at(-1).uid
  const { q, revision } = preview()
  const changes = { optic: 'buy:modoptic1' }
  const offer = previewStored(q, parent, changes)
  assert.equal(offer.cost, 1810)
  const command = { parent, changes, cost: offer.cost, revision, orders: purchaseIds(offer) }
  assert.deepEqual(command.orders, [listed.order])
  assert.throws(() => act('workshop', { ...command, orders: [] }), /挂单已变化/)
  const result = act('workshop', command)
  const child = result.profile.layout.stash.at(-1).attached.optic
  assert.equal(child.uid, uid)
  assert.equal(child.bound, true)
  assert.equal(result.profile.credits, 8190)
  assert.equal(quote(a).orders.length, 0)
  const after = act('detach', { parent, child: uid, revision: result.revision })
  assert.equal(after.profile.layout.stash.at(-1).uid, uid)
  assert.equal(after.profile.layout.stash.at(-1).bound, true)
  assert.equal(visit(a).profile.credits, 10000 + listed.net)
})

test('改枪台只买配件，寄售原件直接入仓，写入失败可重试且不重复扣款或发货', (t) => {
  const { list, act, preview, visit, quote, sql } = supplyFixture(t)
  const uid = token()
  const listed = list(a, 1810, 'modoptic1', { uid }).receipt
  const { q, revision } = preview()
  const command = { loose: 'modoptic1', cost: 1810, orders: [listed.order], revision, requestId: token() }
  const before = visit(b)
  sql.exec(`CREATE TRIGGER stop_save BEFORE UPDATE ON room_profiles
    BEGIN SELECT RAISE(ABORT,'rollback purchase'); END`)
  assert.throws(() => act('workshop', command), /rollback purchase/)
  sql.exec('DROP TRIGGER stop_save')
  assert.deepEqual(visit(b), before)
  assert.equal(quote(a).orders[0].order, listed.order)
  assert.equal(quote(b).history.length, 0)
  const result = act('workshop', command)
  const { profile } = result
  assert.deepEqual(profile.stash, [...q.stash, command.loose])
  assert.equal(profile.layout.stash.at(-1).uid, uid)
  assert.equal(profile.layout.stash.at(-1).bound, true)
  assert.equal(profile.layout.stash.at(-1).source, 'market')
  assert.deepEqual(profile.gear, q.gear)
  assert.deepEqual(profile.gearUids, q.gearUids)
  assert.equal(profile.credits, q.credits - command.cost)
  assert.deepEqual(act('workshop', command).profile, profile)
  assert.equal(quote(a).orders.length, 0)
  assert.equal(visit(a).profile.credits, 10000 + listed.net)
})

test('改枪台单买拒绝换单、过期报价、混入枪械和指定实物，满仓和余额不足时保留原单', (t) => {
  const { list, send, act, preview, visit, quote } = supplyFixture(t)
  const old = list(a, 1810, 'modoptic1')
  const { revision } = preview()
  const command = { loose: 'modoptic1', cost: 1810, orders: [old.receipt.order], revision }
  const before = visit(b)
  send(a, request('cancel', old.revision, { order: old.receipt.order }))
  const next = list(c, 1810, 'modoptic1').receipt
  assert.throws(() => act('workshop', command), /挂单已变化/)
  command.orders = [next.order]
  for (const extra of [
    { loose: 'modweapon1' }, { loose: 'modvest1' }, { loose: ['modoptic1'] },
    { parent: token() }, { changes: {} }, { uid: token() },
  ]) assert.throws(() => act('workshop', { ...command, ...extra }), /单件枪械配件/)
  assert.throws(() => act('workshop', { ...command, cost: 1 }), /报价已变化/)
  assert.deepEqual(visit(b), before)
  const poor = visit(b, (p) => { p.credits = 1809 })
  assert.throws(() => act('workshop', { ...command, revision: poor.revision }), /余额不足/)
  assert.deepEqual(visit(b), poor)
  const full = visit(b, (p) => {
    p.credits = 10000
    while (deposit(p, 'wire')) {}
    p.inbox.pop()
  })
  assert.throws(() => act('workshop', { ...command, revision: full.revision }), /仓库没有足够空间/)
  assert.deepEqual(visit(b), full)
  assert.equal(quote(c).orders[0].order, next.order)
})

test('改枪台单买系统配件遇到满仓或售罄，库存与资金均不变', (t) => {
  const { act, visit, preview } = supplyFixture(t)
  const loose = 'modoptic1'
  const { q } = preview()
  const { cost, available } = gearOffer(q, loose)
  const command = { loose, cost, orders: [] }
  const full = visit(b, (p) => {
    while (deposit(p, 'wire')) {}
    p.inbox.pop()
  })
  assert.throws(() => act('workshop', { ...command, revision: full.revision }), /仓库没有足够空间/)
  assert.deepEqual(visit(b), full)
  const empty = visit(b, (p) => { p.exchange.purchased[loose] = available })
  assert.throws(() => act('workshop', { ...command, revision: empty.revision }), /售罄/)
  assert.deepEqual(visit(b), empty)
})

test('无枪单买系统配件只消耗一个库存，重新读取后保持原编号', (t) => {
  const { act, visit } = supplyFixture(t)
  const { profile: q, revision } = act('state')
  const loose = 'modoptic1'
  const { cost } = gearOffer(q, loose)
  const command = { loose, cost, orders: [], revision }
  const { profile } = act('workshop', command)
  assert.deepEqual(profile.stash, [...q.stash, loose])
  assert.deepEqual(profile.gear, q.gear)
  assert.deepEqual(profile.gearUids, q.gearUids)
  assert.equal(profile.credits, q.credits - cost)
  assert.equal(profile.layout.stash.at(-1).bound, true)
  assert.ok(profile.layout.stash.at(-1).uid)
  assert.equal(profile.exchange.purchased[loose], 1)
  assert.throws(() => act('workshop', command), /仓库已更新/)
  assert.deepEqual(visit(b).profile, profile)
})

test('匹配中只允许用当前房间状态买配件入库，出战装备保持锁定', (t) => {
  const { act, list, preview, visit } = supplyFixture(t)
  const uid = token()
  const loose = 'modoptic1'
  const { order, price: cost } = list(a, 1810, loose, { uid }).receipt
  const { q, revision, draft } = preview()
  const command = { loose, cost, orders: [order], revision, requestId: token() }
  act('create', { mode: 'squad', capacity: 1 })
  act('ready', { ready: true, revision })
  assert.throws(() => act('workshop', command), /取消准备/)
  const { room: { stamp } } = act('queue')
  assert.throws(() => act('workshop', command), /匹配状态已变化/)
  draft.gear.optic = 1
  assert.throws(() => act('kit', { ...command, code: encodeKit(draft), stamp }), /取消匹配/)
  assert.equal(visit(b).revision, revision)
  const paid = act('workshop', { ...command, stamp })
  assert.equal(paid.room.phase, 'queued')
  assert.equal(paid.profile.credits, q.credits - cost)
  assert.deepEqual(paid.profile.stash, [...q.stash, loose])
  assert.equal(paid.profile.layout.stash.at(-1).uid, uid)
  for (const key of ['gear', 'gearUids', 'condition', 'prepared', 'secured'])
    assert.deepEqual(paid.profile[key], q[key])
  assert.deepEqual(act('workshop', { ...command, stamp }).profile, paid.profile)
})

test('系统更便宜、本人委托或所选耐久不足时，保留原挂单，拒绝降级', (t) => {
  const { list, act, preview, ticket, quote } = supplyFixture(t)
  list(a, 2200, 'modvest1')
  list(c, 1400, 'modvest1', { condition: 80 })
  list(b, 1390, 'modvest1')
  const state = preview()
  const { q, draft } = state
  assert.equal(gearOffer(q, 'modvest1').marketOrder, undefined)
  assert.equal(gearOffer(q, 'modvest1', 85).marketOrder, undefined)
  draft.gear.vest = 1
  const command = ticket(state)
  assert.deepEqual(command.orders, [])
  assert.equal(act('kit', command).profile.condition.vest, 100)
  for (const user of [a, b, c]) assert.equal(quote(user).orders.length, 1)
})

test('行情缓存不混账号，另一连接新增、撤单和无写入时自然到期均能及时反映', (t) => {
  const { path, now, list, quote, send, advance } = fixture(t)
  const mirror = openProfiles(path, { trading: true, now })
  t.after(() => mirror.close())
  const book = (account) => mirror.quotes(account, { item: 'cell' })
  assert.deepEqual(book(b).stock, [])
  const low = list(a, 1800)
  assert.equal(book(b).stock[0].price, 1800)
  assert.equal(book(a).stock.length, 0)
  list(c, 2100)
  assert.equal(book(a).stock[0].price, 2100)
  assert.equal(book(b).stock[0].quantity, 2)
  assert.equal(book(c).stock[0].price, 1800)
  send(a, request('cancel', low.revision, { order: low.receipt.order }))
  assert.equal(book(b).stock[0].price, 2100)
  assert.equal(book(c).stock.length, 0)
  assert.equal(book(b).stock[0].quantity, 1)
  advance(day)
  assert.equal(book(b).stock.length, 0)
  assert.equal(quote(a).book.lots.length, 0)
})

test('到期清理遇写锁延后，卖家未上线也不再能买，回库只在卖家取得档案时执行', (t) => {
  const { path, now, list, quote, advance, sql, visit } = fixture(t)
  const manager = openProfiles(path, { trading: true, now })
  t.after(() => manager.close())
  list(a)
  assert.equal(manager.expire(), 0)
  advance(day)
  sql.exec('BEGIN IMMEDIATE')
  assert.equal(manager.expire(), 0)
  assert.equal(quote(b).book.lots.length, 0)
  sql.exec('ROLLBACK')
  assert.equal(manager.expire(), 1)
  assert.equal(manager.expire(), 0)
  assert.equal(
    sql.prepare("SELECT count(*) AS n FROM market_orders WHERE state='expired' AND delivered IS NULL").get()
      .n,
    1,
  )
  assert.equal(visit(a).profile.stash.at(-1), 'cell')
  assert.equal(quote(a).history[0].kind, 'expired')
  assert.equal(sql.prepare('SELECT count(*) AS n FROM market_orders WHERE delivered IS NULL').get().n, 0)
})

test('只读对账包含待支付货款，不触发领取，并能识别单笔错误以及总账差额', (t) => {
  const { list, path, sql, send, buy, visit, now, advance } = fixture(t)
  assert.equal(auditMarket(path, now()).ok, true)
  list(a)
  list(a)
  send(b, buy(b))
  const pending = auditMarket(path, now())
  assert.equal(pending.ok, true)
  assert.equal(pending.open, 1)
  assert.equal(pending.due, 1)
  assert.equal(pending.pending, 1800)
  assert.equal(pending.commission, 200)
  assert.equal(pending.listing, 120)
  assert.equal(pending.events, 3)
  assert.deepEqual(auditMarket(path, now()), pending)
  advance(day)
  assert.equal(auditMarket(path, now()).returns, 1)
  visit(a)
  const done = auditMarket(path, now())
  assert.equal(done.ok, true)
  assert.equal(done.pending, 0)
  assert.equal(done.returns, 0)
  assert.equal(done.events, 5)
  sql.exec("UPDATE market_events SET delta=delta+7 WHERE kind='sold'")
  const broken = auditMarket(path, now())
  assert.equal(broken.ok, false)
  assert.equal(broken.imbalance, 7)
  assert.equal(broken.invalid, 1)
  sql.exec("UPDATE market_events SET delta=delta-7 WHERE kind='bought'")
  assert.equal(auditMarket(path, now()).imbalance, 0)
  assert.equal(auditMarket(path, now()).ok, false)
})

test('补购回包丢失后重连只返回一次成交，订单、手续费和买方余额不重复，令牌不能换单', (t) => {
  const { list, act, preview, ticket, quote, visit, add, sql, now, path } = supplyFixture(t)
  const uid = token()
  const accepted = list(a, 1500, 'modvest1', { uid }).receipt
  const value = preview()
  value.draft.gear.vest = 1
  const cmd = { ...ticket(value), requestId: token() }
  const bought = act('kit', cmd)
  assert.equal(bought.profile.gearUids.vest, uid)
  assert.deepEqual(bought.receipt.orders, [accepted.order])
  assert.equal(bought.receipt.total, 1500)
  assert.equal(bought.receipt.kind, 'kit')
  assert.equal(bought.profile.credits, 8500)
  const current = add(b, 'aid')
  const replay = act('kit', cmd)
  assert.deepEqual(replay.receipt, { ...bought.receipt, replayed: true })
  assert.deepEqual(replay.profile, current.profile)
  assert.equal(replay.revision, current.revision)
  assert.ok(!Object.hasOwn(replay.profile, 'marketOffers'))
  assert.throws(() => act('kit', { ...cmd, cost: 1400 }), /编号已使用/)
  assert.throws(() => act('workshop', cmd), /编号已使用/)
  assert.equal(quote(b).history.length, 1)
  assert.equal(visit(a).profile.credits, 10000 - 45 + 1350)
  assert.equal(visit(a).profile.credits, 10000 - 45 + 1350)
  assert.equal(sql.prepare('SELECT count(*) n FROM market_events').get().n, 3)
  assert.equal(auditMarket(path, now()).ok, true)
})

test('南线列车实局搜取、撤离、托管和跨账号成交，原件编号贯穿仓库与买家，回款仅发一次通知', async (t) => {
  const { path, now, visit, send, buy, restart } = fixture(t)
  const store = openProfiles(path)
  t.after(() => store.close())
  const world = spillwayWorld()
  const id = 'market-return'
  // A regular supply case in the freight hall contains a tradable rig on this seed.
  const room = createRoom({ id, world, seed: 35, persist: store.commit, persistAll: store.commitAll })
  const loaded = store.acquire(a)
  const previous = loaded.stash.length
  const box = 'field.-159:117:0'
  const nav = transit(world.solids)
  const crates = world.map.containers
  const target = crates.find(c => c.id === box)
  const start = approachBox({ world, nav, crates, p: world.map.entries[1] }, target)
  assert.ok(start)
  const peer = room.admit(a, loaded, 0, { x: start.x, z: start.z, yaw: Math.atan2(start.x-target.x,start.z-target.z) })
  let seq = 0
  function step(n = 1) {
    while (n-- > 0) room.step()
  }
  function act(type, args) {
    assert.equal(peer.send(command(id, ++seq, type, args)), 'queued')
    step()
    assert.deepEqual(peer.read().receipts.at(-1), { seq, code: 'ok' })
  }
  const item = 'modrig1'
  act('open', { box })
  step(270)
  const { items, revision } = peer.read().search
  const index = items.indexOf(item)
  assert.ok(index >= 0)
  act('take', { box, index, revision })
  act('close')
  assert.deepEqual(peer.read().self.bag, [item])
  const gate = world.map.exits.find((e) => e.id === 'D')
  const route = nav.route(peer.read().self, { ...gate, y: 0 })
  assert.ok(route.length)
  for (const target of route) {
    for (let i = 0; i < 30; i++) {
      const { x, z } = peer.read().self
      const distance = Math.hypot(x - target.x, z - target.z)
      if (distance < 0.14) break
      assert.ok(i < 29, JSON.stringify({ x, z, target }))
      act('move', { yaw: Math.atan2(x - target.x, z - target.z), dx: 0, dz: 1, run: false, crouch: false })
      if (distance > 0.5) step(2)
    }
  }
  step(TICK_HZ * (EXIT_SECONDS + 1))
  assert.equal(peer.read().result.reason, 'extracted')
  const result = visit(a)
  assert.equal(result.profile.stash[previous], item)
  const original = result.profile.layout.stash[previous]
  assert.equal(original.bound, false)
  assert.equal(original.source, 'raid')
  assert.ok(original.uid)
  const price = priceRange(item).suggested
  const { receipt, profile } = send(
    a,
    request('list', result.revision, { item, index: previous, price, policy: policy.version }),
  )
  assert.ok(!profile.layout.stash.some((it) => it.uid === original.uid))
  const lobby = openLobby({ profileFile: path, now })
  t.after(() => lobby.close())
  const view = () => lobby.action({ id: a, name: '卖家' }, 'state')
  const before = view()
  const transfer = send(b, buy(b, 1, item))
  assert.equal(transfer.profile.layout.stash.at(-1).uid, original.uid)
  assert.equal(transfer.profile.layout.stash.at(-1).bound, true)
  assert.equal(transfer.profile.credits, 10000 - price)
  assert.throws(
    () =>
      send(
        b,
        request('list', transfer.revision, {
          item,
          index: transfer.profile.stash.length - 1,
          price,
          policy: policy.version,
        }),
      ),
    /绑定/,
  )
  restart()
  assert.equal(auditMarket(path, now()).pending, receipt.payout)
  const previewStore = openProfiles(path, { trading: true, now })
  t.after(() => previewStore.close())
  assert.deepEqual(Object.keys(previewStore.preview(a)).sort(), ['characterId', 'gear'])
  assert.equal(auditMarket(path, now()).pending, receipt.payout)
  const after = view()
  assert.deepEqual(after.settlement, { sold: 1, credits: receipt.payout, returned: 0, mailed: 0 })
  assert.match(settlementNotice(after.settlement), /成交 1 件/)
  assert.equal(walletOnly(before, after), true)
  assert.equal(walletOnly(before, { ...after, user: { id: b } }), false)
  assert.equal(walletOnly(before, { ...after, profile: { ...after.profile, stash: [] } }), false)
  assert.equal(after.profile.credits, result.profile.credits + receipt.net)
  assert.equal(view().settlement, undefined)
  assert.equal(visit(b).profile.layout.stash.at(-1).uid, original.uid)
  assert.equal(auditMarket(path, now()).ok, true)
})

test('在线维护即时阻止新挂单、直购和混合补购，仍可收款、查原回执、撤回和到期退件', (t) => {
  const { path, now, sql, list, quote, buy, send, visit, act, preview, ticket, restart, advance, add } =
    supplyFixture(t)
  list(a, 1800)
  const second = list(a, 2000)
  const vest = list(a, 1500, 'modvest1')
  const first = buy(c)
  send(c, first)
  const current = buy(b)
  const value = preview()
  value.draft.gear.vest = 1
  const cmd = ticket(value)
  assert.deepEqual(cmd.orders, [vest.receipt.order])
  const before = visit(b)
  const source = add(c)
  const post = request('list', source.revision, {
    item: 'cell',
    index: source.profile.stash.length - 1,
    price: 2100,
    policy: policy.version,
  })
  assert.equal(controlMarket(path).paused, false)
  const paused = controlMarket(path, 'pause')
  assert.equal(paused.paused, true)
  assert.deepEqual(controlMarket(path, 'pause'), paused)
  restart()
  assert.equal(quote(b).paused, true)
  assert.deepEqual(Object.keys(act('supply').offers), [])
  assert.throws(() => send(c, post), /维护中/)
  assert.throws(() => send(b, current), /维护中/)
  assert.throws(() => act('kit', cmd), /维护中/)
  assert.equal(send(c, first).receipt.replayed, true)
  assert.deepEqual(visit(b), before)
  assert.deepEqual(visit(c), source)
  assert.equal(auditMarket(path, now()).pending, 1620)
  const paid = visit(a)
  assert.equal(auditMarket(path, now()).pending, 0)
  const back = send(a, request('cancel', paid.revision, { order: second.receipt.order }))
  assert.equal(back.profile.stash.at(-1), 'cell')
  advance(day)
  assert.equal(visit(a).profile.stash.at(-1), 'modvest1')
  assert.equal(auditMarket(path, now()).ok, true)
  assert.equal(controlMarket(path, 'resume').paused, false)
  assert.equal(quote(b).paused, false)
  assert.equal(send(c, post).receipt.price, 2100)
  assert.equal(sql.prepare('SELECT count(*) n FROM market_modes').get().n, 3)
  assert.equal(auditMarket(path, now()).ok, true)
})

test('结构升级保留在售委托、待领货款和历史回执，运维工具不能误建数据库或改动旧版本', (t) => {
  const { path, now, sql, list, buy, send, quote, restart, visit } = fixture(t)
  const first = list(a, 1800)
  const second = list(a, 2100)
  const payment = buy(b)
  send(b, payment)
  const wrong = join(path, '..', 'not-a-database.sqlite')
  assert.throws(() => controlMarket(wrong, 'pause'), /ENOENT/)
  assert.throws(() => controlMarket(path, 'enable'), /未知/)
  sql.exec(
    'DROP TABLE market_favorites; DROP INDEX market_bought; DROP TABLE market_modes; UPDATE market_schema SET version=1',
  )
  assert.throws(() => controlMarket(path, 'resume'), /版本不兼容/)
  assert.throws(() => auditMarket(path, now()), /版本不兼容/)
  restart()
  assert.equal(controlMarket(path).paused, false)
  assert.equal(quote(b).book.lots[0].order, second.receipt.order)
  assert.equal(auditMarket(path, now()).pending, first.receipt.payout)
  assert.equal(send(b, payment).receipt.replayed, true)
  assert.equal(visit(a).profile.credits, 10000 + first.receipt.net - second.receipt.listing)
  assert.equal(auditMarket(path, now()).ok, true)
})

test('同档首件耐久低于预设时，配装按限价挑首件合格品，交易行直购仍按完整价格队列', (t) => {
  const { list, act, preview, ticket, quote, visit, send, buy } = supplyFixture(t)
  const first = list(c, 1390, 'modvest1', { condition: 83 }).receipt
  const uid = token()
  const eligible = list(a, 1420, 'modvest1', { uid, condition: 88 }).receipt
  const next = list(c, 1430, 'modvest1', { condition: 95 }).receipt
  const state = preview()
  state.draft.gear.vest = 1
  state.draft.orderLife = { vest: 85 }
  const command = ticket(state)
  assert.deepEqual(command.orders, [eligible.order])
  const direct = buy(b, 1, 'modvest1', 'used')
  assert.deepEqual(direct.orders, [first.order])
  assert.throws(() => send(b, { ...direct, orders: [eligible.order], total: eligible.price }), /挂单或价格/)
  const filled = act('kit', command)
  assert.equal(filled.profile.credits, 10000 - eligible.price)
  assert.equal(filled.profile.gearUids.vest, uid)
  assert.equal(filled.profile.condition.vest, 88)
  assert.deepEqual(
    quote(b, 'modvest1', 'used').book.lots.map((l) => l.order),
    [first.order, next.order],
  )
  assert.equal(visit(a).profile.credits, 10000 + eligible.net)
})

test('最近购买按本人买入时间去重，配装同样计入，系统补给、上架和卖家到账不计入', (t) => {
  const { list, buy, send, quote, act, preview, ticket, restart } = supplyFixture(t)
  list(a, 1800)
  list(a, 2000)
  list(a, 1500, 'modvest1')
  send(b, buy(b))
  const state = preview()
  state.draft.gear.vest = 1
  state.draft.moves = [{ from: 'shop', to: 'pack', id: 'aid' }]
  act('kit', ticket(state))
  assert.deepEqual(
    quote(b).purchases.map((row) => row.item),
    ['modvest1', 'cell'],
  )
  send(b, buy(b))
  restart()
  assert.deepEqual(
    quote(b).purchases.map((row) => [row.item, row.price]),
    [
      ['cell', 2000],
      ['modvest1', 1500],
    ],
  )
  assert.deepEqual(quote(a).purchases, [])
  assert.deepEqual(quote(c).purchases, [])
})

test('预览复用匿名报价时仍排除自己、补足下一位卖家，并按实际到期时间和其他进程写入刷新', (t) => {
  const { path, now, visit, list, advance, quote, send, buy } = fixture(t)
  const reader = openProfiles(path, { trading: true, now })
  t.after(() => reader.close())
  assert.deepEqual(Object.keys(reader.supply(b)), [])
  for (const user of [a, c]) visit(user, (p) => (p.baseLevels.trade = 3))
  for (let n = 0; n < 12; n++) list(a, 1300, 'aid')
  advance(500)
  for (let n = 0; n < 12; n++) list(c, 1350, 'aid')
  const another = list(c, 1500, 'modvest1', { condition: 92 })
  const low = list(a, 1440, 'modvest1', { condition: 88 })
  function check(user) {
    const stock = reader.supply(user)
    assert.deepEqual(stock.aid?.new ?? [], quote(user, 'aid').book.lots)
    assert.ok(!JSON.stringify(stock).includes('owner'))
    return stock
  }
  const publicRows = check(b)
  assert.equal(publicRows.aid.new.length, policy.maxPurchase)
  assert.throws(() => (publicRows.aid.new[0].price = 42), TypeError)
  assert.equal(check(a).aid.new.length, 12)
  assert.equal(check(c).aid.new.length, 12)
  assert.equal(check(a).modvest1.used[0].order, another.receipt.order)
  assert.equal(check(b).modvest1.used[0].order, low.receipt.order)
  send(b, buy(b, 1, 'modvest1', 'used'))
  assert.equal(check(b).modvest1.used[0].order, another.receipt.order)
  assert.ok(!check(c).modvest1)
  advance(day - 500)
  assert.equal(check(b).aid.new.length, 12)
  assert.deepEqual(Object.keys(check(c)), [])
  advance(500)
  assert.deepEqual(Object.keys(check(b)), [])
})
