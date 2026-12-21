import { tools, surfaceUV, finishes } from './surface.js'
import { optic } from './optics.js'
import { muzzle, stock } from './hardware.js'
import { equipmentPart } from './equipment.js'
import { gripSeat } from '../collectionArt.js'
import { group } from '../render.js'

export function drawPart(root, m, slot, t, display = true) {
  const p = tools(root, finishes(m))
  if (slot === 'optic') optic(p, t, display)
  else if (slot === 'muzzle') muzzle(p, t)
  else if (slot === 'stock') stock(p, t)
  else equipmentPart(p, slot, t)
  surfaceUV(root)
}

export function dressParts(body, m, a, g, border, frame, view) {
  if (!g) return
  const parent = group(body)
  parent.scale.setScalar(0.001)
  const { B, C } = tools(parent, m)
  const rim = (z) => (border ? border(z) : { high: 50, low: -32, half: 36 })
  const anchors = (body.userData.partCenters = {})
  function add(slot, x, y, z, sx = 1, sy = 1, sz = 1) {
    const node = group(parent, x, y, z)
    drawPart(node, m, slot, g[slot], !view)
    node.scale.set(sx, sy, sz)
    const at = centers[slot] ?? [0, 0, 0]
    anchors[slot] = [x + at[0] * sx, y + at[1] * sy, z + at[2] * sz]
    return node
  }
  function foot(z, y, w, d, top = true) {
    const line = rim(z)
    const lip = top ? line.high - 4 : line.low + 4
    if (top ? lip < y : lip > y) B(0, (lip + y) / 2, z, w, Math.abs(lip - y) + 1, d, m.dark, 1)
  }
  if (g.stock) {
    const end = a.tail,
      at = frame?.stockCut == null ? end - 167 : frame.stockCut * 1000
    const { high, low, half } = rim(at - 1)
    const mid = Math.max(low + 6, high - 19)
    const deep = high - low
    if (deep > 42 || half > 23)
      B(0, (low + high) / 2, at, Math.min(96, 2 * half + 3), deep + 3, 8, m.black, 2.4)
    else C(0, mid, at, Math.max(21, half + 1), 13, m.dark, 'z', 32)
    const start = Math.max(at, end - 181)
    C(0, mid, at + 3, 21, 12, m.dark, 'z', 28)
    if (start > at) {
      C(0, mid, (at + start) / 2, 17.5, start - at + 4, m.dark, 'z', 28)
      C(0, mid, at + 10, 19, 3, m.slate, 'z', 28)
    }
    add('stock', 0, mid, start, 1, Math.min(1, (end - start) / 123), (end - start) / 171)
  }
  if (g.muzzle) {
    const z = -a.nose
    const { high, low } = rim(z + 2)
    const y = (high + low) * 0.5
    C(0, y, z + 3, 14, 14, m.dark, 'z', 20)
    add('muzzle', 0, y, z)
    anchors.muzzle[2] = z - [0, 85, 71, 48, 40][g.muzzle]
  }
  if (g.mag && frame?.band) {
    const band = frame.band
    anchors.mag = [0, -143, (frame.x - band.cx * frame.width) * 1000]
  }
  if (g.optic) add('optic', 0, 105, -12)
  if (g.barrel) {
    const span = Math.max(32, a.nose - a.span)
    const z = -a.nose + span * 0.46
    add('barrel', 0, (rim(z).high + rim(z).low) * 0.5, z, 1, 1, span / 153)
  }
  if (g.frontGrip) {
    const { z, depth } = frame?.gripSeat ?? gripSeat(a, g)
    foot(-z, -depth - 3, 32, 45, false)
    add('frontGrip', 0, -depth, -z)
  }
  if (g.rearGrip) add('rearGrip', 0, rim(64).low + 60, 64)
  if (g.support) {
    const forward = a.family === 'rifle' && a.index === 0
    const z = forward ? a.tail - 0.766 * (a.nose + a.tail) : -a.span + 44
    foot(z, -32, 38, 34, false)
    add('support', 0, -30, z)
  }
  if (g.sideSight) {
    foot(56, 54, 32, 28)
    add('sideSight', 0, 53, 56)
  }
  if (g.device) add('device', 0, rim(-254).high - 4, -254)
  if (g.topRail) add('topRail', 0, rim(-153).high - 3, -153)
  if (g.mount) {
    foot(-12, 44, 36, 72)
    add('mount', 0, 46, -12)
  }
  if (g.guard) {
    const z = Math.max(-a.span + 54, -a.nose + 69)
    const { low, high, half } = rim(z)
    add('guard', 0, (low + high) / 2, z, Math.max(1, half / 35), Math.max(1, (high - low) / 68), 1)
  }
  for (const s of [-1, 1]) {
    const side = s === -1 ? 'left' : 'right'
    for (const key of ['Rail', 'Panel']) {
      const slot = side + key
      if (!g[slot]) continue
      // Compact fore-ends seat the light behind the hand. On longer
      // ones put it forward and reserve the rear for the cover.
      const railEnd = frame?.rig.id === 2 ? 451 : a.span - 23
      const front = Math.min(railEnd * (frame?.stretch ?? 1), a.nose - 57)
      const compact = railEnd < 393
      const rear = key === 'Rail' ? compact : !!g[side + 'Rail'] && !compact
      const z = rear ? -112 : -front
      const { half, low, high } = rim(z)
      add(slot, s * (half - 2), Math.min(15, (high + low) / 2), z)
    }
  }
  if (g.magwell) {
    const z = frame?.band ? (frame.x - frame.band.cx * frame.width) * 1000 : -98
    foot(z, -63, 47, 57, false)
    add('magwell', 0, -66, z)
  }
}

const centers = {
  stock: [0, -24, 98],
  frontGrip: [0, -55, -11],
  rearGrip: [0, -18, 4],
  support: [0, -21, -36],
  device: [0, 17, 0],
  topRail: [0, 10, 0],
  sideSight: [-62, 34, 0],
  leftRail: [-16, 0, 0],
  rightRail: [16, 0, 0],
}
