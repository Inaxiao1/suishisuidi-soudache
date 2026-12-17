import { freezeTree } from './immutable.js'

// Angular increments per shot, in milliradians, over successive groups of
// five. Camera paths fitted to the user's range clips, normalised for the
// iron sight focal length and the game's own vertical and horizontal stats.
// A positive camera yaw moves the background to the right.
const carbine = [[7.7, 7.3, 9.5, 8.3, 9.5, 9.5], [-2, 1, 4, 3.6, -1, -2.6]]
const ak = [[10.3, 7.1, 7.8, 8.1, 11, 9.2], [0, -3.2, -2.9, -3.7, -1.5, -3.5]]
const compact = [[6.8, 5.7, 6.1, 6.4, 5.5, 6.3], [0.6, 2.5, -1.6, -1.1, -1.2, 0.9]]
const support = [[8.3, 7, 6.7, 6.9, 7, 6.4], [0.8, -2.6, -1, 2.4, 2.2, -1.8]]
const paths = [
  carbine, ak,
  [[12.9, 11.6, 13.4, 12.2, 13.1, 12], [-1.8, 2.1, 4.9, 3.6, -1.7, -5.1]],
  [[10.5, 8.2, 4.7, 6.1, 5.9, 5.4], [-1.8, 1.6, 0.4, 2, 2.3, 2.2]],
]

export const fireResponse = freezeTree({
  paths, compact, support,
  spread: { idle: 0.92, moving: 2.45, maximum: 5.1, bloomPerShot: 0.18 },
  rise: 0.045,
  recovery: { single: 0.046, sustained: 0.14, spread: 0.34 },
})
