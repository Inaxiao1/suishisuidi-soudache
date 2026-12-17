import { additions } from './armoryExpansion.js'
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

// Primary catalogue ids are stable across inventory sorting and translations.
// Only listed sockets exist. Both groups are part of the saved build.
function layout(visible, optional) {
  const main = Object.freeze(['mag', 'muzzle', 'optic', 'stock', ...visible.split(' ')])
  return Object.freeze({ main, all: Object.freeze([...main, ...optional.split(' ')]) })
}

const layouts = Object.freeze({
  0: layout('barrel frontGrip rearGrip topRail device guard', 'support leftRail rightRail leftPanel rightPanel mount sideSight magwell'),
  1: layout('barrel frontGrip rearGrip topRail device guard', 'support leftRail leftPanel mount sideSight magwell'),
  2: layout('barrel frontGrip rearGrip topRail device guard', 'support rightRail leftPanel rightPanel sideSight magwell'),
  3: layout('barrel frontGrip rearGrip device guard', 'support leftRail rightRail leftPanel rightPanel mount sideSight magwell'),
  4: layout('barrel frontGrip rearGrip magwell device', 'support leftRail rightRail leftPanel rightPanel guard'),
  5: layout('barrel frontGrip rearGrip magwell device', 'support leftRail rightRail guard'),
  6: layout('barrel frontGrip rearGrip magwell', 'support leftRail rightRail leftPanel rightPanel guard'),
  7: layout('frontGrip rearGrip magwell device', 'support leftRail rightRail leftPanel rightPanel'),
  8: layout('barrel support rearGrip mount', 'frontGrip leftRail rightRail device sideSight guard'),
  9: layout('barrel support rearGrip mount', 'leftRail rightRail device sideSight guard'),
  10: layout('barrel support rearGrip mount', 'frontGrip device sideSight guard'),
  11: layout('barrel support rearGrip', 'frontGrip leftRail rightRail sideSight guard'),
  12: layout('barrel support frontGrip rearGrip mount', 'leftRail rightRail topRail device sideSight magwell guard'),
  13: layout('barrel support frontGrip rearGrip', 'leftRail rightRail topRail device sideSight magwell guard'),
  14: layout('barrel support frontGrip rearGrip mount', 'leftRail rightRail device magwell guard'),
  15: layout('barrel support frontGrip rearGrip mount', 'leftRail rightRail topRail sideSight magwell guard'),
  16: layout('barrel frontGrip', 'support rearGrip leftPanel rightPanel device guard'),
  17: layout('barrel frontGrip', 'support rearGrip leftPanel rightPanel guard'),
  18: layout('barrel frontGrip', 'support rearGrip device guard'),
  19: layout('barrel frontGrip', 'support rearGrip leftPanel rightPanel device'),
  20: layout('barrel support topRail rearGrip', 'leftRail rightRail leftPanel rightPanel device mount guard'),
  21: layout('barrel support topRail rearGrip', 'leftPanel rightPanel device mount guard'),
  22: layout('barrel support topRail rearGrip', 'leftRail rightRail leftPanel rightPanel mount guard'),
  23: layout('barrel support rearGrip', 'leftRail rightRail leftPanel rightPanel device guard'),
})
// Preserve the authored model layouts. Simpler silhouettes expose only the
// sockets that can be previewed without replacing integral furniture.
const fixed = {
  41:'stock',42:'support mount',43:'stock',44:'stock',49:'frontGrip',52:'muzzle barrel',58:'mag',59:'stock',60:'stock',
  62:'support',63:'support guard',64:'mag frontGrip support',66:'support',70:'support device',
  72:'mag support frontGrip stock device',76:'stock',77:'muzzle barrel',80:'mag frontGrip stock',84:'stock'
}
const extraLayouts = new Map(additions.filter(d=>d.slot==='weapon').map(d=>{
 const {main,all}=layouts[d.rig]
 const excluded=new Set(fixed[d.id]?.split(' '))
 const filter=slots=>Object.freeze(slots.filter(k=>!excluded.has(k)))
 return [d.id,Object.freeze({main:filter(main),all:filter(all)})]
}))
export function slotLayout(design) {
  return design?.slot === 'primary' && Number.isInteger(design.id) ? layouts[design.id] ?? extraLayouts.get(design.id) : undefined
}

export function supportsDesign(design, slot, tier) {
  if (!slotLayout(design)?.all.includes(slot)) return false
  if (slot === 'support' && design.family === 'smg' && tier > 1) return false
  if (slot === 'optic' && tier > 4 && ['smg', 'shotgun'].includes(design.family)) return false
  if (tier === 3 && ['stock', 'barrel', 'guard'].includes(slot) && design.index === 1) return false
  return true
}
