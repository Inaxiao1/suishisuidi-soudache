import { stockLocked } from './queue.js'
import { canDeposit, maxSupply, prices } from '../cargo.js'
import { preferPlayer, supplyQuote } from '../application/procurement.js'
import { newRequestId } from './api.js'
import { lootCatalog } from '../content/loot.js'
import {
  bandOf,
  blockedReason,
  priceRange,
  policy,
  saleTerms,
  selectLots,
  tradeable,
  tradeGroups,
  tradeSlots,
  validBand,
} from '../application/tradeRules.js'

const sellerIndex = (q) => q.stash.findIndex((_, i) => !blockedReason(q, i))
// Another tab may have claimed a payment first. Compare the actual profile,
// never infer a safe inventory revision from a notification or balance alone.
export function walletOnly(old, next) {
  if (
    !old.profile ||
    !next.profile ||
    old.user?.id !== next.user?.id ||
    next.revision <= old.revision ||
    next.profile.credits <= old.profile.credits
  )
    return false
  const withoutWallet = ({ credits, marketOffers, ...rest }) => JSON.stringify(rest)
  return withoutWallet(old.profile) === withoutWallet(next.profile)
}

export function settlementNotice(summary) {
  const notes = []
  if (summary.sold)
    notes.push('寄售成交 ' + summary.sold + ' 件，到账 +' + summary.credits.toLocaleString('en-US'))
  if (summary.returned) notes.push('到期退回 ' + summary.returned + ' 件')
  if (summary.mailed) notes.push('其中 ' + summary.mailed + ' 件待收取')
  return notes.join('　·　')
}

export function startMarket(q, index) {
  const state = {
    tab: index === undefined ? 'buy' : 'sell',
    source: null,
    item: null,
    band: 'new',
    index: -1,
    count: 1,
    price: '',
    category: '',
    search: '',
    ticket: null,
    snapshot: null,
    signature: '',
    eligible: false,
  }
  if (index !== undefined) selectInventory(state, q, index)
  return state
}
export const queryMarket = (m) => (m.item ? { item: m.item, band: m.band } : {})
export function currentBook(m) {
  const book = m.snapshot?.book
  return book?.item === m.item && book.band === m.band ? book : null
}
export const offersFor = (m, id) => (m.snapshot?.stock ?? []).filter((row) => row.item === id)
export function purchaseOptions(m) {
  const book = currentBook(m)
  const listed = book?.lots[0]?.price ?? offersFor(m, m.item)[0]?.price
  const supplied = Object.hasOwn(prices, m.item)
  const system = supplied && (m.source ? m.source === 'system' : m.snapshot?.paused || !preferPlayer(listed, m.item))
  const limit = system ? maxSupply : book?.lots.length || 1
  const quote = system ? supplyQuote(m.item, m.count) : book && selectLots(book, m.count)
  return { system, supplied, quote, limit }
}

export function chooseCatalogueItem(m, item) {
  m.source = null
  m.item = item
  const previous = m.category === 'recent' && m.snapshot?.purchases.find((row) => row.item === item)
  m.band = previous?.band ?? offersFor(m, item)[0]?.band ?? 'new'
  m.count = 1
}
function selectInventory(m, q, index) {
  m.index = index
  m.price = ''
  m.item = null
  if (index < 0 || blockedReason(q, index)) return
  const item = q.stash[index]
  m.item = item
  m.band = bandOf(item, q.layout.stash[index].condition)
  const best = offersFor(m, item).find((row) => row.band === m.band)?.price
  m.price = String(best ?? priceRange(item).suggested)
}
export function acceptMarket(m, data, changed) {
  const snapshot = data.market
  if (snapshot) {
    m.snapshot = snapshot
    // An open confirmation refers to its own immutable quote. A refresh can
    // change the underlying display, but never silently reprice the ticket.
    const { now, ...quotes } = snapshot
    m.signature = JSON.stringify([Math.floor(now / 60000), quotes])
  }
  if (changed) {
    m.ticket = null
    if (m.tab === 'sell') selectInventory(m, data.profile, sellerIndex(data.profile))
  }
  if (!snapshot) return
  if (m.tab === 'buy') {
    if (!m.item) chooseCatalogueItem(m, snapshot.book?.item ?? Object.keys(prices)[0])
    m.count = Math.min(m.count, purchaseOptions(m).limit)
  }
  if (data.receipt?.kind === 'list') m.tab = 'orders'
}
export function marketTicket(model, kind, order) {
  const m = model.market
  const { profile: q, revision } = model.data
  if (stockLocked(model) || !m.snapshot) return null
  if (kind === 'buy' && m.tab === 'buy') {
    const { system, quote } = purchaseOptions(m)
    if (system) {
      if (!quote || q.credits < quote.total || !canDeposit(q, m.item, m.count)) return null
      return { item: m.item, command: { kind: 'supply', revision, ...quote } }
    }
  }
  if (kind !== 'cancel' && (m.snapshot.paused || m.snapshot.policy.version !== policy.version)) return null
  const requestId = newRequestId()
  const base = { kind, requestId, revision }
  if (kind === 'cancel') {
    const row = m.snapshot.orders.find((o) => o.order === order)
    if (row) return { command: { ...base, order }, item: row.item, listing: row.listing }
  }
  if (kind === 'buy') {
    const book = currentBook(m)
    const quote = book && selectLots(book, m.count)
    if (quote && q.credits >= quote.total)
      return { command: { ...base, ...quote }, item: m.item, lots: book.lots.slice(0, m.count) }
  }
  if (kind === 'list') {
    const price = Number(m.price)
    const terms = saleTerms(m.item, price)
    if (
      !terms ||
      terms.listing > q.credits ||
      blockedReason(q, m.index) ||
      q.stash[m.index] !== m.item ||
      m.snapshot.orders.length >= tradeSlots(q)
    )
      return null
    return {
      command: { ...base, item: m.item, index: m.index, price, policy: policy.version },
      item: m.item,
      terms,
    }
  }
  return null
}

// The lobby owns the single network queue and replaces snapshots on success.
// This controller only edits local selections until the confirmation step.
export function marketAction(model, button, { paint, refresh, info, update }) {
  const { mx: action, value } = button.dataset
  const m = model.market
  const q = model.data.profile
  const book = currentBook(m)
  switch (action) {
    case 'tab':
      if (value === m.tab) return
      m.tab = value
      m.source = null
      m.search = m.category = ''
      m.eligible = false
      m.count = 1
      if (value === 'sell') selectInventory(m, q, sellerIndex(q))
      if (value === 'buy' && !m.item) {
        const first = m.snapshot?.stock[0]
        if (first) {
          m.item = first.item
          m.band = first.band
        }
      }
      refresh()
      break
    case 'group': {
      m.category = Object.hasOwn(tradeGroups, value) || ['favorites', 'recent'].includes(value) ? value : ''
      const ids =
        value === 'favorites'
          ? m.snapshot?.favorites
          : value === 'recent'
            ? m.snapshot?.purchases.map((row) => row.item)
            : tradeGroups[m.category]
      if (ids?.length && (!ids.includes(m.item) || value === 'recent')) {
        chooseCatalogueItem(m, ids.find((id) => offersFor(m, id).length) ?? ids[0])
        refresh()
      }
      break
    }
    case 'favorite': {
      if (!m.snapshot || !tradeable(m.item)) return
      const enabled = !m.snapshot.favorites.includes(m.item)
      return update('favorite', { ...queryMarket(m), enabled }, enabled ? '已加入我的收藏' : '已取消收藏')
    }
    case 'eligible':
      m.eligible = !m.eligible
      break
    case 'clear':
      m.search = ''
      m.category = ''
      m.eligible = false
      break
    case 'item':
      if (!tradeable(value)) return
      chooseCatalogueItem(m, value)
      refresh()
      break
    case 'index':
      if (blockedReason(q, Number(value))) return
      selectInventory(m, q, Number(value))
      refresh()
      break
    case 'band':
      if (!validBand(m.item, value)) return
      m.band = value
      m.count = 1
      refresh()
      break
    case 'source':
      if (!['system', 'player'].includes(value) || !Object.hasOwn(prices, m.item)) return
      m.source = value
      m.count = 1
      break
    case 'amount': {
      const { system, limit } = purchaseOptions(m)
      if (!book && !system) return
      m.source = system ? 'system' : 'player'
      m.count = Math.min(Math.max(1, Number(value)), limit)
      break
    }
    case 'price':
      m.price = String(Number(value))
      break
    case 'refresh':
      refresh()
      return
    case 'list':
    case 'cancel':
    case 'buy': {
      const ticket = marketTicket(model, action, Number(value))
      if (!ticket) return info('当前无法交易，请刷新后检查仓库、报价和余额')
      m.ticket = ticket
      model.confirm = 'trade'
      break
    }
    default:
      return
  }
  paint()
}
export function marketInput(m, field, paint) {
  if (field.name === 'mxQuery') m.search = field.value.slice(0, 40)
  else if (field.name === 'mxPrice') m.price = field.value.replace(/[^0-9]/g, '').slice(0, 9)
  else return
  paint()
}
export function tradeMessage({ kind, item, mailed, orders, replayed }) {
  const name = lootCatalog.byId[item]?.name || '物资'
  const prefix = replayed ? '已核对原交易 · ' : ''
  if (kind === 'buy') return prefix + name + ' × ' + orders.length + ' 已入库'
  if (kind === 'list') return prefix + name + ' 已上架'
  return prefix + name + (mailed ? ' 已转入仓库待收取' : ' 已退回仓库')
}
