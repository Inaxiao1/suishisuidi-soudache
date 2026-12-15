// Shared catalogue/eligibility, independent of the offline simulation, SQL and the UI.
import { lootCatalog } from '../content/loot.js'
import { wearSlots } from '../kitCatalog.js'

export const { tradeGroups, tradeItems } = lootCatalog
const tradableIds = new Set(tradeItems)
export const tradeable = (id) => tradableIds.has(id)
export const historyLimit = 50
export const hasConditions = (id) => wearSlots.includes(lootCatalog.byId[id]?.slot)
export function tradeSlots(q) {
  const level = q.baseLevels?.trade
  return Number.isSafeInteger(level) ? ([5, 8, 11, 15][level] ?? 5) : 5
}
export function blockedReason(q, i) {
  if (!Number.isSafeInteger(i) || i < 0 || !q.stash[i]) return '物资已移出仓库'
  if (!tradeable(q.stash[i])) return '特殊藏品，不能寄售'
  const tag = q.layout?.stash?.[i]
  if (tag?.attached) return '请先将所含物品移回仓库'
  if (tag?.locked) return '已锁定，需先前往仓库解锁'
  if (tag?.bound) return '绑定物品，不能寄售'
  return ''
}

// Live policy v1. Store the calculated amounts and expiry on every order so
// future tuning cannot change what an existing seller agreed to pay.
export const policy = Object.freeze({
  version: 1,
  durationHours: 24,
  listingPercent: 3,
  commissionPercent: 10,
  maxPurchase: 20,
})
export function priceRange(id) {
  if (!tradeable(id)) return null
  const value = lootCatalog.byId[id].value
  return {
    min: Math.ceil((value * 108) / 100),
    max: Math.floor((value * 180) / 100),
    suggested: Math.ceil((value * 125) / 100),
    step: Math.max(1, Math.round(value / 50)),
  }
}
export function saleTerms(id, price) {
  const bounds = priceRange(id)
  if (!bounds || !Number.isSafeInteger(price) || price < bounds.min || price > bounds.max) return null
  const listing = Math.ceil((price * policy.listingPercent) / 100)
  const fee = Math.ceil((price * policy.commissionPercent) / 100)
  return { listing, fee, payout: price - fee, net: price - fee - listing }
}

// A band only filters the order book. Never round or repair the actual copy.
export const bandNames = Object.freeze({ new: '全新', used: '几乎全新', worn: '破损' })
// A saved shopping preference is a floor within the selected quality band.
// Direct shoppers can still inspect and buy every disclosed condition.
const minimumLife = Object.freeze({ new: 100, used: 85, worn: 55 })
export const conditions = Object.freeze(Object.values(minimumLife))
export const kitMinimum = (id, band) => (hasConditions(id) ? minimumLife[band] : 0)
export function bandOf(id, life = 100) {
  if (!hasConditions(id) || life === 100) return 'new'
  return life >= 80 ? 'used' : 'worn'
}
export function validBand(id, band) {
  return tradeable(id) && (band === 'new' || (hasConditions(id) && (band === 'used' || band === 'worn')))
}
export function selectLots(book, count) {
  if (!Number.isInteger(count) || count < 1 || count > policy.maxPurchase || book.lots.length < count)
    return null
  const lots = book.lots.slice(0, count)
  return {
    item: book.item,
    band: book.band,
    orders: lots.map((lot) => lot.order),
    total: lots.reduce((sum, lot) => sum + lot.price, 0),
  }
}
