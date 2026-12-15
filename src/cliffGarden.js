import { randomSequence } from './render.js'

const scale = 4
// Place each root on the same sample used for its height. A few centimetres
// of horizontal error can mean several metres of drop at a cliff edge.
const snap = (value) => Math.round(value * scale) / scale

// Rasterise the actual triangles once at authoring precision. Topsoil and
// roots therefore follow the irregular surface, including the upper basin.
export function crownHeights(geo) {
  const side = 256,
    ox = -291,
    oz = -76
  const heights = new Float32Array(side * side)
  const p = geo.attributes.position.array,
    index = geo.index.array
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3,
      b = index[i + 1] * 3,
      c = index[i + 2] * 3
    const u = (p[a] - ox) * scale,
      v = (p[a + 2] - oz) * scale
    const q = (p[b] - p[a]) * scale,
      r = (p[b + 2] - p[a + 2]) * scale
    const s = (p[c] - p[a]) * scale,
      t = (p[c + 2] - p[a + 2]) * scale
    const inv = 1 / (q * t - r * s)
    if (!Number.isFinite(inv) || inv > 0) continue
    const low = Math.max(0, Math.ceil(u + Math.min(0, q, s))),
      high = Math.min(side - 1, Math.floor(u + Math.max(0, q, s)))
    for (
      let z = Math.max(0, Math.ceil(v + Math.min(0, r, t))),
        k = Math.min(side - 1, Math.floor(v + Math.max(0, r, t)));
      z <= k;
      z++
    ) {
      for (let x = low; x <= high; x++) {
        const f = ((x - u) * t - (z - v) * s) * inv,
          g = ((z - v) * q - (x - u) * r) * inv
        if (f < 0 || g < 0 || f + g > 1) continue
        const h = p[a + 1] + f * (p[b + 1] - p[a + 1]) + g * (p[c + 1] - p[a + 1])
        const n = x + z * side
        heights[n] = Math.max(h, heights[n])
      }
    }
  }
  return (x, z) => {
    const i = Math.round((x - ox) * scale),
      j = Math.round((z - oz) * scale)
    return i >= 0 && i < side && j >= 0 && j < side ? heights[i + j * side] : 0
  }
}

export function cliffGarden(geo, { scan, bush, vine }) {
  const surface = crownHeights(geo)
  const random = randomSequence(4218304)
  const treeSites = [
    [-264.16, -51.04, 6.81],
    [-277.7, -51, 5.72],
    [-275.29, -62.288, 7.48],
    [-262.7, -62.84, 5.37],
    [-257.926, -56.334, 4.219],
    [-266.74, -35.608, 7.881],
    [-262.55, -25.912, 6.93],
    [-275.38, -23.606, 4.218],
    [-269.48, -20.876, 6.819],
    [-269, -16.8, 4.02],
    [-274.654, -32.976, 5.893],
    [-273.91, -55.196, 4.1],
  ]
  const occupied = []
  for (let i = 0; i < treeSites.length; i++) {
    const [u, v, h] = treeSites[i],
      x = snap(u),
      z = snap(v),
      y = surface(x, z)
    if (y < 4) continue
    occupied.push([x, z])
    scan(
      i % 3 === 1 ? 'island_tree_02' : 'island_tree_01',
      x,
      y - 0.7,
      z,
      h * 0.939,
      h,
      h * 0.813,
      random() * 6.28,
      -1,
      222,
    )
  }
  // Keep sight lines out of the wooden passage while growing denser
  // groups at the damp lip and the two ends of the spring.
  const limit = occupied.length + 124
  for (let j = 0; j < 1018; j++) {
    const x = snap(-282.5 + random() * 36.42),
      z = snap(-73.5 + random() * 60.21)
    const y = surface(x, z)
    if (y < 3.276 || (Math.abs(z + 42.36) < 4.971 && x > -268.65 && x < -249.1)) continue
    const edge = surface(x + 0.66, z)
    const rain = Math.sin(0.589 * x + 0.794 * z) + 0.98 * Math.cos(x * 0.471 - z * 0.619) - 0.41 * (y > 16)
    if ((rain < 0.441 && edge >= y - 0.5) || Math.abs(y - surface(x - 0.37, z - 0.25)) > 1.231) continue
    if (occupied.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 1.5 ** 2)) continue
    occupied.push([x, z])
    const w = 0.632 + random() ** 1.59 * 2.135
    if (j % 3 === 1)
      scan('shrub_02', x, y - 0.21 * w, z, w, w * 0.92, w, random() * 6.28, Math.floor(random() * 3), 127)
    else if (j % 3 === 0) bush(x, y - 0.26, z, w, w * 0.686, 0)
    else
      scan(
        'namaqualand_boulder_04',
        x,
        y - 0.418 * w,
        z,
        w * 1.68,
        w * 0.917,
        w * 1.34,
        random() * 6.283,
        -1,
        151,
      )
    if (y - edge > 0.932 && random() > 0.29 && z < -24 && z > -64) {
      vine(x + 0.471, y + 0.114, z, w * 1.13, 1.371 + random() * 2.693, 1.571)
      if (w > 1) vine(x + 0.488, y - 0.072, z + 0.481, w * 1.2, w * 1.617, 1.83)
    }
    if (occupied.length >= limit) break
  }
  // Broad roots on shaded ledges, outside the playable passage.
  for (const [x, z, y, len] of [
    [-250.1, -46.96, 12.782, 3.266],
    [-249.38, -48.422, 12.368, 3.313],
    [-248.73, -49.156, 10.376, 2.083],
    [-249.237, -34.06, 12.029, 4.166],
    [-248.41, -32.41, 10.479, 2.738],
    [-248.9, -33.28, 8.543, 1.524],
    [-255.36, -52.88, 6.617, 1.921],
    [-257.57, -46.18, 5.782, 2.621],
    [-257.36, -35.791, 5.07, 1.274],
    [-253.247, -29.021, 6.837, 1.672],
  ])
    for (let i = 0; i < 3; i++)
      vine(
        x - 0.267 * i,
        y - 0.144 * i,
        z + 0.293 * i,
        1.082 + random(),
        len * (0.671 + 0.464 * random()),
        1.357 + 0.4 * random(),
      )
}
