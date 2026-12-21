import { designOf } from '../kitCatalog.js'

// Cartridge families use stable design IDs, independent of equipped slot,
// magazine size, paint or UI class. Each family has three economy tiers.
const families = [
  ['556', '5.56×45', [0, 2, 3, 20, 44, 46, 51, 76]],
  ['762s', '7.62×39', [1, 14, 21, 40, 50, 56]],
  ['545', '5.45×39', [42, 47, 55, 61]],
  ['762n', '7.62×51', [9, 10, 12, 15, 22, 48, 49, 60, 78, 79, 83, 84]],
  ['762r', '7.62×54R', [13, 23, 81, 82]],
  ['9', '9×19', [4, 28, 30, 36, 38, 39, 63, 64, 67, 68]],
  ['45', '.45 ACP', [5, 29, 62, 65, 70]],
  ['46', '4.6×30', [6, 69]],
  ['57', '5.7×28', [7, 58]],
  ['58', '5.8×42', [41, 53, 75]],
  ['68', '6.8×51', [45, 59, 74]],
  ['939', '9×39', [52, 66, 77]],
  ['300', '.300 BLK', [54, 57]],
  ['127', '12.7×55', [43]],
  ['12', '12 号霰弹', [16, 17, 18, 19, 71, 72, 73]],
  ['338', '.338 LM', [8]],
  ['50b', '.50 BMG', [11]],
  ['50a', '.50 AE', [31]],
  ['357', '.357 Mag', [37]],
  ['4570', '.45-70', [80]],
]
export const boxRounds = 30
const tiers = [
  // shop price, sale value, loot rarity, relative drop weight
  [920, 750, 0, 70],
  [2400, 1800, 2, 24],
  [6200, 4600, 3, 6],
]
const byDesign = new Map()
const boxes = Object.create(null)
for (const [code, caliber, designs] of families) {
  const ids = tiers.map((_, i) =>
    // Existing supply copies, orders and starter kits keep the original ID.
    code === '556' && !i ? 'ammo' : `ammo${code}_${i + 1}`)
  Object.freeze(ids)
  for (const design of designs) {
    if (byDesign.has(design)) throw Error('重复弹药规格 ' + design)
    byDesign.set(design, ids)
  }
  tiers.forEach(([price, value, grade, weight], i) => {
    const id = ids[i], level = i + 1
    boxes[id] = Object.freeze({
      id, ids, caliber, level, price, weight, name: `${caliber} · ${level}级`,
      value, grade, icon: 'ammo', tile: 5, width: 1, height: 1, kg: 0.65,
    })
  })
}
export const ammunition = Object.freeze(boxes)
export const ammoBoxes = Object.freeze(Object.values(boxes))
export const ammoFor = (gear, slot = 'weapon') => byDesign.get(designOf(slot, gear?.[slot])?.id)
