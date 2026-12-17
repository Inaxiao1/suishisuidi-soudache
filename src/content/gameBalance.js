import { fireResponse } from './fireResponse.js'
import { additions } from './armoryExpansion.js'
const expansion = (slot) =>
  Object.fromEntries(additions.filter((d) => d.slot === slot).map((d) => [d.tier, d.stats]))
// Sidearms default to semi-automatic. Keep overrides with their game stats.
export const automaticSidearms = Object.freeze([7]) // Glock 18
// Fictional 随时随地搜打撤 balance values. The keys are permanent catalog
// tiers, not display order. Never infer gameplay values from price or grade.
//            damage | range | V | H | handling | stability | hip | armor | rpm | speed | sound | capacity
const roster = {
  1: [36, 40, 50, 50, 50, 50, 50, 26, 811, 720, 47, 30],
  2: [38, 43, 44, 49, 43, 57, 45, 27, 600, 760, 49, 30],
  3: [33, 38, 59, 56, 58, 47, 55, 24, 880, 690, 44, 28],
  4: [35, 47, 55, 46, 48, 60, 48, 25, 680, 800, 50, 30],
  5: [28, 24, 54, 62, 67, 43, 70, 18, 820, 455, 34, 25],
  6: [30, 27, 61, 54, 64, 46, 67, 21, 868, 480, 36, 30],
  7: [25, 19, 48, 60, 75, 39, 80, 16, 1050, 390, 31, 25],
  8: [31, 26, 64, 59, 60, 49, 62, 22, 821, 520, 37, 30],
  9: [79, 84, 28, 47, 31, 76, 18, 59, 67, 890, 66, 5],
  10: [83, 90, 24, 42, 26, 81, 16, 63, 58, 960, 70, 5],
  11: [72, 79, 33, 49, 37, 70, 21, 53, 78, 820, 63, 7],
  12: [76, 87, 31, 44, 33, 73, 20, 57, 72, 925, 65, 6],
  13: [49, 62, 40, 52, 45, 64, 33, 34, 370, 815, 54, 18],
  14: [55, 70, 35, 48, 38, 71, 27, 39, 287, 850, 59, 15],
  15: [46, 58, 46, 54, 49, 61, 37, 32, 404, 790, 52, 20],
  16: [51, 66, 39, 50, 42, 67, 30, 36, 338, 845, 56, 18],
  17: [67, 13, 33, 46, 58, 41, 63, 37, 154, 330, 39, 8],
  18: [73, 11, 26, 43, 53, 37, 68, 42, 118, 300, 41, 6],
  19: [61, 16, 37, 48, 61, 45, 59, 34, 205, 375, 38, 10],
  20: [69, 14, 30, 51, 55, 48, 61, 38, 142, 356, 40, 8],
  21: [38, 49, 43, 42, 33, 66, 38, 29, 730, 750, 59, 30],
  22: [40, 54, 36, 48, 29, 72, 33, 34, 669, 805, 62, 30],
  23: [34, 42, 49, 39, 40, 57, 46, 26, 859, 700, 56, 30],
  24: [37, 50, 47, 46, 35, 64, 36, 30, 762, 780, 61, 30],
}
const bases = (roster) => Object.freeze(
  Object.fromEntries(
    Object.entries(roster).map(([tier, row]) => {
      const [
        damage,
        range,
        vertical,
        horizontal,
        handling,
        stability,
        hip,
        armor,
        rpm,
        speed,
        sound,
        capacity,
      ] = row
      return [
        tier,
        Object.freeze({
          damage,
          range,
          vertical,
          horizontal,
          handling,
          stability,
          hip,
          armor,
          rpm,
          speed,
          sound,
          capacity,
        }),
      ]
    }),
  ),
)
export const gameBases = bases({ ...roster, ...expansion('weapon') })
export const sidearmBases = bases({
  ...expansion('sidearm'),
  1: [24, 16, 54, 62, 84, 44, 68, 14, 420, 340, 27, 17],
  2: [35, 18, 44, 55, 77, 45, 64, 19, 345, 310, 31, 8],
  3: [27, 20, 52, 60, 80, 52, 70, 16, 400, 370, 29, 15],
  4: [47, 23, 31, 48, 69, 48, 56, 29, 236, 405, 39, 7],
})
// One row per existing in-game item. Mixed bonuses are split between
// both control axes exactly once. Capacity still comes from the item catalog.
const bonuses = {
  mag: [
    { handling: -1, stability: 1 },
    { handling: -3, hip: -1 },
    { handling: -6, hip: -2, stability: 2 },
  ],
  muzzle: [
    { sound: -16, handling: -3, stability: 2 },
    { sound: -9, control: 6, handling: -2 },
    { vertical: 7, horizontal: -2, sound: 2 },
    { horizontal: 8, vertical: -1, handling: -1 },
  ],
  support: [
    { stability: 5, handling: -2 },
    { vertical: 4, stability: 4, hip: -3 },
    { control: 8, stability: 7, handling: -6 },
  ],
  optic: [
    { handling: 3, stability: -1 },
    { stability: 3, handling: -1 },
    { stability: 5, hip: -3 },
    { stability: 6, handling: -3 },
    { handling: 4, hip: 2, stability: -2 },
    { stability: 8, handling: -5 },
  ],
  barrel: [
    { range: 5, speed: 36, handling: -3 },
    { range: 9, speed: 74, armor: 2, hip: -5, handling: -6 },
    { damage: 2, range: -3, rpm: -18, stability: 3 },
  ],
  stock: [
    { handling: 5, hip: 3, vertical: -3 },
    { control: 8, stability: 4, handling: -3 },
    { horizontal: 6, hip: 6, stability: -3 },
  ],
  frontGrip: [
    { vertical: 6, horizontal: -2 },
    { horizontal: 7, handling: -2 },
    { control: 6, hip: 8, stability: -2 },
  ],
  rearGrip: [
    { handling: 4, hip: 2, stability: -1 },
    { stability: 5, handling: -1 },
    { handling: 6, control: 4, hip: -3 },
  ],
  leftRail: [
    { hip: 3, stability: -1 },
    { stability: 3, handling: -1 },
    { horizontal: 4, hip: 2, handling: -2 },
  ],
  rightRail: [
    { handling: 2, hip: 1 },
    { vertical: 3, hip: -1 },
    { hip: 5, stability: 2, handling: -2 },
  ],
  topRail: [{ stability: 2 }, { range: 2, handling: -1 }, { control: 4, stability: 3, hip: -2 }],
  leftPanel: [{ hip: 2 }, { horizontal: 2 }, { stability: 4, handling: -1 }],
  rightPanel: [{ handling: 2 }, { vertical: 2 }, { hip: 4, control: 2, stability: -1 }],
  device: [{ handling: -1 }, { hip: -1, handling: -1 }, { handling: -2, stability: 2 }],
  mount: [
    { handling: 2, stability: -1 },
    { stability: 3, hip: -1 },
    { handling: 4, stability: 2, hip: -3 },
  ],
  sideSight: [
    { hip: 3, handling: -1 },
    { handling: 3, stability: -1 },
    { hip: 5, handling: 2, stability: -3 },
  ],
  magwell: [
    { handling: 2, hip: -1 },
    { rpm: 19, vertical: -1 },
    { rpm: 32, control: -4, stability: 2 },
  ],
  guard: [
    { hip: 4, handling: -1 },
    { vertical: 4, stability: 2, handling: -2 },
    { control: 6, armor: 2, handling: -3 },
  ],
}
export const itemBonuses = Object.freeze(
  Object.fromEntries(
    Object.entries(bonuses).map(([slot, rows]) => [slot, Object.freeze(rows.map(Object.freeze))]),
  ),
)
export const moduleBonuses = Object.freeze(
  [
    { handling: 10, hip: 12 },
    { handling: 16, hip: 20 },
    { handling: 12, hip: 16, stability: 5 },
  ].map(Object.freeze),
)

export const curves = Object.freeze(
  [
    [15, 41, 0.84, 0.71, 0.6],
    [11, 25, 0.77, 0.63, 0.51],
    [13, 26, 0.93, 0.87, 0.78],
    [13, 32, 0.9, 0.8, 0.74],
    [9, 21, 0.65, 0.45, 0.26],
    [13, 33, 0.87, 0.75, 0.66],
  ].map(Object.freeze),
)
export const maxGameRange = 120
export const gameBalance = Object.freeze({ fireResponse, gameBases, sidearmBases, itemBonuses, moduleBonuses, curves, maxGameRange })
