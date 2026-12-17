import { localFrame } from './oasis.js'
import { fixture, roomIsland } from './roomFixtures.js'
import { roomAt } from './roomPlans.js'
import { portal, papers, sprinklerCabinet, plant } from './officeProps.js'

const sides = [-1, 1]
const privateRooms = new Set([
  'clinic',
  'ward',
  'bed',
  'archive',
  'records',
  'pharmacy',
  'lab',
  'scan',
  'office',
  'board',
  'control',
  'network',
  'sample',
])
const warmRooms = new Set([
  'bed',
  'lounge',
  'kitchen',
  'laundry',
  'board',
  'library',
  'baggage',
  'coffee',
  'pantry',
  'grocery',
  'reception',
])
const workshop = new Set([
  'power',
  'motor',
  'pump',
  'cables',
  'axle',
  'tyres',
  'drums',
  'stock',
  'ore',
  'parts',
  'bench',
])
const glass = new Set([
  'office',
  'board',
  'lab',
  'control',
  'sample',
  'scan',
  'reception',
  'pharmacy',
  'network',
  'therapy',
])
const pi = Math.PI

// Wall sections flanking the door share the same visible and collision span.
// Glass has a waist band and end mullions so it remains legible in motion.
function panel(g, y, u, w, tone, glazed, warm) {
  if (w <= 0) return
  const { B, S } = g
  if (glazed) {
    S(u, y, 0, w, 0.36, 0.19, null)
    S(u, y + 0.36, 0, w, 2.522, 0.058, null, 'pane')
    S(u, y + 2.882, 0, w, 1.058, 0.201, null)
  } else S(u, y, 0, w, 3.94, 0.18, null)
  const lower = glazed ? 0.36 : 1.175
  B(u, y + lower / 2, 0, w, lower, 0.19, warm ? 'teak' : tone)
  B(u, y + 0.084, 0, w, 0.168, 0.222, 'casing')
  if (glazed) {
    B(u, y + 1.646, 0, w, 2.578, 0.058, 'smokedPane')
    B(u, y + 1.236, 0, w, 0.187, 0.068, 'frost')
    B(u, y + 1.068, 0, w, 0.039, 0.071, 'frost')
    B(u, y + 3.435, 0, w, 1.01, 0.201, 'wallPanel')
    B(u, y + 2.942, 0, w, 0.12, 0.209, 'casing')
    const n = Math.ceil(w / 1.97)
    for (let j = 0; j <= n; j++) S(u + w * (j / n - 0.5), y + 0.248, 0, 0.066, 2.84, 0.116, 'casing')
  } else {
    B(u, y + 2.55, 0, w, 2.78, 0.191, warm ? 'porcelain' : 'wallPanel')
    B(u, y + 1.15, 0, w, 0.137, 0.236, warm ? 'brass' : 'silverEdge')
    B(u, y + 3.457, 0, w, 0.122, 0.219, tone)
    for (let j = 1; j < w / 1.38; j++) B(u - w / 2 + j * 1.38, y + 2.56, 0, 0.019, 2.65, 0.198, 'silverEdge')
  }
}

export function fitRoom(api, building, f, s, t, hasStair, sideGate, open) {
  const [x, z, w, d, id, , , use] = building
  const y = f * 4.2,
    a = w / 2,
    b = d / 2
  const room = roomAt(id, f, s, t)
  const warm = warmRooms.has(room),
    factory = workshop.has(room),
    glazed = glass.has(room)
  const tone = warm
    ? 'teak'
    : factory
      ? use === 'power'
        ? 'paint'
        : 'steel'
      : id === '21' || id === '22'
        ? 'blueBand'
        : 'teal'
  const lamp = warm ? 'tungsten' : 'downlight'
  const doorX = a * 0.5
  const mid = (b + 4.7) * 0.5
  const outer = a - (hasStair ? 4.32 : 0.18)
  const g = localFrame(api, x, z)
  const { B } = g
  const gate = g.frame(0, t * 4.7)
  // Do not partition the old archive stair or any landing in its travel axis.
  if (!open || (privateRooms.has(room) && !sideGate && id !== '01' && id !== '03')) {
    const gap = glazed ? 1.56 : 1.37
    for (const [l, r] of [
      [2.5, doorX - gap],
      [doorX + gap, outer],
    ])
      panel(gate, y, s * (l + r) * 0.5, r - l, tone, glazed, warm)
    gate.S(s * doorX, y + 2.78, 0, 2 * gap, 1.16, 0.18, warm ? 'teak' : 'wallPanel')
    portal(gate, s * doorX, y, 0, 2 * gap, 2.78, warm)
    const side = g.frame(s * 2.5, 0, pi / 2)
    panel(side, y, -t * (b - 1.51), 3.02, tone, glazed, warm)
    panel(side, y, -t * 5.18, 1.13, tone, glazed, warm)
    if (!open && s === -t && f === 0)
      sprinklerCabinet(g.frame(s * 2.351, t * (b - 1.47), (-s * pi) / 2), 0, y, 0)
  } else {
    gate.B(s * doorX, y + 3.679, 0, a - 0.4, 0.523, 0.411, tone)
    gate.B(s * doorX, y + 3.401, 0, a - 0.56, 0.052, 0.266, 'casing')
    if (!factory) gate.B(s * doorX, y + 3.357, 0, 4.21, 0.027, 0.094, lamp)
  }
  const work = sideGate
    ? g.frame(s * (a - 2.678), t * (b - 0.966), t > 0 ? pi : 0)
    : g.frame(s * (a - 1.227), t * mid, (-s * pi) / 2)
  fixture(work, y, room, s * t)
  const accent =
    id === '21' ? 'blueBand' : id === '77' ? 'paint' : id === '22' || id === '73' ? 'sage' : 'leather'
  if (!sideGate && !((id === '01' || id === '03') && f === 0)) {
    const offset = (s * t > 0 ? -0.75 : 0.56) * (a >= 15 ? 1 : 0.43)
    const centre = g.frame(s * (doorX + offset), t * (mid + 0.154), t < 0 ? 0 : pi)
    roomIsland(centre, y, room, s, accent)
  } else if (sideGate && a >= 14 && b >= 12 && !['01', '03'].includes(id)) {
    const bench = g.frame(s * (a - 4.953), t * 5.727, t < 0 ? 0 : pi)
    roomIsland(bench, y, factory ? 'parts' : room === 'clinic' ? 'clinic' : 'reception', s, accent)
  }
  // The back wall unifies furniture and searchable surfaces into one bay.
  const rear = g.frame((s * (a + 2.54)) / 2, t * (b - 0.214), t > 0 ? pi : 0)
  rear.B(0, y + 0.452, 0, a - 2.672, 0.873, 0.094, warm ? 'teak' : factory ? 'slab' : 'wallPanel')
  rear.B(0, y + 0.933, 0.046, a - 2.672, 0.137, 0.156, tone)
  rear.B(0, y + 0.082, 0.056, a - 2.667, 0.164, 0.104, 'casing')
  rear.B(0, y + 3.543, 0.074, a - 2.672, 0.727, 0.178, warm ? 'teak' : 'wallPanel')
  rear.B(0, y + 3.125, 0.083, a - 2.672, 0.092, 0.258, 'casing')
  if (warm) {
    for (const k of sides) {
      const u = (k * (a - 3.32)) / 2
      for (let j = -1; j <= 1; j++)
        rear.B(u + 0.115 * j, y + 1.983, 0.273, 0.148, 3.136, 0.127, j ? 'velvet' : 'leather')
    }
    rear.B(0, y + 3.074, 0.059, a - 3.39, 0.036, 0.063, lamp)
  }
  if (!sideGate) {
    work.B(0, y + 1.927, -0.916, 5.234, 3.838, 0.165, warm ? 'teak' : factory ? 'slab' : 'wallPanel')
    work.B(0, y + 3.258, -0.823, 5.307, 0.191, 0.052, tone)
    work.B(0, y + 0.12, -0.817, 5.249, 0.239, 0.052, 'casing')
    for (let j = -2; j <= 2; j++)
      work.B(j * 0.946, y + 1.916, -0.825, 0.016, 3.791, 0.024, warm ? 'brass' : 'aluminum')
    if (room === 'lounge' || room === 'reception') {
      work.B(0, y + 2.166, -0.73, 2.651, 1.37, 0.143, 'casing')
      work.B(0, y + 2.166, -0.65, 2.541, 1.269, 0.02, 'mural')
    }
  }
  // A dropped perimeter, task lights and HVAC. Keep luminaires off the
  // stair cutout and use separate warm/cool light pools rather than one strip.
  const size = a - 2.67
  B(s * (a + 2.5) * 0.5, y + 3.741, t * (b - 1.215), size, 0.344, 2.042, warm ? 'teak' : 'wallPanel')
  B(s * (a + 2.5) * 0.5, y + 3.534, t * (b - 2.167), size, 0.074, 0.082, 'casing')
  for (const k of sides) {
    const u = s * ((a + 2.5) * 0.5 + k * size * 0.274)
    B(u, y + 3.542, t * (b - 1.413), 1.68, 0.089, 0.322, 'casing')
    B(u, y + 3.489, t * (b - 1.413), 1.529, 0.03, 0.232, lamp)
  }
  if (factory) {
    for (const k of sides)
      g.C(s * 5.22, y + 3.521, t * (mid + 0.285 * k), 0.113, 5.36, k < 0 ? 'sunset' : 'aluminum', 'x')
    for (let j = 0; j < 3; j++) B(s * (3.179 + j * 2.14), y + 3.439, t * mid, 0.102, 0.381, 0.979, 'casing')
  } else {
    for (let j = -2; j <= 2; j++)
      B(s * (a * 0.5 + 1.49), y + 3.536, t * (b - 1.3 + 0.081 * j), 1.277, 0.119, 0.038, 'casing')
  }
  const span = factory ? 2.74 : 3.33
  const lightX = s * (a - 2.57)
  B(lightX, y + 3.797, t * mid, 0.586, 0.212, span + 0.176, 'casing')
  B(lightX, y + 3.67, t * mid, 0.423, 0.058, span, lamp)
  B(s * doorX, y + 3.801, t * (mid - 0.64), 2.89, 0.159, 0.418, 'steel')
  B(s * doorX, y + 3.711, t * (mid - 0.64), 2.72, 0.044, 0.321, lamp)
  if (!sideGate && warm && room !== 'lounge' && b > 11) {
    plant(g, s * (a - 4.016), y, t * (b - 1.042), 0.875)
  }
  if (!sideGate && !factory && (Number(id) + f + s + t) % 3 === 0)
    papers(g, s * (doorX + 0.69), y, t * 6.72, 4)
}
