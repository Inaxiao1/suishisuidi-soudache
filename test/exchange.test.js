import { test } from 'node:test'
import assert from 'node:assert/strict'
import { catalog, deposit, metadata, withdraw } from '../src/cargo.js'
import { base } from '../src/rules.js'
import { initOutpost } from '../src/outpost.js'
import {
  blockedReason,
  tradeSlots,
  tradeItems,
  marketQuote,
  buyExchange,
  buyQuote,
  cancelExchange,
  consign,
  fees,
  historyLimit,
  settleExchange,
} from '../src/exchange.js'
import { exchangeAction, exchangePage, focusExchange } from '../src/exchangeUI.js'

function profile(...ids) {
  const q = initOutpost(base())
  q.credits = 1e6
  catalog(q)
  for (const id of ids) assert.ok(deposit(q, id, { source: 'raid' }))
  return q
}
const reload = (q) => JSON.parse(JSON.stringify(q))
const empty = { sold: 0, returned: 0, mailed: 0, credits: 0 }

test('离线行情由行动期数决定，分档成交、消耗库存，刷新不能恢复报价或重复下单', () => {
  const q = profile()
  assert.equal(tradeItems.length, 170)
  assert.equal(new Set(tradeItems).size, 170)
  assert.equal(tradeItems.filter((id) => id.startsWith('mod')).length, 153)
  for (const id of tradeItems) {
    const book = marketQuote(q, id)
    assert.deepEqual(book, marketQuote(reload(q), id))
    assert.equal(book.asks.length, 5)
    assert.ok(
      book.asks.every(
        (a, i) => a.left > 0 && a.price > book.base && (!i || book.asks[i - 1].price < a.price),
      ),
    )
  }
  const book = marketQuote(q, 'wire')
  const [a, b] = book.asks
  const quote = buyQuote(q, 'wire', a.left + 1)
  assert.equal(quote.cost, a.price * a.left + b.price)
  const before = q.credits
  assert.ok(buyExchange(q, quote))
  assert.equal(q.credits, before - quote.cost)
  assert.equal(q.stash.length, quote.count)
  for (const pos of q.layout.stash)
    assert.deepEqual(metadata(pos), { bound: true, source: 'market', locked: false })
  assert.match(blockedReason(q, 0), /绑定/)
  assert.equal(consign(q, 0, 'wire', book.best, 1), false)
  const next = marketQuote(q, 'wire')
  assert.equal(next.available, book.available - quote.count)
  assert.equal(next.asks[0].left, 0)
  assert.equal(buyExchange(q, quote), false)
  assert.ok(buyExchange(q, buyQuote(q, 'wire', next.available)))
  assert.equal(marketQuote(reload(q), 'wire').available, 0)
  assert.equal(buyQuote(q, 'wire', 1), null)
  q.runs++
  assert.deepEqual(settleExchange(q), empty)
  const refreshed = marketQuote(q, 'wire')
  assert.equal(refreshed.previous, book.open)
  assert.ok(refreshed.available > 0)
  assert.equal(buyExchange(q, quote), false)
})
test('购入必须整单可放，余额、特殊物品、越界、过期与篡改报价不会增加物品或收件', () => {
  const q = profile(...Array(88).fill('wire'))
  const valid = buyQuote(q, 'wire', 2)
  const before = structuredClone(q)
  for (const id of ['core', 'horse', 'constructor', '__proto__', '']) assert.equal(buyQuote(q, id), null)
  for (const count of [-1, 0, 0.5, NaN, Infinity, 1000]) assert.equal(buyQuote(q, 'wire', count), null)
  assert.equal(buyExchange(q, { ...valid, cost: 0 }), false)
  assert.equal(buyExchange(q, { ...valid, period: 1 }), false)
  assert.equal(buyExchange(q, buyQuote(q, 'wire', 3)), false)
  assert.equal(buyExchange(q, buyQuote(q, 'board', 1)), false)
  assert.deepEqual(q, before)
  q.credits = valid.cost - 1
  assert.equal(buyExchange(q, valid), false)
  q.credits++
  assert.ok(buyExchange(q, valid))
  assert.equal(q.credits, 0)
  assert.equal(q.inbox.length, 0)
})
test('同名物品按仓位区分，绑定、锁定和特殊物资不可上架，保证金不足时保留物资', () => {
  const q = profile('wire', 'wire', 'core', 'horse', 'wire')
  q.layout.stash[0].bound = true
  q.layout.stash[1].locked = true
  const { min: price, max } = marketQuote(q, 'wire')
  const before = structuredClone(q)
  for (let i = 0; i < 4; i++) {
    assert.ok(blockedReason(q, i))
    assert.equal(consign(q, i, q.stash[i], price, 1), false)
  }
  for (const bad of [null, 0, -9, price - 1, price + 0.1, max + 1, NaN, Infinity])
    assert.equal(consign(q, 4, 'wire', bad, 1), false)
  assert.equal(consign(q, 4, 'wire', price, 2), false)
  assert.equal(consign(q, 4, 'part', price, 1), false)
  assert.deepEqual(q, before)
  q.credits = 0
  assert.equal(consign(q, 4, 'wire', price, 1), false)
  assert.equal(q.stash.length, 5)
})
test('托管与成交逐单入账，手续费向上取整，行动后自动返还保证金且读档不会重领', () => {
  for (const term of [1, 3]) {
    const q = profile('wire')
    const { min: price } = marketQuote(q, 'wire')
    const fee = fees(price, term)
    assert.equal(fee.deposit, Math.ceil((price * 2) / 100))
    assert.equal(fee.fee, Math.ceil((price * (term === 1 ? 6 : 8)) / 100))
    const order = consign(q, 0, 'wire', price, term)
    assert.equal(q.credits, 1e6 - fee.deposit)
    assert.deepEqual(q.stash, [])
    assert.deepEqual(settleExchange(q), empty)
    const saved = reload(q)
    saved.runs++
    assert.deepEqual(settleExchange(saved), { ...empty, sold: 1, credits: fee.net + fee.deposit })
    assert.equal(saved.credits, 1e6 + fee.net)
    assert.equal(saved.exchange.orders.length, 0)
    assert.equal(cancelExchange(saved, order.serial), false)
    const loaded = reload(saved)
    assert.deepEqual(settleExchange(loaded), empty)
    assert.deepEqual(loaded, saved)
    assert.equal(
      saved.exchange.history.reduce((n, r) => n + r.delta, 0),
      fee.net,
    )
  }
})
test('托管撤单保留原始来源，超时限返还一次，库满时转收件并不退保证金', () => {
  const q = profile('wire', 'board')
  const { max } = marketQuote(q, 'wire')
  const order = consign(q, 0, 'wire', max, 3)
  const temp = consign(q, 0, 'board', marketQuote(q, 'board').max, 1)
  assert.deepEqual(cancelExchange(q, temp.serial), { id: 'board', mailed: false })
  assert.equal(q.layout.stash[0].source, 'raid')
  assert.equal(cancelExchange(q, temp.serial), false)
  while (q.stash.length < 87) assert.ok(deposit(q, 'wire'))
  const held = q.credits
  assert.equal(held, 1e6 - fees(max, 3).deposit - fees(temp.price, 1).deposit)
  q.runs = 2
  assert.deepEqual(settleExchange(q), empty)
  assert.equal(q.exchange.orders[0].serial, order.serial)
  q.runs++
  assert.deepEqual(settleExchange(q), { ...empty, returned: 1, mailed: 1 })
  assert.equal(q.credits, held)
  assert.equal(q.inbox.length, 1)
  assert.equal(q.inbox[0].source, 'raid')
  assert.equal(q.exchange.history[0].type, 'expired')
  assert.equal(cancelExchange(q, order.serial), false)
  assert.deepEqual(settleExchange(q), empty)
  assert.equal(q.inbox.length, 1)
})
test('交易中心解锁更多委托。每期买方数量有限，先低价后时间，跨期补结与逐局一致', () => {
  const q = profile(...Array(16).fill('wire'))
  const { min } = marketQuote(q, 'wire')
  for (const [level, slots] of [5, 8, 11, 15].entries()) {
    q.baseLevels.trade = level
    assert.equal(tradeSlots(q), slots)
    while (q.stash.length > 16 - slots) {
      const price = q.stash.length > 11 ? min + 2 : min
      assert.ok(consign(q, 0, 'wire', price, 3))
    }
    assert.equal(consign(q, 0, 'wire', min, 3), false)
  }
  const copy = reload(q)
  q.runs++
  const report = settleExchange(q)
  assert.ok(report.sold >= 1 && report.sold <= 5)
  const sold = q.exchange.history.filter((row) => row.type === 'sold')
  assert.deepEqual(
    sold.map((r) => r.serial).reverse(),
    Array.from({ length: report.sold }, (_, i) => 6 + i),
  )
  for (let i = 0; i < 2; i++) {
    q.runs++
    settleExchange(q)
  }
  copy.runs = 3
  settleExchange(copy)
  assert.deepEqual(copy, q)
  assert.equal(copy.exchange.orders.length, 0)
  assert.equal(copy.stash.length + copy.exchange.history.filter((r) => r.type === 'sold').length, 16)
})
test('流水限 50 条，删去早期流水不影响委托唯一编号', () => {
  const q = profile('wire')
  const { min } = marketQuote(q, 'wire')
  for (let i = 1; i < 32; i++) {
    const o = consign(q, 0, 'wire', min, 3)
    assert.equal(o.serial, i)
    assert.ok(cancelExchange(q, i))
  }
  assert.equal(q.exchange.history.length, historyLimit)
  assert.equal(q.exchange.history[0].serial, 31)
  assert.equal(cancelExchange(q, 1), false)
})
test('交易页按实体定位、逐步确认，刷新选择不误扣款，寄售与撤单均须确认', () => {
  const q = profile('wire', 'wire')
  const s = { page: 'exchange', raid: { profile: q } }
  const hooks = { done() {}, repaint() {}, info() {} }
  const act = (k) => {
    const [a, b] = k.split('-')
    assert.equal(exchangeAction(s, a, b, hooks), true)
    return exchangePage(s)
  }
  assert.match(exchangePage(s), /离线模拟/)
  assert.match(act('exReview-buy'), /确认购买/)
  act('exQty-more')
  act('exAccept')
  assert.equal(q.stash.length, 2)
  act('exReview-buy')
  act('exAccept')
  assert.equal(q.stash.length, 4)
  assert.match(act('exTab-sell'), /已绑定/)
  focusExchange(s, 'wire', 1)
  assert.equal(s.exIndex, 1)
  act('exReview-list')
  withdraw(q, 0)
  act('exAccept')
  assert.equal(q.stash.length, 3)
  act('exSell-0')
  act('exReview-list')
  assert.match(act('exAccept'), /委托单 #1/)
  assert.match(act('exCancel-1'), /确认撤单/)
  assert.match(act('exAccept'), /暂无托管物资/)
  assert.match(act('exTab-records'), /原物已退回仓库/)
  assert.equal(exchangeAction(s, 'market', null, hooks), false)
})

test('恢复存档时拒绝重复委托、已退回的委托和内容冲突的托管凭据', () => {
  const q = profile('wire', 'wire')
  const { min } = marketQuote(q, 'wire')
  const canceled = consign(q, 0, 'wire', min, 1)
  const live = consign(q, 0, 'wire', min, 1)
  cancelExchange(q, canceled.serial)
  q.exchange.orders.push(canceled, reload(live), { ...live, serial: 3, item: { id: 'core' } })
  q.runs++
  const status = settleExchange(q)
  assert.equal(status.sold, 1)
  assert.equal(q.exchange.orders.length, 0)
  assert.deepEqual(q.stash, ['wire'])
  assert.equal(q.credits, 1e6 + fees(min, 1).net - fees(min, 1).deposit)
})

test('从基地进入采购，选取目标缺口，购买后更新扩建材料数量', () => {
  const q = profile('relay')
  q.goal = 'store'
  const s = { page: 'exchange', raid: { profile: q } }
  focusExchange(s, 'relay')
  assert.match(exchangePage(s), /目标缺 2 件/)
  const hooks = { done() {}, repaint() {}, info() {} }
  exchangeAction(s, 'exQty', 'need', hooks)
  assert.equal(s.exCount, 2)
  exchangeAction(s, 'exReview', 'buy', hooks)
  exchangeAction(s, 'exAccept', undefined, hooks)
  assert.equal(q.stash.length, 3)
  assert.doesNotMatch(exchangePage(s), /目标缺/)
})

test('头盔和护甲分三种成色，旧库存各自限量，按选定耐久入库，跨期恢复', () => {
  const q = profile(),
    id = 'modvest2'
  const quotes = [100, 85, 55].map((n) => buyQuote(q, id, 1, n))
  assert.deepEqual(
    quotes.map((v) => v.cost),
    [9393, 9065, 8409],
  )
  const before = reload(q)
  assert.equal(buyExchange(q, { ...quotes[2], condition: 85 }), false)
  assert.equal(buyQuote(q, id, 1, 0), null)
  assert.equal(buyQuote(q, id, 1, '85'), null)
  assert.equal(buyQuote(q, 'wire', 1, 55), null)
  assert.deepEqual(reload(q), before)
  assert.ok(buyExchange(q, quotes[2]))
  assert.equal(q.layout.stash[0].condition, 55)
  assert.equal(q.layout.stash[0].bound, true)
  assert.equal(buyExchange(q, quotes[2]), false)
  const loaded = reload(q)
  settleExchange(loaded)
  assert.equal(marketQuote(loaded, id, 55).available, quotes[2].available - 1)
  assert.deepEqual(buyQuote(loaded, id), quotes[0])
  assert.ok(buyExchange(loaded, quotes[1]))
  assert.equal(loaded.layout.stash[1].condition, 85)
  assert.equal(loaded.exchange.history[0].condition, 85)
  loaded.runs++
  settleExchange(loaded)
  assert.deepEqual(loaded.exchange.purchased, {})
  assert.equal(buyExchange(loaded, quotes[0]), false)
})
test('三种成色按相同规则逐级涨价，最低价高于回收价，切换成色撤销待付订单', () => {
  const q = profile()
  for (q.runs = 0; q.runs < 80; q.runs++) {
    for (const slot of ['helmet', 'vest']) {
      for (const n of [55, 85, 100]) {
        let previous = 0
        for (let t = 1; t <= 6; t++) {
          const quote = marketQuote(q, 'mod' + slot + t, n)
          assert.ok(quote.best > quote.base)
          assert.ok(quote.best > previous)
          previous = quote.best
        }
      }
    }
  }
  const s = { page: 'exchange', raid: { profile: q } },
    hooks = { done() {}, repaint() {}, info() {} }
  focusExchange(s, 'modhelmet5')
  exchangeAction(s, 'exReview', 'buy', hooks)
  assert.ok(s.pick.quote)
  exchangeAction(s, 'exLife', '55', hooks)
  assert.equal(s.pick, null)
  assert.match(exchangePage(s), /耐久 55%/)
  exchangeAction(s, 'exReview', 'buy', hooks)
  exchangeAction(s, 'exAccept', null, hooks)
  assert.equal(q.layout.stash[0].condition, 55)
})
