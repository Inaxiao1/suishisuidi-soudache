// Cosmetic variants in the local coordinates of our existing fictional prop.
// The model generator is shared by the turntable, roster and player view.
import { accessorySlots } from './kitCatalog.js'
export function lookKey(gear) {
  let key = ''
  for (const slot of accessorySlots) key += gear?.[slot] || 0
  return key
}
export function variantArt(base, g = {}) {
  const a = { ...base }
  if (g.stock) {
    a.tail = Math.max(344, a.tail) + g.stock * 13
  }
  if (g.guard) {
    a.motif = ['', 'scale', 'line', 'lattice'][g.guard]
    a.repeat = 4 + g.guard * 2
  }
  if (g.barrel) a.nose += g.barrel * 24
  return a
}
// Shared by the accessory, glove and gallery cutter. Coordinates are in
// artwork units and follow the receiver as the visible barrel changes.
export function gripSeat(art, gear, frame) {
  const id = frame?.style.id
  const forward = (z) => (art.tail + z) * (frame?.stretch ?? 1) - art.tail
  if (id === 3) return { z: forward(452), depth: 42, replaces: true }
  if (id === 6) return { z: forward(287), depth: 33, replaces: true }
  if (id === 7) return { z: forward(301), depth: 47 }
  if (id === 16 || id === 19) return { z: forward(266), depth: 54 }
  if (frame?.rig.id === 3) return { z: forward(367), depth: 69 }
  if (id === 62) return { z: forward(284), depth: 60 }
  if (id === 63) return { z: forward(270), depth: 65 }
  // The short M4 rail needs space for the folded bipod.
  const short = gear?.support && art.family === 'rifle' && art.index === 0
  return { z: short ? 233 : 266, depth: 34 }
}
