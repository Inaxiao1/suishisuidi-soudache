import { portico } from './civicFacade.js'
import { localFrame } from './oasis.js'
import {
  portal,
  plant,
  wall,
  terminal,
  lounge,
  papers,
  caseStack,
  drinks,
  sprinklerCabinet,
} from './officeProps.js'
import { administration, level } from './content/maps/spillway.js'

const sides = [-1, 1]
const pi = Math.PI
const [cx, cz, width, length] = administration
const height = level - 0.26
const front = cz + length / 2
// Keep the original east–west route behind the open gallery at the glass facade.
const atrium = [cx - 5.92, cx + 5.92, -111.42, front]

// Both landings pass through the original wings. Keep the surface finish
// and the portal axis local to the wall, including on the reverse side.
export function officePartition(api, x, y, z, f) {
  const { S } = api
  for (const [a, b] of [
    [-13, -9.82],
    [-5.48, 5.48],
    [9.82, 13],
  ]) {
    const mid = z + (a + b) / 2
    S(x, y, mid, 0.22, height, b - a, 'casing')
    for (const s of sides) {
      const g = localFrame(api, x + s * 0.111, mid, (s * pi) / 2)
      wall(g, 0, y, 0, b - a, f === 2 ? 'slate' : 'wallPanel', f === 2 ? 'brass' : 'blueBand')
    }
  }
  for (const t of sides) {
    const mid = z + t * 7.65
    S(x, y + 2.95, mid, 0.26, height - 2.95, 4.34, 'wallPanel')
    portal(localFrame(api, x, mid, pi / 2), 0, y, 0, 4.34, 2.95, f === 2)
  }
}

function facade(api, s, f, y) {
  const { B, S } = api
  const z = cz + (s * length) / 2
  const tone = f === 1 ? 'bronze' : 'teal'
  // A solid knee wall, a clear opening and a fixed upper light in each bay.
  for (let j = -3; j <= 3; j++) {
    const w = width / 7,
      x = cx + j * w
    if (f || j) {
      S(x, y, z, w, 1.05, 0.31, 'casing')
      S(x, y + 2.87, z, w, height - 2.87, 0.08, 'daylightPane')
      for (const k of sides) S(x + k * (w / 2 - 0.05), y + 1.05, z, 0.1, 1.82, 0.31, 'steel')
      B(x, y + 1.02, z + s * 0.14, w, 0.08, 0.11, 'aluminum')
      B(x, y + 2.93, z + s * 0.14, w, 0.07, 0.11, 'aluminum')
      B(x, y + 1.024, z, w, 0.072, 0.55, 'aluminum')
      for (let k = 0; k < 4; k++)
        B(x, y + 3.32 - k * 0.095, z - s * 0.15, w - 0.06, 0.042, 0.13, 'aluminum', 0, -0.35)
    } else S(x, y + 2.92, z, w, 1.02, 0.2, 'teal')
    for (const k of sides) B(x + k * w * 0.5, y + height / 2, z, 0.114, height, 0.43, 'steel')
    B(x, y + level - 0.37, z, w, 0.73, 0.45, tone)
    if (Math.abs(j) > 1) {
      const pier = x - Math.sign(j) * w / 2
      S(pier, y, z + s * 0.38, 0.245, level, 0.87, 'teal')
      B(pier, y + level / 2, z + s * 0.83, 0.065, level, 0.058, 'bronze')
    }
  }
  B(cx, y + level - 0.05, z + s * 0.19, width + 0.14, 0.126, 0.93, 'aluminum')
  if (f) return
  portico(api, cx, z, s, width)
  portal(api, cx, 0, z, 2.42, 2.92)
  // Door jambs already meet the adjoining open window bays.
  B(cx, 0.047, z + 1.01 * s, 4.54, 0.09, 2.91, 'rubber')
  for (let j = -5; j <= 5; j++) B(cx + j * 0.35, 0.095, z + s * 1.36, 0.024, 0.009, 1.87, 'steel')
}

// Chairs, keyboards, and stationery are part of a workstation's static mesh.
// A single footprint keeps collision and the route planner consistent.
function table({ S, furniture }, x, y, z, n, conference = false) {
  const span = n * 1.32 + 0.26
  S(x, y, z, span, conference ? 0.83 : 1.18, 2.65, null)
  furniture?.table(x, y, z, n, conference)
}

function foyer(api) {
  const { B, S, C, panel = B } = api
  // The public concourse opens onto three walk-through lanes. Their axis is
  // offset from the stair landing, leaving both transverse corridors clear.
  for (let i = 0; i < 4; i++) terminal(api, -2.14 + i * 1.76, 0, -116.98)
  const g = localFrame(api, 8.79, -120, -pi / 2)
  lounge(g, 0)
  api.furniture?.reception()
  for (const s of sides) {
    const x = cx + s * 3.197
    S(x, 0, -117.14, 0.41, 3.94, 0.728, 'casing')
    for (const k of sides) B(x + k * 0.212, 1.93, -117.14, 0.06, 3.84, 0.688, 'slate')
    B(x, 1.98, -116.741, 0.376, 3.92, 0.084, 'wallPanel')
    B(x, 1.98, -116.691, 0.045, 3.56, 0.018, 'downlight')
    B(x, 0.139, -117.14, 0.533, 0.278, 0.814, 'silverEdge')
  }
  // A stone counter backed by walnut slats, with a return for deliveries.
  const x = 0.53,
    z = -121.06
  S(x, 0, z, 4.12, 1.06, 1.01, 'slate')
  panel(x, 1.045, z, 4.27, 0.132, 1.137, 'porcelain')
  B(x, 0.951, z + 0.53, 4.137, 0.025, 0.042, 'tungsten')
  B(x, 0.113, z + 0.529, 4.04, 0.107, 0.038, 'brass')
  for (let j = -1; j <= 1; j += 2) {
    const u = x + 1.12 * j
    B(u, 1.157, z, 0.329, 0.063, 0.225, 'casing')
    B(u, 1.281, z, 0.067, 0.261, 0.094, 'silverEdge')
    panel(u, 1.501, z, 0.796, 0.461, 0.079, 'casing')
    B(u, 1.536, z + 0.041, 0.152, 0.021, 0.012, 'silverEdge')
    B(u, 1.14, z - 0.353, 0.517, 0.046, 0.137, 'casing')
  }
  const back = -123.45
  S(0.5, 0, back, 6.06, height, 0.34, 'slate')
  for (let j = 0; j < 24; j++) B(-2.5 + j * 0.136, 1.956, back + 0.225, 0.081, 3.911, 0.119, 'teak')
  for (let j = 0; j < 5; j++) B(0.863 + j * 0.351, 1.96, back + 0.179, 0.014, 3.92, 0.032, 'brass')
  B(0.5, 3.47, back + 0.265, 6.04, 0.066, 0.056, 'tungsten')
  B(0.5, 0.213, back + 0.265, 6.04, 0.032, 0.036, 'tungsten')
  wall(api, 0.5, 0, back - 0.284, 6, 'wallPanel', 'blueBand')
  plant(api, 3.84, 0, -121.19, 1.11)
  plant(api, -2.3, 0, -122.593, 0.81)
  caseStack(g, 3.82, 0, 0.699)
  caseStack(g, 4.08, 0, 1.622, 1)
  sprinklerCabinet(localFrame(api, -7.686, -111.24, pi / 2), 0, 0, 0)
  drinks(api, 4.468, 0, -132.18)
  plant(api, 3.368, 0, -132.1, 1.01)
  papers(api, 3.9, 0, -113.27, 8)
  papers(api, -0.27, 0, -124.54, 6)
  // Recesses for a service lift on the return wall.
  for (const k of sides) {
    B(0.5 + 1.08 * k, 1.417, -123.756, 2.14, 2.834, 0.258, 'casing')
    for (const s of sides) B(0.5 + 1.08 * k + s * 0.467, 1.317, -123.902, 0.912, 2.634, 0.039, 'silverEdge')
    B(0.5 + 1.08 * k, 2.741, -123.892, 0.328, 0.032, 0.016, 'tungsten')
  }
  // A suspended, shallow canopy over the gates.
  B(0.5, 3.613, -117.14, 6.84, 0.499, 1.05, 'wallPanel')
  B(0.5, 3.344, -117.14, 6.72, 0.053, 0.923, 'casing')
  for (const k of [-1, 0, 1]) B(0.5 + 1.76 * k, 3.31, -117.14, 1.26, 0.043, 0.186, 'downlight')
  for (const k of sides) {
    const z = -110.7
    const a = k < 0 ? -7.22 : 8.13
    plant(api, a, 0, z, 0.93)
    C(a - k * 0.81, 0.361, z, 0.188, 0.711, 'silverEdge')
    C(a - k * 0.81, 0.726, z, 0.196, 0.066, 'casing')
  }
}

function suite(api, y, s) {
  const { B, S } = api
  const entry = cz + s * 5.05
  const warm = y > 6
  // Clear vision above a low, frosted privacy band. There are real openings
  // on either side of the suite, with a separate centre door on level two.
  const xt = warm ? cx + 1.68 * s : cx
  const widths = warm
    ? [[xt, 5.75]]
    : [
        [cx - 2.25, 2.02],
        [cx + 2.25, 2.02],
      ]
  for (const [x, w] of widths) {
    if (!warm || s > 0) {
      S(x, y, entry, w, 0.27, 0.11, null)
      S(x, y + 0.27, entry, w, 2.78, 0.06, null, 'pane')
      S(x, y + 3.05, entry, w, 0.89, 0.204, null)
      B(x, y + 1.612, entry, w, 3.17, 0.06, 'smokedPane')
      B(x, y + 1.31, entry, w, 0.178, 0.069, 'frost')
      B(x, y + 1.15, entry, w, 0.033, 0.07, 'frost')
      B(x, y + 0.135, entry, w, 0.27, 0.11, 'casing')
      const count = Math.ceil(w / 1.65)
      for (let i = 0; i <= count; i++)
        S(x + (i / count - 0.5) * w, y, entry, 0.057, 3.236, 0.119, 'casing')
      B(x, y + 3.505, entry, w, 0.87, 0.204, 'wallPanel')
      B(x, y + 3.11, entry, w, 0.119, 0.221, 'casing')
    } else {
      S(x, y, entry, w, 3.94, 0.187, 'slate')
      for (let i = 0; i < 13; i++)
        B(x - 2.76 + i * 0.103, y + 1.966, entry + 0.118, 0.069, 3.932, 0.09, 'teak')
      for (const k of sides) B(x + k * 2.84, y + 1.972, entry, 0.057, 3.933, 0.212, 'brass')
      B(x, y + 3.44, entry + 0.159, w, 0.037, 0.091, 'tungsten')
    }
  }
  if (!warm) {
    portal(api, cx, y, entry, 2.48, 2.88)
    B(cx, y + 3.493, entry, 2.51, 0.87, 0.203, 'wallPanel')
  }
}

function offices(api) {
  const { B, S } = api
  table(api, 0.5, 4.2, -121.97, 3)
  table(api, 0.5, 4.2, -117.84, 3)
  for (const s of sides) {
    suite(api, 4.2, s)
    suite(api, 8.4, s)
  }
  // Side returns close the work bays without encroaching on either stair.
  for (const s of sides) {
    const x = cx + 3.22 * s
    for (const t of sides) {
      const z = cz + 3.88 * t
      S(x, 4.2, z, 0.126, 0.28, 2.34, null)
      S(x, 4.48, z, 0.067, 2.816, 2.34, null, 'pane')
      S(x, 7.296, z, 0.129, 0.18, 2.44, null)
      B(x, 5.72, z, 0.067, 3.04, 2.34, 'smokedPane')
      B(x, 5.51, z, 0.085, 0.178, 2.34, 'frost')
      B(x, 4.34, z, 0.126, 0.28, 2.34, 'casing')
      S(x, 4.199, cz + 2.71 * t, 0.129, 3.3, 0.145, 'casing')
      B(x, 7.386, z, 0.129, 0.18, 2.44, 'casing')
    }
  }
  plant(api, -2.32, 4.2, -113.932, 0.967)
  plant(api, 3.237, 4.2, -125.982, 1.04)
  caseStack(api, 5.78, 4.2, -131.18, 2)
  papers(api, 1.91, 4.2, -126.2, 7)
  // Printer and vertical files beside the north windows.
  S(-1.46, 4.2, -131.58, 4.036, 1.189, 0.931, 'wallPanel')
  for (let j = 0; j < 5; j++) {
    const x = -3.05 + 0.798 * j
    B(x, 4.794, -131.09, 0.742, 1.066, 0.047, 'porcelain')
    B(x, 5.164, -131.049, 0.174, 0.031, 0.061, 'casing')
  }
  B(-2.49, 5.61, -131.65, 1.009, 0.451, 0.676, 'casing')
  B(-2.36, 5.796, -131.65, 0.749, 0.25, 0.683, 'linen')
  for (let j = 0; j < 12; j++)
    B(-1.392 + j * 0.112, 5.62, -131.7, 0.094, 0.427, 0.281, j % 3 ? 'blueBand' : 'linen')
  table(api, 0.5, 8.4, -119.12, 4, true)
  const north = localFrame(api, -1.18, -125.255, pi)
  for (let j = -3; j <= 3; j++) north.B(j * 0.799, 10.29, 0.024, 0.788, 3.76, 0.058, 'slate')
  north.B(0, 11.98, 0.09, 5.688, 0.044, 0.099, 'tungsten')
  north.B(0, 8.917, 0.086, 5.644, 0.036, 0.026, 'brass')
  north.S(0, 8.4, 0.348, 5.67, 0.211, 0.586, 'slate')
  north.B(0, 8.607, 0.633, 5.694, 0.059, 0.046, 'brass')
  for (let i = 0; i < 12; i++) {
    const x = -2.51 + 0.449 * i
    for (let k = 0; k < 7; k++)
      north.leaf(
        x,
        8.615,
        0.36,
        0.149,
        0.37 + 0.316 * Math.sin(i * 1.84 + k * 0.17) ** 2,
        0.49,
        'leaf',
        k * 2.4,
        -0.917 * Math.sin(k * 2.41) ** 2,
      )
  }
  const east = localFrame(api, 8.75, -120, -pi / 2)
  for (let j = -3; j <= 3; j++) east.B(j * 1.443, 10.26, 0.043, 1.427, 3.72, 0.138, 'teak')
  for (const k of sides) east.B(3.31 * k, 10.27, 0.146, 0.035, 2.651, 0.055, 'tungsten')
  east.B(0, 11.91, 0.21, 10.141, 0.059, 0.077, 'tungsten')
  B(-0.63, 10.42, -124.91, 3.89, 2.05, 0.092, 'casing')
  B(-0.63, 10.42, -124.852, 3.786, 1.953, 0.026, 'monitor')
  plant(api, -3.39, 8.4, -124.18, 1.21)
  plant(api, 3.37, 8.4, -114.16, 1.097)
  caseStack(api, 7.865, 8.4, -111.06, 2)
  const x = -7.61
  for (let j = -5; j <= 5; j++)
    B(x, 10.35, -120 + j * 0.86, 0.261, 3.9, 0.817, j % 5 === 0 ? 'teak' : 'slate')
  for (const t of sides) {
    B(x + 0.15, 10.03, -120 + t * 2.6, 0.045, 2.87, 0.038, 'tungsten')
  }
}

function gallery({ B, rail }, y) {
  const [left, right, north, south] = atrium
  for (const across of [true, false]) {
    const span = across ? right - left : south - north
    for (const s of sides) {
      if (across && s === 1) continue // The south side terminates at the curtain wall.
      const x = across ? cx : s < 0 ? left : right
      const z = across ? north : (north + south) / 2
      const band = (h, thick, depth, tone) =>
        B(x, y + h, z, across ? span : depth, thick, across ? depth : span, tone)
      rail(x, y, z, span, across, 'casing', 1.14, true)
      band(0.59, 1.023, 0.044, 'smokedPane')
      band(1.15, 0.062, 0.133, 'silverEdge')
      band(-0.166, 0.434, 0.194, 'casing')
      band(-0.156, 0.256, 0.211, 'slate')
      band(-0.391, 0.022, 0.11, 'downlight')
    }
  }
}

function ceiling({ B }, y, f) {
  const warm = f === 2
  for (const s of sides) {
    // The edge bulkheads stop at the landings, clear of the stair openings.
    const x = cx + s * 7.97
    B(x, y + 3.663, cz, 0.944, 0.552, 25.97, warm ? 'teak' : 'wallPanel')
    B(x - s * 0.505, y + 3.458, cz, 0.116, 0.069, 25.97, 'casing')
    if (f) {
      B(cx + s * 2.067, y + 3.458, cz, 0.16, 0.167, 8.641, 'casing')
      for (const t of sides)
        B(cx + s * 2.067, y + 3.362, cz + t * 2.15, 0.099, 0.035, 4.19, warm ? 'tungsten' : 'downlight')
    }
  }
  for (const t of sides) {
    if (!f && t > 0) continue
    const z = cz + t * 8.43
    B(cx, y + 3.739, z, 15.07, 0.378, 2.97, warm ? 'teak' : 'wallPanel')
    for (const side of sides) B(cx, y + 3.53, z + side * 1.441, 15.051, 0.044, 0.089, 'casing')
    for (const j of [-1, 0, 1]) {
      B(cx + j * 4.55, y + 3.536, z, 1.51, 0.05, 0.724, 'casing')
      B(cx + j * 4.55, y + 3.499, z, 1.399, 0.035, 0.62, warm ? 'tungsten' : 'downlight')
    }
    for (const s of sides)
      for (let j = -3; j <= 3; j++) B(cx + 2.23 * s, y + 3.504, z + j * 0.058, 1.421, 0.106, 0.037, 'casing')
  }
  if (!f) {
    for (const t of sides) {
      B(6.32, y + 3.764, cz + t * 2.41, 1.35, 0.328, 0.48, 'wallPanel')
      B(6.32, y + 3.591, cz + t * 2.41, 1.181, 0.036, 0.334, 'downlight')
    }
  }
}

export function officeConcourse(api) {
  const { B, S, floor, stair, rail } = api
  const west = -5.32,
    east = 6.32
  for (let f = 0; f < 3; f++) {
    const y = f * level
    if (!f) B(cx, -0.069, cz, width - 1, 0.16, length - 0.04, 'interior')
    else {
      const hole = f === 1 ? west : east
      const openings = [[hole - 1.55, hole + 1.55, -124.2, -115.8]]
      if (f === 1) openings.push(atrium)
      floor(-8, 9, -133, front, y, 'interior', openings)
      if (f === 1) gallery(api, y)
      for (const s of sides) {
        rail(hole + s * 1.57, y, cz, 8.4, false, 'casing', 1.06, true)
        B(hole + s * 1.57, y + 0.55, cz, 0.038, 0.991, 8.4, 'smokedPane')
      }
      rail(hole, y, cz + (f === 1 ? 4.19 : -4.19), 3.08, true, 'casing', 1.06, true)
      B(hole, y + 0.55, cz + (f === 1 ? 4.19 : -4.19), 3.08, 0.989, 0.033, 'smokedPane')
    }
    if (f !== 2) {
      const dir = f === 1 ? 1 : -1,
        x = f === 1 ? east : west
      stair(x, y, cz - dir * 4.2, dir, level, 8.4, 3.08, true)
    }
    for (const s of sides) facade(api, s, f, y)
    ceiling(api, y, f)
  }
  foyer(api)
  offices(api)
  for (const s of sides) {
    S(cx, 12.6, cz + s * 12.94, 17, 0.94, 0.24, 'teal')
    S(cx, 12.6, cz + s * 12.62, 4.18, 3.79, 1.08, 'teal')
  }
  floor(-8, 9, -133, front, 3 * level, 'interior')
}
