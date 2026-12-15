// Digital collectables for the Spillway catalogue. Slot keys form the appended
// DL3 digits. Compatibility is authored against our own gallery IDs only.
import { attachmentNames } from './attachmentNames.js'
const series = [
  ['optic', '瞄准镜', 0.18, [1650, 3200, 5100, 8600, 13300, 21800]],
  ['barrel', '枪管', 0.31, [2100, 5750, 12600]],
  ['stock', '枪托', 0.26, [1300, 4300, 8900]],
  ['frontGrip', '前握把', 0.15, [1050, 2850, 7900]],
  ['rearGrip', '后握把', 0.12, [880, 2200, 4800]],
  ['leftRail', '左导轨', 0.08, [620, 1600, 3700]],
  ['rightRail', '右导轨', 0.08, [620, 1600, 3700]],
  ['topRail', '上导轨', 0.1, [820, 1980, 4200]],
  ['leftPanel', '左贴片', 0.03, [450, 1220, 2700]],
  ['rightPanel', '右贴片', 0.03, [450, 1220, 2700]],
  ['device', '激光镭指', 0.19, [2750, 6250, 11200]],
  ['mount', '增高架', 0.07, [950, 2200, 4900]],
  ['sideSight', '侧瞄具', 0.09, [1750, 3950, 7200]],
  ['magwell', '快拔套', 0.09, [760, 2370, 4600]],
  ['guard', '护木', 0.21, [1900, 4180, 9300]],
]
export const extensionSlots = Object.freeze(series.map(([key]) => key))
export const extensionSchema = Object.fromEntries(
  series.map(([key, label, kg]) => [key, { label, kg, category: 'accessory', width: 1, height: 1 }]),
)
const row = (slot, tier, value, grade) => ({
  id: 'mod' + slot + tier,
  slot,
  tier,
  name: attachmentNames[slot][tier - 1],
  value,
  grade,
})
export const extraItems = [
  row('muzzle', 3, 3650, 2),
  row('muzzle', 4, 9750, 4),
  row('support', 2, 2820, 2),
  row('support', 3, 6800, 3),
  ...series.flatMap(([key, , , prices]) =>
    prices.map((value, i) =>
      row(
        key,
        i + 1,
        value,
        key === 'optic'
          ? [1, 2, 2, 3, 4, 5][i]
          : value >= 9000
            ? 4
            : value >= 4000
              ? 3
              : value >= 1500
                ? 2
                : 1,
      ),
    ),
  ),
]

// Presentation profiles for the six fictional collections. Older items
// remain universal so pre-existing copies and codes always round-trip.
const hidden = {
  rifle: [],
  smg: ['supportAlt', 'mount', 'sideSight', 'topRail'],
  sniper: ['leftPanel', 'rightPanel', 'magwell', 'topRail'],
  marksman: ['rightPanel', 'leftPanel'],
  shotgun: ['mount', 'sideSight', 'topRail', 'leftRail', 'rightRail', 'magwell'],
  lmg: ['magwell', 'frontGrip', 'sideSight'],
}
const exceptions = {
  1: ['rightPanel', 'rightRail'],
  2: ['mount', 'leftRail'],
  3: ['topRail'],
  5: ['leftPanel', 'rightPanel'],
  6: ['device'],
  7: ['barrel', 'guard'],
  9: ['frontGrip'],
  10: ['leftRail', 'rightRail'],
  11: ['device', 'mount'],
  13: ['mount'],
  14: ['topRail', 'sideSight'],
  15: ['device'],
  17: ['device'],
  18: ['leftPanel', 'rightPanel'],
  19: ['guard'],
  21: ['leftRail', 'rightRail'],
  22: ['device'],
  23: ['mount', 'topRail'],
}
export function supportsDesign(design, slot, tier) {
  if (!design || design.slot !== 'primary') return false
  if (slot === 'mag' || (slot === 'muzzle' && tier <= 2) || (slot === 'support' && tier === 1)) return true
  if (
    hidden[design.family]?.includes(slot === 'support' ? 'supportAlt' : slot) ||
    exceptions[design.id]?.includes(slot)
  )
    return false
  if (slot === 'optic' && tier > 4 && ['smg', 'shotgun'].includes(design.family)) return false
  if (tier === 3 && ['stock', 'barrel', 'guard'].includes(slot) && design.index === 1) return false
  return true
}
