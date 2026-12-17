import { rigId } from './content/armoryExpansion.js'
import { designOf } from './kitCatalog.js'
import { heldTier } from './simulation/weaponSlots.js'

// The magazine, hands and audio all follow the actual item in the held
// slot, even when the gallery's last preview was of a different weapon.
export function heldDesign(gear, slot) {
  if (slot === 1) return -1
  return designOf(slot === 2 ? 'sidearm' : 'weapon', heldTier(gear, slot))?.id ?? -1
}

// User reference. Times are in seconds from the first wrist movement.
// Each cue is [start, local sample, gain, pan]. Samples already include
// their own lead-in. Do not quantize to the displayed video frames.
const ar = [
  [0.24, 0, 0.58, -0.21],
  [1.182, 1, 0.76, -0.28],
  [1.964, 2, 0.39, -0.18],
  [2.172, 3, 0.71, -0.1],
  [2.87, 4, 0.68, 0.14],
  [3.795, 5, 0.66, 0.15],
]
const ak = [
  [0.31, 8, 0.62, -0.19],
  [1.67, 9, 0.38, -0.43],
  [2.693, 10, 0.8, -0.13],
  [3.415, 11, 0.58, 0.16],
  [4.27, 12, 0.38, 0.23],
  [6.536, 13, 0.45, 0.24],
  [7.368, 14, 0.73, 0.17],
  [7.956, 15, 0.72, -0.15],
  [8.516, 16, 0.55, -0.15],
]
const pistol = [
  [0.26, 0, 0.36, -0.14],
  [1.68, 17, 0.63, -0.24],
  [3.26, 18, 0.55, -0.12],
  [3.567, 19, 0.6, -0.12],
]
const pump = [
  [0.56, 38, 0.48, 0.01],
  [1.025, 39, 0.54, -0.04],
  [2.22, 40, 0.39, -0.22],
  [2.83, 41, 0.48, -0.15],
  [4.12, 42, 0.37, -0.12],
  [5.23, 20, 0.59, -0.09],
  [5.66, 21, 0.58, -0.08],
]
const bolt = [
  [0.32, 43, 0.52, 0.18],
  [3.11, 44, 0.49, 0.15],
  [6.92, 45, 0.53, 0.18],
]
const compact = [
  [0.21, 24, 0.45, -0.23],
  [2.89, 27, 0.41, 0.1],
  [5.78, 28, 0.46, -0.2],
]
const rear = [
  [0.22, 24, 0.45, -0.18],
  [2.71, 25, 0.37, 0.09],
  [5.61, 26, 0.47, -0.19],
]
const marksman = [
  [0.32, 29, 0.45, -0.15],
  [2.72, 30, 0.39, -0.17],
  [5.6, 31, 0.44, -0.12],
]
const belt = [
  [0.22, 32, 0.52, 0.1],
  [1.85, 33, 0.58, 0.29],
  [4.27, 34, 0.62, -0.24],
  [4.52, 35, 0.56, -0.19],
  [6.43, 36, 0.61, -0.05],
  [6.91, 37, 0.67, -0.06],
]

export function performanceFor(id) {
  id = rigId(id)
  if (id === 1 || id === 21) return 'ak'
  if (id === 0 || id === 2 || id === 12) return 'ar'
  if (id >= 28 && id <= 31) return 'pistol'
  if (id >= 16 && id <= 19) return 'pump'
  if (id >= 8 && id <= 11) return 'bolt'
  if (id >= 4 && id <= 6) return 'compact'
  if (id === 3 || id === 7) return 'rear'
  if (id >= 13 && id <= 15) return 'marksman'
  if (id >= 20 && id <= 23) return 'belt'
  return 'survey'
}
export const inspectionEvents = { ar, ak, compact, pistol, pump, bolt, rear, marksman, belt }
const lengths = { ak: 9, compact: 6.22, rear: 6.12, bolt: 7.32, pump: 6.24, marksman: 6.1, belt: 7.48 }
export const DEFAULT_INSPECTION = 4.6
export const clipLength = (kind) => lengths[kind] ?? DEFAULT_INSPECTION
export const motionTime = (kind, age) => (kind === 'ak' ? age : age * (DEFAULT_INSPECTION / clipLength(kind)))

// Single-shot indices in handling.bin. Unmatched weapons use a related
// recording. Never let tiers, cosmetic ids or attachment ids index PCM.
export const shotIds = [0, 1, 2, 3, 4, 6, 7, 9, 11, 12, 13, 14, 15, 16, 17, 20, 23, 28, 29, 31]
const related = { 5: 4, 8: 9, 10: 9, 18: 17, 19: 16, 21: 1, 22: 23, 30: 28 }
export const shotSource = (id) => related[rigId(id)] ?? rigId(id)

// Visual response in camera space. The first oscillation of the room
// settles earlier on the MP5 than the M870. Leave server aim, spread,
// damage and rate of fire entirely under the existing simulation.
const light = [0.62, 1.25, 0.83]
const carbine = [0.79, 1.12, 0.91]
const rifle = [1.03, 1, 1]
const heavy = [1.13, 0.78, 1.13]
const pumpKick = [1.24, 0.62, 1.25]
const auto = [0.93, 0.89, 1.04]
const handgun = [1.43, 1.09, 0.81]
export function responseFor(id) {
  id = rigId(id)
  if (id >= 28 && id <= 31) return handgun
  if (id === 1 || id === 21) return rifle
  if (id >= 0 && id <= 3) return carbine
  if (id >= 4 && id <= 7) return light
  if (id >= 8 && id <= 15) return heavy
  if (id >= 16 && id <= 19) return pumpKick
  if (id >= 20 && id <= 23) return auto
  return rifle
}
