// Compare a player's offer with the existing kit supplier. The catalogue,
// carried items and offline deterministic quotes remain independent of SQL.
import { buyQuote } from '../exchange.js'
import { prices } from '../cargo.js'
import { bandOf } from './tradeRules.js'

export function gearOffer(q, id, condition = 100) {
  const vendor = buyQuote(q, id, 1, condition)
  const lot = q.marketOffers?.[id]?.[bandOf(id, condition)]?.[0]
  // A saved minimum wear choice may never silently deliver a worse copy.
  if (!lot || lot.life < condition || (vendor && lot.price > vendor.cost)) return vendor
  return { id, cost: lot.price, count: 1, available: 1, marketOrder: lot.order, life: lot.life }
}
export function goodsOffer(q, id, position = 0) {
  const lot = q.marketOffers?.[id]?.new?.[position]
  return lot && lot.price <= prices[id] ? { cost: lot.price, marketOrder: lot.order } : { cost: prices[id] }
}

// Only a priced preview can produce a list of selected orders. Indexing by
// server sequence rather than amount also catches a same-price replacement.
export function selectedOrders(report) {
  return [...(report.lines ?? report.buys ?? []), ...(report.moves ?? [])].filter((line) => line.marketOrder)
}
export const purchaseIds = (report) => selectedOrders(report).map((line) => line.marketOrder)
export const supplyName = (q, line) =>
  line?.marketOrder ? '玩家寄售' : q.marketOffers ? '系统补给' : '交易所'
