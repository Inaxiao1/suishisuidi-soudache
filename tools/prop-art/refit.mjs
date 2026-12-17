import { ink as C, rect, ellipse } from './relief.mjs'

// Side-view corrections in picture coordinates. Fade across the two ferrules,
// leaving the stock, animation region, receiver stamp and sights in place.
// [start, end, upper silhouette, palm side, breadth, blend]
const spans = {
  2: [544, 862, 1.29, 1.26, 1.21, 46],
  3: [612, 866, 1.14, 1.11, 1.13, 48],
  4: [592, 843, 1.13, 1.19, 1.12, 42],
  5: [606, 814, 1, 1.13, 1.09, 41],
  6: [632, 842, 1, 1.11, 1.1, 47],
  7: [482, 926, 1.04, 1.035, 1.1, 76],
  8: [443, 678, 1.18, 1.26, 1.15, 36],
  9: [452, 714, 1.16, 1.25, 1.14, 46],
  10: [480, 745, 1.13, 1.21, 1.08, 36],
  11: [517, 791, 1.12, 1.17, 1.16, 44],
  12: [522, 771, 1.15, 1.25, 1.12, 40],
  13: [468, 694, 1.32, 1.45, 1.24, 38],
  14: [451, 789, 1.09, 1.2, 1.065, 39],
  15: [461, 729, 1.22, 1.31, 1.15, 35],
  16: [515, 781, 1.05, 1.32, 1.18, 35],
  17: [479, 803, 1.03, 1.24, 1.16, 42],
  18: [482, 865, 1.18, 1.18, 1.15, 43],
  19: [487, 809, 1.06, 1.28, 1.19, 35],
  20: [545, 784, 1.13, 1.18, 1.14, 39],
  21: [536, 803, 1.18, 1.28, 1.2, 45],
  22: [499, 793, 1.18, 1.23, 1.13, 45],
  23: [525, 752, 1.25, 1.2, 1.17, 38],
  28: [369, 1025, 1.02, 1.08, 1.11, 80],
  29: [366, 1025, 1.02, 1.11, 1.12, 74],
  30: [395, 1025, 1.02, 1.09, 1.13, 71],
  31: [583, 1040, 1.03, 1.06, 1.07, 75],
}
const smooth = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v))
function neck(p, [a, b, top, under, width, feather]) {
  for (const { positions: v, region } of p.layers.values()) {
    if (region) continue
    for (let i = 0; i < v.length; i += 3) {
      const x = v[i],
        y = v[i + 1]
      const w =
        smooth(Math.min(x - a, b - x) / feather) *
        smooth((p.id >= 28 ? 280 - Math.abs(y) : 98 - Math.abs(y)) / 46)
      if (!w) continue
      v[i + 1] *= 1 + ((y > 0 ? top : under) - 1) * w
      v[i + 2] *= 1 + (width - 1) * w
    }
  }
}

// Profiled mouldings with a milled centre and polished end bands. They run
// through both cheeks so their relief is visible during inspection.
export function furniture(p, x, end, top, bottom, r, kind, count) {
  const wood = kind === 'wood' || kind === 'walnut'
  const shade = wood ? C.bark : kind === 'rib' ? C.black : C.tint
  const span = end - x
  const lip = Math.min(5, span * 0.03)
  p.loft(
    shade,
    [
      [x, top + 6, bottom - 6, r * 0.81],
      [x + lip, top + 1, bottom - 1, r * 0.95],
      [x + lip * 2, top, bottom, r],
      [x + span * 0.48, top, bottom + 1, r * 1.02],
      [end - lip * 2, top + 1, bottom - 1, r * 0.98],
      [end - lip, top + 2, bottom - 2, r * 0.93],
      [end, top + 5, bottom - 5, r * 0.76],
    ],
    32,
    wood ? 0.72 : 0.47,
  )
  const mid = (top + bottom) / 2
  if (kind === 'rib' || kind === 'walnut') {
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count,
        u = x + 10 + t * (span - 20),
        h = ((span - 21) / count) * 0.56
      p.box(wood ? C.oak : C.rubber, u - h / 2, top + 4, h, bottom - top - 7, r * 2.14, 2, 1)
    }
  } else {
    const height = bottom - top
    const groove = kind === 'wood' ? 0.17 : 0.38
    for (let i = 0; i < count; i++) {
      const step = (span - 24) / count
      const a = x + 12 + (i + 0.12) * step
      const length = step * 0.73
      p.inset(
        C.shade,
        a - 1,
        mid - height * groove * 0.5 - 1,
        length + 2,
        height * groove + 2,
        r * 0.98,
        3,
        1.85,
        -2,
      )
      p.inset(
        wood ? C.oak : C.black,
        a,
        mid - height * groove * 0.5,
        length,
        height * groove,
        r * 1.02,
        2,
        1.3,
        -2,
      )
    }
  }
  for (const u of [x + 2, end - 7]) {
    p.box(C.dark, u, top + 1, 5, bottom - top - 2, 2 * r, 1.5, 0.9)
    p.dot(u + 2.5, mid, r, 1.9, C.steel)
  }
}
export function refit(p) {
  const id = p.id
  if (!spans[id]) return
  neck(p, spans[id])
  // Correct the characteristic taper on the wood and pump-action groups.
  if (id === 13) furniture(p, 482, 653, -24, 22, 25, 'wood', 4)
  if (id === 16) furniture(p, 563, 762, -7, 31, 27, 'walnut', 15)
  if (id === 17) furniture(p, 504, 749, -6, 28, 28, 'rib', 18)
  if (id === 19) furniture(p, 536, 763, -8, 36, 27, 'rib', 16)
  if (id === 21) furniture(p, 552, 735, -22, 27, 29, 'vent', 7)
  if (id === 23) furniture(p, 544, 672, -24, 24, 26, 'vent', 5)
  if (id === 2 || id === 12) {
    const x = id === 2 ? 586 : 528,
      end = id === 2 ? 846 : 740
    // Fill the old shoulder step, registering the comb with the rear rail.
    p.box(C.dark, x, -42, end - x, 12, 16, 1, 0.7)
    for (let u = x + 3; u < end - 6; u += 10.8) p.box(C.steel, u, -46, 6, 7, 23, 1, 0.68)
  }
  if (id === 8 || id === 9 || id === 15) {
    const x = id === 8 ? 482 : 493
    p.box(C.shade, x, -2, 117, 9, 53, 3, 1)
    for (let n = 0; n < 7; n++) p.inset(C.black, x + 6 + n * 15, -0.25, 11, 5, 26, 1, 1.4)
  }
  if (id === 5 || id === 6) p.box(C.dark, 583, -63, 190, 13, 19, 2, 0.85)
  if (id === 10) p.box(C.shade, 485, -40, 152, 21, 32, 3, 1)
  if (id === 10) furniture(p, 542, 706, -27, 18, 26, 'vent', 6)
  if (id === 14) p.box(C.oak, 593, -10, 112, 23, 49, 4, 1)
  if (id >= 28) {
    const x = [700, 718, 678, 725][id - 28],
      h = [62, 44, 39, 43][id - 28]
    // Slide flats, shallow witness bevel and separate front grip cuts.
    for (let k = 0; k < 7; k++) {
      const u = x + k * 12
      p.inset(C.dark, u, -h * 0.61, 6, h, [69, 64, 72, 72][id - 28], 2, 3.2, -6)
    }
    p.box(C.shade, 695, 8, 169, 18, 140, 3, 1.4)
    if (id === 31) p.box(C.dark, 488, -69, 445, 100, 141, 6, 3)
  }
}
