import { createHash } from 'node:crypto'
import { deposit, withdraw } from '../../src/cargo.js'
import { lootCatalog } from '../../src/content/loot.js'
import { baseSlot } from '../../src/kitCatalog.js'
import { validUid } from '../../src/equipmentCopies.js'
import {
  bandOf,
  blockedReason,
  kitMinimum,
  policy,
  saleTerms,
  tradeSlots,
  validBand,
} from '../../src/application/tradeRules.js'
import { selectedOrders } from '../../src/application/procurement.js'
import { marketReader, supplyReader } from './read.js'
import { orderStore } from './orders.js'
import { modeReader } from './schema.js'

function fail(message, status = 409) {
  throw Object.assign(Error(message), { status })
}
const positive = (n) => Number.isSafeInteger(n) && n > 0
const fields = {
  list: ['item', 'index', 'price', 'policy'],
  buy: ['item', 'band', 'orders', 'total'],
  cancel: ['order'],
}
function commandKey(data) {
  const { kind, requestId, revision } = data
  if (!validUid(requestId) || !positive(revision) || typeof kind !== 'string' || !Object.hasOwn(fields, kind))
    fail('交易请求无效，请刷新页面', 400)
  const keys = fields[kind]
  if (Object.keys(data).length !== keys.length + 3 || !keys.every((key) => Object.hasOwn(data, key)))
    fail('交易参数无效', 400)
  return JSON.stringify([kind, revision, ...keys.map((key) => data[key])])
}

function unpack(row, id = row.item) {
  const value = JSON.parse(row.payload)
  const info = lootCatalog.byId[id]
  if (
    !info ||
    value.id !== id ||
    value.bound ||
    value.locked ||
    value.attached ||
    (info.slot && !validUid(value.uid)) ||
    (row.life != null && row.life !== (value.condition ?? 100))
  )
    throw Error('托管物品与委托不一致')
  return value
}

export function openMarket(db, clock) {
  const store = orderStore(db)
  const read = marketReader(db)
  const mode = modeReader(db)
  const offers = supplyReader(db)
  const due = (account) => store.due(account, clock())
  function favorite(account, data) {
    const { item, band, enabled } = data
    if (!db.isTransaction) throw Error('收藏需要写事务')
    if (typeof enabled !== 'boolean' || Object.keys(data).length !== 3 || !validBand(item, band))
      fail('请选择有效的收藏物资', 400)
    store.favorite(account, item, enabled)
  }

  // Claims share the seller's lease with all other asset changes. A seller
  // can remain offline or in a raid throughout the buyer's entire checkout.
  function deliver(account, profile) {
    if (!db.isTransaction || profile.pending) throw Error('结算需要独占档案')
    const now = clock()
    if (!store.due(account, now)) return
    const summary = { sold: 0, credits: 0, returned: 0, mailed: 0 }
    for (const row of store.deliveries(account, now)) {
      let delta = 0,
        mailed = false
      if (row.state === 'sold') {
        delta = row.price - row.fee
        profile.credits += delta
        summary.credits += delta
        summary.sold++
        if (!Number.isSafeInteger(profile.credits)) throw Error('交易收入超出上限')
      } else {
        mailed = !deposit(profile, row.item, unpack(row))
        summary.returned++
        if (mailed) summary.mailed++
      }
      store.done(row.seq, account, now)
      store.log(account, row.state, row.seq, delta, now, mailed)
    }
    return summary
  }

  function list(account, profile, data, now) {
    const { index, item, price } = data
    if (data.policy !== policy.version) fail('寄售规则已更新，请刷新页面')
    if (!Number.isSafeInteger(index) || index < 0 || profile.stash[index] !== item)
      fail('仓位已变化，请重新选择')
    const reason = blockedReason(profile, index)
    if (reason) fail(reason)
    const terms = saleTerms(item, price)
    if (!terms) fail('寄售价超出可选范围', 400)
    if (profile.credits < terms.listing) fail('余额不足以支付上架费')
    if (store.count(account, now) >= tradeSlots(profile)) fail('寄售位已满')
    const copy = withdraw(profile, index)
    if (!copy) fail('物资已移出仓库')
    const life = copy.condition ?? 100
    const band = bandOf(item, life)
    const expires = now + policy.durationHours * 3600000
    const order = store.list(account, copy, band, life, price, terms, policy.version, now, expires)
    profile.credits -= terms.listing
    store.log(account, 'listed', order, -terms.listing, now)
    return { order, item, band, price, ...terms, expires }
  }

  function fill(account, data, now, receive, minimum = 0) {
    const { item, band, orders, total } = data
    if (
      !validBand(item, band) ||
      !positive(total) ||
      !Array.isArray(orders) ||
      !orders.length ||
      orders.length > policy.maxPurchase ||
      !orders.every(positive)
    )
      fail('购买数量或报价无效', 400)
    // The client may only confirm the cheapest prefix. A same-price
    // replacement must also be confirmed again (its actual wear can differ).
    const rows = store.choose(item, band, account, now, orders.length, minimum)
    if (
      rows.length !== orders.length ||
      rows.some((row, i) => row.seq !== orders[i]) ||
      rows.reduce((sum, row) => sum + row.price, 0) !== total
    )
      fail('挂单或价格已变化，请查看最新报价')
    for (const row of rows) {
      const copy = unpack(row, item)
      receive({ ...copy, source: 'market', bound: true })
      store.close(row.seq, 'sold', account, now)
      store.log(account, 'bought', row.seq, -row.price, now)
    }
  }

  function buy(account, profile, data, now) {
    const { item, band, total, orders } = data
    if (positive(total) && profile.credits < total) fail('余额不足')
    fill(account, data, now, (copy) => {
      if (!deposit(profile, item, copy)) fail('仓库没有足够空间')
    })
    profile.credits -= total
    return { item, band, total, orders }
  }

  // Re-price a kit in this same write transaction. The kit application owns
  // the total wallet debit and placement. Each matched row transfers its
  // original copy ID and creates exactly the same seller claim as a direct buy.
  function fulfillCart(account, profile, command, apply, now) {
    const paused = mode().paused
    if (paused && command.orders?.length) fail('交易行维护中，请重新确认补给来源')
    const staged = { ...profile, marketOffers: paused ? {} : offers.live(account, now) }
    const report = apply(staged)
    const chosen = selectedOrders(report)
    const ids = command.orders ?? []
    if (
      !Array.isArray(ids) ||
      ids.length !== chosen.length ||
      chosen.some((line, i) => line.marketOrder !== ids[i]) ||
      (chosen.length && command.cost !== report.cost)
    )
      fail('玩家挂单已变化，请重新核价')
    for (const line of chosen) {
      const item = line.id
      const band = bandOf(item, line.life)
      fill(
        account,
        { item, band, total: line.cost, orders: [line.marketOrder] },
        now,
        (copy) => {
          const slot = lootCatalog.byId[item].slot
          if (!slot) return
          if (report.loose === item) {
            if (!deposit(staged, item, copy)) fail('仓库没有足够空间')
          } else if (report.buys) {
            const parent = staged.layout.stash.find((pos) => pos.uid === command.parent)
            const child = parent?.attached?.[slot]
            if (!child || child.id !== item) throw Error('补购物资与选择不一致')
            child.uid = copy.uid
          } else {
            if (baseSlot(line.k) !== slot) throw Error('配装与购买栏位不一致')
            staged.gearUids[line.k] = copy.uid
          }
        },
        kitMinimum(item, band),
      )
    }
    delete staged.marketOffers
    Object.assign(profile, staged)
    return { orders: ids, total: report.cost }
  }

  function procure(account, profile, kind, command, apply) {
    if (!db.isTransaction || profile.pending) throw Error('补购需要独占档案')
    const run = (now) => fulfillCart(account, profile, command, apply, now)
    // Pre-market clients submit no token. Their old revision guard still
    // applies. Never retain a private loadout or copy identifiers in a receipt.
    if (command.requestId === undefined) {
      run(clock())
      return
    }
    if (!validUid(command.requestId)) fail('交易请求编号无效', 400)
    const key = kind + '/' + createHash('sha256').update(JSON.stringify(command)).digest('hex')
    return once(account, command.requestId, kind, key, run)
  }

  function cancel(account, profile, { order }, now) {
    if (!positive(order)) fail('委托编号无效', 400)
    const row = store.owned(order, account, now)
    if (!row) fail('委托已结束或不可撤回')
    const copy = unpack(row)
    const mailed = !deposit(profile, row.item, copy)
    store.close(order, 'cancelled', null, now)
    store.done(order, account, now)
    store.log(account, 'cancelled', order, 0, now, mailed)
    return { item: row.item, band: bandOf(row.item, copy.condition), order, mailed }
  }

  function once(account, requestId, kind, command, run) {
    // Replay before checking revision. Return the original receipt alongside
    // the CURRENT profile, even after intervening activity or a restart.
    const saved = store.request(account, requestId)
    if (saved) {
      if (saved.command !== command) fail('交易请求编号已使用，请重新确认')
      return { ...JSON.parse(saved.receipt), replayed: true }
    }
    const now = clock()
    const result = run(now)
    const receipt = { kind, requestId, at: now, ...result }
    store.remember(account, requestId, command, receipt, now)
    return receipt
  }
  const handlers = { list, buy, cancel }
  function execute(account, profile, revision, data) {
    if (!db.isTransaction || profile.pending) throw Error('交易需要独占档案')
    return once(account, data.requestId, data.kind, commandKey(data), (now) => {
      if (data.kind !== 'cancel' && mode().paused) fail('交易行维护中，仅可撤回委托')
      if (revision !== data.revision) fail('仓库已更新，请刷新后重新确认')
      return handlers[data.kind](account, profile, data, now)
    })
  }
  return Object.freeze({
    due,
    deliver,
    execute,
    procure,
    favorite,
    expire: () => store.expire(clock()),
    supply: (user) => (mode().paused ? {} : offers.preview(user, clock())),
    snapshot: (user, query) => ({ ...read(user, query, clock()), paused: mode().paused }),
  })
}
