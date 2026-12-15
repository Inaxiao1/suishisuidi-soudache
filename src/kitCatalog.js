// Compatibility facade for item rules. Content, including the design links
// and inventory dimensions, is authored in content/equipmentData.js.
import { supportsDesign } from './content/attachmentData.js'
import { gameBases } from './content/gameBalance.js'
import { equipment, equipmentSlots } from './content/equipment.js'

export const { parts, primaryGroups } = equipment
export const kitSlots = equipmentSlots
const slotMap = (fn) => Object.freeze(Object.fromEntries(kitSlots.map((k) => [k, fn(equipment.slots[k], k)])))
const inCategory = (...categories) =>
  Object.freeze(kitSlots.filter((k) => categories.includes(equipment.slots[k].category)))
export const labels = slotMap((slot) => slot.label)
export const wearSlots = inCategory('armor')
export const accessorySlots = inCategory('accessory')
export const bodySlots = inCategory('armor', 'storage')
export const levels = slotMap((_, k) => equipment.bySlot[k].length)
export const grades = Object.freeze(equipment.grades.map((g) => g.label))
export const gradeColors = Object.freeze(equipment.grades.map((g) => g.color))
export const maxTier = (t, k) => Object.hasOwn(levels, k) && Number.isInteger(t) && t >= 0 && t <= levels[k]
export const tierOf = (gear, k) => (maxTier(gear?.[k], k) ? gear[k] : 0)
export const gearOf = (q) => Object.fromEntries(kitSlots.map((k) => [k, tierOf(q?.gear, k)]))
export const validGear = (gear) =>
  !!gear &&
  !Array.isArray(gear) &&
  kitSlots.every((k) => maxTier(gear[k], k)) &&
  accessorySlots.every((k) => !gear[k] || compatible(gear.weapon, k, gear[k]))

const at = (k, t) => (t && maxTier(t, k) ? equipment.bySlot[k][t - 1] : undefined)
export const gearId = (k, t) => at(k, t)?.id ?? ''
export const designOf = (k, t) => equipment.library[at(k, t)?.designId] ?? null
export const compatible = (weapon, slot, tier) =>
  accessorySlots.includes(slot) && !!at(slot, tier) && supportsDesign(designOf('weapon', weapon), slot, tier)
export const slotsFor = (weapon) => accessorySlots.filter((slot) => compatible(weapon, slot, 1))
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
  const upgrade = tierOf(gear, 'mag')
  return tier ? (upgrade ? capacities[upgrade] : (gameBases[tier]?.capacity ?? capacities[0])) : 0
}
export function partName(k, t) {
  return at(k, t)?.name ?? (k === 'mag' ? '标准容量' : '未装备')
}
export const kitValue = (gear) => kitSlots.reduce((n, k) => n + (at(k, tierOf(gear, k))?.value || 0), 0)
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
