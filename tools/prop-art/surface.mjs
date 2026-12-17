import { ink as C, ellipse } from './relief.mjs'

// Transform only the vertices of this motif. Working before packing keeps
// all repetitions in the same draw call and the original animation region.
export function warp(p, transform, draw) {
  const offsets = new Map()
  for (const layer of p.layers.values()) offsets.set(layer, layer.positions.length)
  draw()
  for (const layer of p.layers.values()) {
    const v = layer.positions
    for (let i = offsets.get(layer) ?? 0; i < v.length; i += 3) {
      const [x, y, z] = transform(v[i], -v[i + 1], v[i + 2])
      v[i] = x
      v[i + 1] = -y
      v[i + 2] = z
    }
  }
}
export function roll(p, angle, draw, cy = 0) {
  const s = Math.sin(angle),
    c = Math.cos(angle)
  warp(p, (x, y, z) => [x, cy + (y - cy) * c - z * s, (y - cy) * s + z * c], draw)
}
// Turn an end view into a short extrusion along the page.
export function section(p, x, draw) {
  warp(p, (u, v, w) => [x + w, v, -u], draw)
}
// Round heads with a rolled lip and optional recessed centre. The side
// and the front have different normals even at very oblique angles.
export function stud(p, x, y, plane, r, sides = [-1, 1], domed = false) {
  for (const side of sides) {
    p.relief(C.shade, ellipse(x, y, r * 1.1, r * 1.1, 16), plane, 0.63, 0, 0.14, [], [side])
    warp(
      p,
      (u, v, w) => [x - side * w, y + v, side * (plane + u)],
      () => {
        p.sweep(
          C.steel,
          0,
          domed
            ? [
                [0.1, r * 0.9],
                [0.75, r],
                [1.4, r * 0.94],
                [2.1, r * 0.7],
                [2.5, r * 0.34],
              ]
            : [
                [0, r * 0.86],
                [1, r],
                [1.65, r * 0.94],
                [1.85, r * 0.8],
                [1.85, r * 0.47],
                [1.25, r * 0.39],
              ],
          16,
        )
        if (!domed) p.bead(C.shade, 1.24, 0, 0.12, r * 0.39, 8, 0.04)
      },
    )
  }
}
// Recessed dark end instead of an illuminated flat disc.
export function rim(p, x, y, length, radius) {
  p.sweep(
    C.dark,
    y,
    [
      [x, radius - 0.9],
      [x + 1, radius],
      [x + length - 0.7, radius],
      [x + length, radius - 0.7],
      [x + length, radius * 0.67],
      [x + length - 1, radius * 0.6],
      [x + 0.45, radius * 0.6],
    ],
    32,
  )
  p.bead(C.shade, x + 0.5, y, 0.5, radius * 0.62, 24, 0.1)
}
