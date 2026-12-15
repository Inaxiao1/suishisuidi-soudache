import { conditions } from './exchange.js'
import { gearOf, accessorySlots, wearSlots, validGear } from './kitCatalog.js'
import { encodeKit, decodeKit, validAppearance } from './kit.js'
import { validPacking } from './packingList.js'

// A template describes a wishlist. Never serialize copy ids, warehouse indices,
// prices, balances or the mutable locations of supplies into the library.
export const planCount = 4
export const outfitPlanCount = 5
export function validOrderLife(life) {
  return (
    life &&
    typeof life === 'object' &&
    !Array.isArray(life) &&
    Object.entries(life).every(([k, n]) => wearSlots.includes(k) && conditions.includes(n))
  )
}
export function singleGear(gear) {
  const result = gearOf(null)
  result.weapon = gear.weapon
  for (const slot of accessorySlots) result[slot] = gear[slot]
  return result
}
export function planEntries(q, weapon = 0) {
  const rows = q.templates?.[weapon]
  return Array.from({ length: weapon ? planCount : outfitPlanCount }, (_, i) => {
    const entry = rows?.[i]
    const plan = decodeKit(entry?.code ?? (!weapon ? q.kitPlans?.[i] : null))
    if (!plan || (weapon && plan.gear.weapon !== weapon)) return null
    return {
      name: entry?.name || '方案 0' + (i + 1),
      gear: plan.gear,
      orderLife: { ...entry?.orderLife },
      ...(entry?.supplies ? { supplies: entry.supplies } : {}),
      ...(entry?.appearance ? { appearance: entry.appearance } : {}),
    }
  })
}
export function writeTemplate(q, { weapon, index, code, name = '', orderLife = {}, supplies, appearance }) {
  if (
    q.pending ||
    !Number.isInteger(weapon) ||
    weapon < 0 ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= (weapon ? planCount : outfitPlanCount)
  )
    return false
  const data = typeof code === 'string' && code.length <= 32 && decodeKit(code)
  if (!data || !validGear(data.gear) || (weapon && data.gear.weapon !== weapon)) return false
  if (typeof name !== 'string' || !/^[\p{L}\p{N} _·-]{0,14}$/u.test(name) || !validOrderLife(orderLife))
    return false
  const gear = weapon ? singleGear(data.gear) : data.gear
  const row = { code: encodeKit({ gear }), name: name.trim() || '方案 0' + (index + 1) }
  if (!weapon) {
    row.orderLife = { ...orderLife }
    if (supplies !== undefined) {
      if (!validPacking(supplies, q, gear)) return false
      row.supplies = structuredClone(supplies)
    }
    if (appearance !== undefined) {
      if (!validAppearance(appearance)) return false
      row.appearance = { melee: appearance.melee, special: appearance.special }
    }
  }
  q.templates ??= {}
  q.templates[weapon] ??= Array(weapon ? planCount : outfitPlanCount).fill(null)
  q.templates[weapon][index] = row
  return true
}
