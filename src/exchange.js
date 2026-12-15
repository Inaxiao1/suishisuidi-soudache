// The local exchange advances with finished expeditions. All quotes and fills
// for a given period can be reproduced after a reload without a network clock.
import { wearSlots } from './kitCatalog.js'
import { lootCatalog } from './content/loot.js'
import { items, canDeposit, deposit, withdraw } from './cargo.js'

export const { tradeGroups, tradeItems } = lootCatalog
export const periods = [1, 3]
export const historyLimit = 50
export const tradeable = (id) => tradeItems.includes(id)
const integer = (n) => Number.isSafeInteger(n) && n >= 0
const roundOf = (q) => (integer(q.runs) ? q.runs : 0)
export const tradeSlots = (q) => {
  const level = q.baseLevels?.trade
  return integer(level) ? ([5, 8, 11, 15][level] ?? 5) : 5
}
export function blockedReason(q, i) {
  if (!integer(i) || !q.stash[i]) return '物资已移出仓库'
  if (!tradeable(q.stash[i])) return '特殊藏品，不能寄售'
  const tag = q.layout?.stash?.[i]
  if (tag?.attached) return '请先将所含物品移回仓库'
  if (tag?.locked) return '已锁定，需先前往仓库解锁'
  if (tag?.bound) return '绑定物品，不能寄售'
  return ''
}

// Each five-tier book has finite depth. Buying consumes the least expensive
// lots in order. A player's own consignment is held separately until clearing.
function draw(id, round, salt) {
  let h = Math.imul(round + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const opening = (id, period) => Math.round(items[id][1] * (1.18 + 0.37 * draw(id, period, 0)))
export const conditions = [100, 85, 55]
export const hasConditions = (id) => wearSlots.includes(lootCatalog.byId[id]?.slot)
const allowed = (id, life) => life === 100 || (hasConditions(id) && conditions.includes(life))
const stockKey = (id, life) => (life === 100 ? id : id + '@' + life)
const validStock = new Set(
  tradeItems.flatMap((id) => (hasConditions(id) ? conditions : [100]).map((life) => stockKey(id, life))),
)
export function marketQuote(q, id, condition = 100) {
  if (!tradeable(id) || !allowed(id, condition)) return null
  const period = roundOf(q),
    key = stockKey(id, condition)
  // Price reductions stay below the cost of restoring the same durability.
  // Even a damaged copy always costs more than its fixed recycling value.
  const base = items[id][1],
    discount = Math.floor(base * (100 - condition) * 0.0035),
    open = opening(id, period) - discount
  let taken = q.exchange?.round === period ? (q.exchange.purchased?.[key] ?? 0) : 0
  const asks = [0, 0.025, 0.055, 0.09, 0.13].map((premium, i) => {
    const volume = 1 + Math.floor(draw(key, period, i + 1) * (7 - items[id][3]))
    const filled = Math.min(taken, volume)
    taken -= filled
    return { price: Math.round(open * (1 + premium)), left: volume - filled }
  })
  const available = asks.reduce((n, t) => n + t.left, 0)
  const best = asks.find((t) => t.left)?.price
  const previous = period ? opening(id, period - 1) - discount : null
  return {
    id,
    open,
    condition,
    previous,
    asks,
    available,
    best,
    period,
    base,
    min: Math.ceil(base * 1.08),
    max: Math.floor(base * 1.8),
    step: Math.max(1, Math.round(base * 0.02)),
  }
}
export function buyQuote(q, id, count = 1, condition = 100) {
  const book = marketQuote(q, id, condition)
  if (!book || !integer(count) || !count || count > book.available) return null
  let cost = 0,
    remaining = count
  for (const t of book.asks) {
    const n = Math.min(remaining, t.left)
    cost += n * t.price
    remaining -= n
  }
  return {
    id,
    cost,
    count,
    available: book.available,
    period: book.period,
    ...(condition !== 100 ? { condition } : {}),
  }
}
export function fees(price, term) {
  if (!integer(price) || !price || !periods.includes(term)) return null
  const fee = Math.ceil((price * (term === 1 ? 6 : 8)) / 100)
  return { deposit: Math.ceil((price * 2) / 100), fee, net: price - fee }
}
function validPrice(id, price) {
  if (!tradeable(id) || !integer(price)) return false
  const base = items[id][1]
  return price >= Math.ceil(base * 1.08) && price <= Math.floor(base * 1.8)
}
function account(q) {
  return (q.exchange ??= { round: roundOf(q), purchased: {}, orders: [], history: [], sequence: 0 })
}
// A restored order owns one specific item. Never accept a second copy of a
// serial number or let a completed order reappear in the open queue.
function restoreAccount(q) {
  if (typeof q.exchange !== 'object' || Array.isArray(q.exchange)) delete q.exchange
  const ex = account(q)
  if (!integer(ex.round)) ex.round = roundOf(q)
  if (!integer(ex.sequence)) ex.sequence = 0
  if (!ex.purchased || typeof ex.purchased !== 'object') ex.purchased = {}
  for (const k in ex.purchased) if (!validStock.has(k) || !integer(ex.purchased[k])) delete ex.purchased[k]
  if (!Array.isArray(ex.history)) ex.history = []
  if (!Array.isArray(ex.orders)) ex.orders = []
  const seen = new Set()
  ex.history = ex.history.slice(0, historyLimit).filter((row) => {
    if (!row || !tradeable(row.id) || !integer(row.round) || !Number.isSafeInteger(row.delta)) return false
    if (row.type === 'buy') return integer(row.count) && row.count > 0
    if (!integer(row.serial) || !row.serial || !validPrice(row.id, row.price)) return false
    if (!['listed', 'sold', 'expired', 'cancel'].includes(row.type)) return false
    if (['sold', 'listed'].includes(row.type) && !periods.includes(row.term)) return false
    ex.sequence = Math.max(ex.sequence, row.serial)
    if (row.type !== 'listed') seen.add(row.serial)
    return true
  })
  ex.orders = ex.orders.filter((order) => {
    if (!order || !integer(order.serial) || !order.serial || seen.has(order.serial)) return false
    if (!validPrice(order.id, order.price) || !periods.includes(order.term)) return false
    if (!integer(order.round) || order.round > ex.round || order.round + order.term !== order.expiry)
      return false
    if (order.item?.id !== order.id || order.item.bound || order.item.locked) return false
    seen.add(order.serial)
    ex.sequence = Math.max(ex.sequence, order.serial)
    return true
  })
  return ex
}
function record(q, type, id, delta, details) {
  const h = account(q).history
  h.unshift({ round: roundOf(q), type, id, delta, ...details })
  if (h.length > historyLimit) h.length = historyLimit
}
// Reject stale checkout tickets even if the wallet can cover the new quote.
export function buyExchange(q, quote) {
  return purchase(q, quote, false)
}
// A direct order goes straight to a worn slot, with the same fees, ledger
// and depth as an ordinary market order. No overflow loophole or free stock.
export function orderForKit(q, id, condition = 100) {
  return lootCatalog.byId[id]?.category === 'gear' && purchase(q, buyQuote(q, id, 1, condition), true)
}
function purchase(q, quote, direct) {
  const checked = quote && buyQuote(q, quote.id, quote.count, quote.condition)
  if (
    !checked ||
    checked.period !== quote.period ||
    checked.cost !== quote.cost ||
    checked.available !== quote.available
  )
    return false
  const { id, cost, count, condition = 100 } = checked,
    key = stockKey(id, condition)
  if (!integer(q.credits) || q.credits < cost || (!direct && !canDeposit(q, id, count))) return false
  if (!direct) for (let i = 0; i < count; i++) deposit(q, id, { bound: true, source: 'market', condition })
  q.credits -= cost
  const ex = account(q)
  ex.purchased[key] = (ex.purchased[key] || 0) + count
  record(q, 'buy', id, -cost, { count, ...(condition < 100 ? { condition } : {}) })
  return true
}
export function consign(q, i, id, price, term) {
  if (blockedReason(q, i) || q.stash[i] !== id || !validPrice(id, price) || !periods.includes(term))
    return false
  const hold = fees(price, term).deposit
  if (!integer(q.credits) || q.credits < hold || (q.exchange?.orders?.length || 0) >= tradeSlots(q))
    return false
  const item = withdraw(q, i)
  if (!item) return false
  const ex = account(q),
    round = roundOf(q)
  const order = { serial: ++ex.sequence, id, price, term, round, expiry: round + term, item }
  ex.orders.push(order)
  q.credits -= hold
  record(q, 'listed', id, -hold, { serial: order.serial, price, term })
  return order
}
function returnEscrow(q, order, status, round) {
  const { item, serial, price } = order
  const { id, ...meta } = item
  const mailed = !deposit(q, id, meta)
  record(q, status, id, 0, { serial, price, mailed, round })
  return { id, mailed }
}
export function cancelExchange(q, serial) {
  if (!integer(serial) || !serial) return false
  const list = q.exchange?.orders
  const i = list?.findIndex((o) => o.serial === serial)
  if (i == null || i < 0 || roundOf(q) >= list[i].expiry) return false
  return returnEscrow(q, list.splice(i, 1)[0], 'cancel', roundOf(q))
}

// Lower offers clear first, then earlier postings at the same price.
// Checking the saved round prevents extra fills or returns when reloading.
export function settleExchange(q) {
  const result = { sold: 0, returned: 0, mailed: 0, credits: 0 }
  const ex = restoreAccount(q),
    round = roundOf(q)
  if (ex.round >= round) return result
  // No listing lasts more than three actions. Skip gaps with no active orders.
  const start = Math.max(ex.round + 1, Math.min(...ex.orders.map((o) => o.round + 1), round))
  for (let t = start; t <= round && ex.orders.length; t++) {
    const demand = new Map()
    ex.orders.sort((a, b) => a.price - b.price || a.serial - b.serial)
    ex.orders = ex.orders.filter((order) => {
      const { id, serial, price, term, expiry } = order
      if (t <= order.round) return true
      if (!demand.has(id))
        demand.set(id, {
          bid: Math.round(opening(id, t) * (0.92 + 0.27 * draw(id, t, 6))),
          units: 1 + Math.floor(draw(id, t, 7) * 5),
        })
      const lot = demand.get(id)
      if (lot.units > 0 && lot.bid >= price && t <= expiry) {
        lot.units--
        const { deposit: hold, net } = fees(price, term)
        q.credits += net + hold
        result.credits += net + hold
        result.sold++
        record(q, 'sold', id, net + hold, { serial, price, term, round: t })
        return false
      }
      if (t < expiry) return true
      const { mailed } = returnEscrow(q, order, 'expired', t)
      result.returned++
      if (mailed) result.mailed++
      return false
    })
  }
  ex.round = round
  ex.purchased = {}
  return result
}
