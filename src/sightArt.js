import { TorusGeometry } from 'three'
import { box, cyl, mesh } from './render.js'

// Attachment landmarks measured on the gallery meshes. Coordinates use
// the same longitudinal stretch as the fore-end and never change a shot.
// Front position and base, rear position and base, eye line, silhouette.
const landmarks = {
  AUG: [405, 46, -51, 48, 79, 'ring'],
  MP5: [301, 49, -84, 45, 79, 'drum'],
  UMP45: [293, 57, -88, 61, 86, 'ring'],
  MP7: [349, 58, -15, 29, 86, 'leaf'],
  P90: [184, 29, -77, 39, 98, 'bridge'],
  AWM: [821, 22, -41, 48, 78, 'fold'],
  M24: [757, 36, -103, 55, 80, 'fold'],
  M40A5: [873, 16, -48, 40, 79, 'fold'],
  M82A1: [469, 51, -48, 44, 83, 'ring'],
  SVD: [570, 29, 121, 31, 64, 'leaf'],
  SKS: [765, 53, 122, 37, 83, 'leaf'],
  M14: [688, 30, -59, 50, 78, 'drum'],
  M870: [700, 30, -21, 33, 51, 'bead'],
  M1014: [510, 39, -23, 48, 72, 'ghost'],
  'SPAS-12': [575, 48, -42, 41, 83, 'ghost'],
  M590: [735, 52, -54, 64, 89, 'ghost'],
  M249: [570, 40, -34, 55, 87, 'ring'],
  RPK: [532, 6, 119, 30, 83, 'leaf'],
  M60: [552, 52, -95, 60, 99, 'ring'],
  PKM: [566, 39, 125, 32, 69, 'leaf'],
}
const fittedSights = {
  41: [405, 41, -51, 46, 137, 'ring'],
  43: [405, 41, -51, 46, 134, 'ring'],
  62: [349, 14, -15, 29, 86, 'leaf'],
  63: [349, 14, -15, 29, 86, 'leaf'],
  70: [293, 12, -88, 38, 86, 'ring'],
}
export function fieldSights(frame, body, m) {
  const shape = fittedSights[frame.style.id] ?? landmarks[frame.rig.code]
  if (!shape) return
  const [front, floor, back, base, sight, kind] = shape
  const at = (mm) => frame.x - (frame.base.tail + mm) * frame.stretch * 0.001
  const nose = at(front),
    rear = at(back),
    y = sight / 1000
  const open = kind === 'bead' || kind === 'leaf'
  const ring = (z, r, t) => mesh(body, new TorusGeometry(r, t, 8, 36), m.dark, 0, y, z)
  const seat = (z, low, high, w, d) => {
    const lo = low / 1000
    box(body, 0, (lo + high) / 2, z, w, high - lo, d, m.dark, 0.0012)
    box(body, 0, high - 0.003, z, w + 0.003, 0.003, d + 0.002, m.slate, 0.0007)
  }
  if (kind === 'bridge') {
    const span = rear - nose
    box(body, 0, y - 0.023, (rear + nose) / 2, 0.028, 0.009, span + 0.023, m.dark, 0.002)
    for (let i = 0; i <= 16; i++)
      box(body, 0, y - 0.018, (rear + nose) / 2 + ((i - 8) * span) / 16, 0.028, 0.004, 0.006, m.slate, 0.0006)
  }
  const bead = kind === 'bead'
  seat(nose, floor, y - 0.009, bead ? 0.009 : 0.016, kind === 'fold' ? 0.028 : 0.018)
  box(body, 0, y - 0.005, nose, 0.0028, 0.01, 0.004, m.black, 0.0004)
  cyl(body, 0, y - 0.0016, nose + 0.002, 0.0014, 0.001, bead ? m.brass : m.enamel, 'z', 12)
  if (kind === 'drum') ring(nose, 0.01, 0.0017)
  else if (!bead)
    for (const side of [-1, 1])
      box(body, side * 0.008, y - 0.004, nose, 0.0023, 0.017, 0.009, m.dark, 0.0006).rotation.z = -0.16 * side

  seat(rear, base, y - (open ? 0.006 : 0.009), open ? 0.026 : 0.021, open ? 0.038 : 0.021)
  if (open) {
    for (const side of [-1, 1]) {
      box(body, side * 0.008, y - 0.004, rear + 0.011, 0.01, 0.007, 0.01, m.dark, 0.0007)
      box(body, side * 0.006, y - 0.002, rear + 0.016, 0.003, 0.001, 0.0008, m.enamel)
    }
  } else {
    const ghost = kind === 'ghost'
    const radius = ghost ? 0.009 : kind === 'drum' ? 0.0079 : 0.0068
    ring(rear, radius, kind === 'drum' ? 0.00215 : 0.00155)
    box(body, 0, y - 0.009, rear, 0.009, 0.006, 0.007, m.dark, 0.001)
    cyl(body, 0, y - 0.014, rear, 0.0055, 0.032, m.dark, 'x', 20)
    for (const side of [-1, 1]) {
      cyl(body, side * 0.016, y - 0.014, rear, 0.006, 0.002, m.slate, 'x', 16)
      cyl(body, side * 0.017, y - 0.014, rear, 0.003, 0.002, m.inner, 'x', 6)
      if (ghost || kind === 'ring')
        box(body, side * 0.013, y - 0.008, rear, 0.003, 0.021, 0.018, m.dark, 0.001)
    }
  }
  return y
}

// The source slides already include solid bases. Add split rear ears
// and a separate front insert on the measured top of each slide.
const slides = [
  [0.027, 0.085, -0.094],
  [0.025, 0.095, -0.105],
  [0.026, 0.083, -0.101],
  [0.03, 0.113, -0.131],
]
export function slideSights(frame, body, m) {
  const [base, back, nose] = slides[frame.rig.index]
  const y = base + 0.006
  for (const k of [-1, 1]) {
    box(body, k * 0.006, y - 0.004, back, 0.005, 0.008, 0.009, m.black, 0.00065)
    cyl(body, k * 0.0058, y - 0.0027, back + 0.0046, 0.0012, 0.0006, m.enamel, 'z', 12)
  }
  box(body, 0, y - 0.005, nose, 0.0034, 0.01, 0.007, m.dark, 0.0006)
  cyl(body, 0, y - 0.0018, nose + 0.0036, 0.0012, 0.0006, m.enamel, 'z', 12)
  return y
}
