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
    a.wing = ['', 'bridge', 'veil', 'fin'][g.stock]
    a.tail = Math.max(344, a.tail) + g.stock * 13
  }
  if (Number.isInteger(g.optic)) {
    a.crown = ['plain', 'plain', 'crown', 'arc', 'crest', 'plain', 'crest'][g.optic]
    a.zoomArt = g.optic
  }
  if (g.guard) {
    a.motif = ['', 'scale', 'line', 'lattice'][g.guard]
    a.repeat = 4 + g.guard * 2
  }
  if (g.barrel) a.nose += g.barrel * 24
  return a
}
// Share the mounting point with the animated hand. The short M4 rail
// needs space between the vertical grip and the folded bipod.
export function gripStation(art, gear) {
  return gear?.support && art.family === 'rifle' && art.index === 0 ? 233 : 266
}

export function ornaments(m, a, p, g, border, well = -98) {
  if (!g) return
  const { rect, ring, stud } = p
  const { dark, black, slate, steel, chrome, ochre, oxide, bronze, enamel } = m
  const tint = (t) => [dark, steel, bronze, enamel, ochre, chrome, oxide][t] || dark
  const relief = (x, y, z, w, h, d, t) => {
    rect(x, y, z, w, h, d, black, 2)
    rect(x, y + 2, z, w + 3, h * 0.72, d - 5, tint(t), 1.6)
    for (let i = 0; i < 2 + t; i++)
      rect(x, y + 1, z + (d * (i - (t + 1) * 0.5)) / (t + 3), w + 5, h * 0.45, 3, dark, 0.7)
  }
  // Restrict the backing paint to a small strip across the gap. A narrow
  // frame may expose the inside of a motif when the studio camera turns.
  const join = (z, edge, above, w, d) => {
    if (!border) return
    const row = border(z)
    const ink = above ? row.high - 5 : row.low + 5
    const room = above ? edge - ink : ink - edge
    if (room > 0) {
      rect(0, (ink + edge) * 0.5, z, w, room + 2, d, dark, 1.75)
      if (room > 7) rect(0, edge + (above ? -3 : 3), z, w + 4, 4, d + 2, slate, 1)
    }
  }
  if (g.muzzle) {
    const t = g.muzzle,
      n = 20 + t * 16
    ring(-a.nose - n * 0.38, 26 + t, n, dark)
    for (let j = 0; j <= t; j++) ring(-a.nose - n * 0.76 + j * 6, 28 + t, 3, j === 0 ? tint(t) : steel)
    ring(-a.nose - n * 0.87, 25 + t, 5, black)
  }
  if (g.barrel) {
    const span = a.nose - a.span
    for (let i = 0; i < g.barrel + 1; i++)
      ring(Math.max(-a.nose + 3, -a.span - span * 0.23 - i * 6), 29, 4, i ? tint(g.barrel) : black)
  }
  if (g.stock) relief(0, -16, a.tail - 30, 54, 54, 28, g.stock)
  if (g.frontGrip) {
    const z = -gripStation(a, g)
    join(z, -34, false, 36, 50)
    const t = g.frontGrip
    rect(0, -42, z, 46, 26, 72, black, 4)
    const panel = rect(0, -71 - t * 5, z + 10, 38, 72 + t * 12, 42, slate, 5)
    panel.rotation.x = 0.2 * t
    for (let j = 0; j < 5; j++)
      rect(0, -59 - j * 10, z + 15 - j * t * 2, 41, 4, 43, j === 0 ? tint(t) : dark, 1).rotation.x = 0.2 * t
  }
  if (g.rearGrip) {
    const y = border ? border(64).low + 12 : -110
    relief(0, y, 64, 49, 44, 34, g.rearGrip)
  }
  if (g.magwell) {
    join(well, -59, false, 47, 66)
    relief(0, -66, well, 65, 24, 95, g.magwell)
  }
  if (g.support)
    for (const side of [-1, 1]) {
      // The folded legs must clear the palm on the short quad-rail jacket.
      // Follow the last rail teeth when an appearance changes the gallery span.
      const forward = a.family === 'rifle' && a.index === 0
      const t = g.support,
        z = forward ? a.tail - 0.766 * (a.nose + a.tail) : -a.span + 44
      const leg = forward ? z - 37 - t * 7 : z
      if (side === 1) join(z, -28, false, 41, 33)
      rect(side * 24, -39, z, 18, 40, 40, slate, 3)
      rect(side * 27, -58, leg, 15, 19, 88 + t * 14, black, 3)
      rect(side * 32, -65, leg - 8, 12, 15, 74 + t * 14, tint(t), 3)
      stud(side * 35, -58, z + (forward ? -9 : 22))
    }
  if (g.topRail) relief(0, border ? border(-142).high + 5 : 60, -142, 51, 17, 53 + 17 * g.topRail, g.topRail)
  if (g.mount) {
    join(-8, 61, true, 49, 87)
    relief(0, 66, -8, 87, 20, 118 + g.mount * 10, g.mount)
  }
  if (g.optic === 2) {
    const t = g.optic
    for (const side of [-1, 1]) {
      rect(46 * side, 101, -13, 7, 31, 34 + t * 6, black, 2)
      rect(50 * side, 104, -13, 4, 14, 26 + t * 6, tint(t), 1)
      stud(side * 53, 104, -10)
    }
    rect(0, 139, -14, 66, 14, 23 + t * 5, tint(t), 2)
  }
  if (g.sideSight) {
    if (border) {
      join(26, 54, true, 39, 34)
      rect(-32, 53, 26, 43, 12, 35, dark, 2)
    }
    relief(-59, 74, 26, 32, 34 + g.sideSight * 7, 44, g.sideSight)
  }
  if (g.device) {
    const t = g.device
    const rise = border ? Math.min(8, border(-254).high - 48) : 0
    join(-254, 50 + rise, true, 35, 51)
    relief(0, 63 + rise, -254, 55, 36, 65 + t * 18, t)
    rect(0, 82 + rise, -268, 34, 8, 25 + t * 7, slate, 2)
    rect(0, 86 + rise, -268, 22, 3, 11 + t * 5, tint(t), 1)
  }
  for (const s of [-1, 1]) {
    const rail = s < 0 ? g.leftRail : g.rightRail,
      panel = s < 0 ? g.leftPanel : g.rightPanel
    if (rail) relief(s * (border ? border(-231).half + 3 : 39), 15, -231, 13, 26, 72 + rail * 19, rail)
    if (panel) {
      const z = -366,
        x = border ? border(z).half + 1 : 41
      rect(s * x, 5, z, 9, 44, 65, black, 2)
      for (let j = 0; j < panel + 3; j++)
        rect(s * (x + 5), 6, z + 24 - (j * 48) / (panel + 2), 4, 31, 6, tint(panel), 1).rotation.x = -0.23
    }
  }
  if (g.guard) relief(0, border ? border(-a.span + 24).low - 3 : -29, -a.span + 24, 78, 16, 42, g.guard)
}
