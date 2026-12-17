// Compatibility facade for item rules. Content, including the design links
// and inventory dimensions, is authored in content/equipmentData.js.
import { slotLayout, supportsDesign } from './content/attachmentData.js'
import { gameBases } from './content/gameBalance.js'
import { equipment, equipmentSlots } from './content/equipment.js'

export const { parts, primaryGroups } = equipment
export const kitSlots = equipmentSlots
const slotMap = (fn) => Object.freeze(Object.fromEntries(kitSlots.map((k) => [k, fn(equipment.slots[k], k)])))
const inCategory = (...categories) =>
  Object.freeze(kitSlots.filter((k) => categories.includes(equipment.slots[k].category)))
export const wearSlots = inCategory('armor')
export const accessorySlots = inCategory('accessory')
// Both long-gun positions point into the same item catalogue. Only equipped
// keys are namespaced. Storage, trade and attached copies retain physical IDs.
export const gunSlots = Object.freeze(['weapon', 'secondary'])
export const isGun = (k) => gunSlots.includes(k)
export const socket = (gun, k) => (gun === 'secondary' ? 'secondary.' + k : k)
export const parentGun = (k) => (k === 'secondary' || k?.startsWith('secondary.') ? 'secondary' : 'weapon')
export const baseSlot = (k) => (k === 'secondary' ? 'weapon' : k?.startsWith('secondary.') ? k.slice(10) : k)
const sockets = accessorySlots.map((k) => socket('secondary', k))
export const loadoutSlots = Object.freeze([...kitSlots, 'secondary', ...sockets])
export const labels = Object.freeze({
  ...slotMap((slot) => slot.label),
  secondary: '副武器',
  ...Object.fromEntries(sockets.map((k) => [k, '副武器 · ' + equipment.slots[baseSlot(k)].label])),
})
export function asWeapon(gear, gun) {
  if (gun !== 'secondary' || !gear) return gear
  const view = { ...gear, weapon: gear.secondary ?? 0 }
  for (let i = 0; i < sockets.length; i++) view[accessorySlots[i]] = gear[sockets[i]] ?? 0
  return view
}
export const bodySlots = inCategory('armor', 'storage')
export const levels = slotMap((_, k) => equipment.bySlot[k].length)
export const grades = Object.freeze(equipment.grades.map((g) => g.label))
export const gradeColors = Object.freeze(equipment.grades.map((g) => g.color))
const allowedSlots = new Set(loadoutSlots)
export const maxTier = (t, k) =>
  allowedSlots.has(k) && Number.isInteger(t) && t >= 0 && t <= levels[baseSlot(k)]
export const tierOf = (gear, k) => (maxTier(gear?.[k], k) ? gear[k] : 0)
export const gearOf = (q) =>
  Object.fromEntries((q?.gear?.secondary ? loadoutSlots : kitSlots).map((k) => [k, tierOf(q?.gear, k)]))
export const validGear = (gear) =>
  !!gear &&
  !Array.isArray(gear) &&
  kitSlots.every((k) => maxTier(gear[k], k)) &&
  (!Object.hasOwn(gear, 'secondary') || maxTier(gear.secondary, 'secondary')) &&
  gunSlots.every((gun) =>
    accessorySlots.every((k) => {
      const key = socket(gun, k)
      if (!Object.hasOwn(gear, key)) return gun === 'secondary'
      return maxTier(gear[key], key) && (!gear[key] || compatible(gear[gun], k, gear[key]))
    }),
  )

const at = (k, t) => (t && maxTier(t, k) ? equipment.bySlot[baseSlot(k)][t - 1] : undefined)
export const gearId = (k, t) => at(k, t)?.id ?? ''
export const designOf = (k, t) => {
  if (k === 'melee')
    return Number.isInteger(t) && equipment.library[t]?.slot === k ? equipment.library[t] : null
  return equipment.library[at(k, t)?.designId] ?? null
}
export const catalogItem = (d) =>
  Number.isInteger(d?.id) && equipment.library[d.id]?.slot === d.slot ? equipment.catalogue[d.id] : undefined
export const meleeItems = Object.freeze(Object.values(equipment.catalogue).filter((r) => r.k === 'melee'))
export const compatible = (weapon, slot, tier) =>
  accessorySlots.includes(slot) && !!at(slot, tier) && supportsDesign(designOf('weapon', weapon), slot, tier)
export const slotsFor = (weapon) => {
  const layout = slotLayout(designOf('weapon', weapon))
  return layout ? accessorySlots.filter((k) => layout.all.includes(k)) : []
}
// Keep installed, pending removal and focused sockets reachable during comparisons.
export function overviewSlots(weapon, current, previous, focus) {
  const layout = slotLayout(designOf('weapon', weapon))
  return slotsFor(weapon).filter(
    (k) => layout.main.includes(k) || current?.[k] || previous?.[k] || k === focus,
  )
}
export const itemForDesign = (it) => {
  if (!Number.isInteger(it?.id)) return undefined
  const item = equipment.byDesign[it.id]
  return item && equipment.slots[item.k].designSlot === it?.slot ? item : undefined
}
export const slotForDesign = (it) =>
  kitSlots.find((k) => equipment.slots[k].designSlot && equipment.slots[k].designSlot === it?.slot) ?? null
export const groupForPrimary = (t) =>
  Math.max(
    0,
    primaryGroups.findIndex((g) => g.tiers.includes(t)),
  )
export const primaryOrder = Object.freeze(primaryGroups.flatMap((g) => g.tiers))
export const capacities = Object.freeze([
  equipment.slots.mag.baseCapacity,
  ...equipment.bySlot.mag.map((p) => p.capacity),
])
export function magSize(gear) {
  const tier = tierOf(gear, 'weapon')
  const upgrade = compatible(tier, 'mag', gear?.mag) ? gear.mag : 0
  return tier ? (upgrade ? capacities[upgrade] : (gameBases[tier]?.capacity ?? capacities[0])) : 0
}
export function partName(k, t) {
  return at(k, t)?.name ?? (k === 'mag' ? '标准容量' : '未装备')
}
export const kitValue = (gear) => loadoutSlots.reduce((n, k) => n + (at(k, tierOf(gear, k))?.value || 0), 0)
export const integrity = (n) => (Number.isInteger(n) && n >= 0 && n <= 100 ? n : 100)
export const lifeOf = (q, k) => integrity(q?.condition?.[k])
export const addedRows = (gear) => tierOf(gear, 'rig') + tierOf(gear, 'pack')
export const extraSlots = (gear) => addedRows(gear) * 4
export const protection = Object.freeze(
  Object.fromEntries(
    wearSlots.map((k) => [k, Object.freeze([0, ...equipment.bySlot[k].map((p) => p.protection)])]),
  ),
)
export const armorBonus = (gear, condition) =>
  wearSlots.reduce(
    (n, k) => n + Math.ceil((protection[k][tierOf(gear, k)] * integrity(condition?.[k])) / 100),
    0,
  )
export function details(k, t) {
  const d = designOf(k, t),
    item = at(k, t)
  if (d) return d.label + ' · ' + item.width * item.height + ' 格'
  if (k === 'mag') return '容量 ' + capacities[t]
  if (wearSlots.includes(k)) return '防护值 ' + protection[k][t]
  if (accessorySlots.includes(k)) return (item?.kg ?? 0) + ' kg · 1 格'
  return labels[k] + ' +' + t * 4 + ' 格'
}
