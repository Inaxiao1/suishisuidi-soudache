// Visual motifs shared by several of the painted elevations. Nothing in this
// file knows what an item does, what it equips, or its simulation dimensions.
import { ink as I, rect, ellipse } from './relief.mjs'

// Three-tone fluting with the darkest area recessed optically.
export function flutes(p, x, y, n, s, w, h, z, lean = 0, dy = 0, fade = false) {
  for (let i = 0; i < n; i++) {
    const l = x + i * s,
      t = y + i * dy,
      hh = fade ? h * (1 - i * 0.024) : h
    p.relief(I.shade, rect(l, t, w, hh, Math.min(w, hh) * 0.27, lean), z, 1.08, 0, 0)
    if (h > 6)
      p.relief(
        I.dark,
        [
          [l + lean * (1 - 1.8 / hh) + 0.7, t + hh - 1.8],
          [l + lean * (1 - 1.8 / hh) + w - 1.2, t + hh - 1.8],
          [l + w + lean - 1, t + hh - 0.45],
          [l + lean + 0.6, t + hh - 0.45],
        ],
        z + 0.88,
        0.56,
        0,
        0,
      )
  }
}
export function facets(p, x, y, n, s, h, w, d, k = I.dark, lean = 0) {
  for (let i = 0; i < n; i++)
    p.panel(
      k,
      [
        [x + s * i, y + 1],
        [x + s * i + 1.6, y],
        [x + s * i + w - 1.6, y],
        [x + s * i + w, y + 1],
        [x + s * i + w + lean, y + h],
        [x + s * i + lean, y + h],
      ],
      d,
      0.54,
      0,
    )
}
export function drawBand(p, x0, x1, y, d, n = 15) {
  p.box(I.dark, x0, y + 3, x1 - x0, 6, d, 1.7, 0.86)
  const s = (x1 - x0) / n
  for (let i = 0; i < n; i++)
    p.box(i % 5 === 1 ? I.base : I.steel, x0 + s * i + 0.4, y, s * 0.67, 5.1, d + 2.5, 0, 0.48)
}
export function smallCrests(p, x, y, w = 42, h = 30, d = 26, reverse = false) {
  const j = reverse ? -1 : 1
  p.box(I.shade, x - w * 0.5, y - 5, w, 8, d + 4, 1.4, 1.2)
  p.panel(
    I.dark,
    [
      [x - w * 0.42, y],
      [x - w * 0.26, y - h + 4, 3],
      [x - w * 0.14, y - h],
      [x + w * 0.2, y - h],
      [x + w * 0.36, y - 9],
      [x + w * 0.49, y],
    ],
    d,
    1.4,
    1,
  )
  p.inset(I.steel, x - 8, y - h + 7, 16, h - 10, d * 0.5, 1, 2, j * 2.5)
  p.dot(x + j * 3, y - h * 0.45, d * 0.5 + 1.32, 4.1, I.dark)
}
export function edgePatch(p, points, z, fill = I.dark, r = 4, thick = 2.8) {
  p.relief(fill, points, z, thick, r, Math.min(0.8, 0.22 * thick))
}
export function shadows(p, x, y, w, h, z, side = 1) {
  const r = Math.min(h * 0.32, 5.5)
  const signs = [side]
  p.relief(I.shade, rect(x, y, w, h, r), z, 1.1, 0, 0.3, [], signs)
  p.inset(I.steel, x + 2, y + h * 0.53, w * 0.86, h * 0.34, z + 0.87, 1.3, 0.94, 0, signs)
  p.inset(I.dark, x + 0.1 * w, y + h * 0.11, w * 0.81, h * 0.28, z + 0.87, 0.35, 0.55, 0, signs)
}
export function punch(p, x, y, z, r = 6) {
  p.dot(x, y, z, r, I.dark)
}
export function notch(p, x, y, w, h, d, c = I.rubber) {
  const margin = Math.min(w * 0.11, 5)
  p.panel(
    c,
    [
      [x, y],
      [x + w, y],
      [x + w + 5, y + h],
      [x - 4, y + h],
    ],
    d,
    1.6,
    2.5,
    [rect(x + margin, y + 4, w - 2 * margin, h - 9, 4)],
  )
}
// A low curved ribbon is used to close a painted negative space.
export function arc(p, x, y, w, h, t = 6, d = 22, angle = 0, k = I.dark) {
  p.panel(
    k,
    [
      [x, y],
      [x + t, y],
      [x + t + angle, y + h - t, 11],
      [x + w - 10, y + h - t, 7],
      [x + w - t, y + h * 0.4],
      [x + w - t, y],
      [x + w, y],
      [x + w, y + h * 0.7],
      [x + w - 6, y + h, 10],
      [x + angle, y + h, 15],
    ],
    d,
    1.15,
    1.7,
  )
  p.panel(
    I.shade,
    [
      [x + w * 0.42, y],
      [x + w * 0.52, y],
      [x + w * 0.45, y + h * 0.47],
      [x + w * 0.54, y + h * 0.69],
      [x + w * 0.46, y + h * 0.64],
      [x + w * 0.38, y + h * 0.43],
    ],
    d * 0.51,
    0.72,
    1.5,
  )
}
// Each shape is a closed illustration including its end faces.
export function vanishing(p, x, end, y, rad = 11, token = 0) {
  const a = token % 3
  const edge = end - [56, 41, 62][a]
  const start = Math.min(x, edge - 9)
  p.sweep(
    I.dark,
    y,
    [
      [start, rad + 1.4],
      [start + 6, rad + 1.4],
      [start + 9, rad],
      [edge, rad * 0.88],
      [edge + 4, rad * 0.96],
    ],
    16,
  )
  p.bead(I.steel, edge - 8, y, 10, rad * 1.21, 16, 1)
  p.sweep(
    I.shade,
    y,
    [
      [edge, rad * 1.04],
      [edge + 4, rad * 1.2],
      [edge + 9, rad * 1.2],
      [edge + 11, rad * 1.39],
      [end - 3, rad * 1.39],
      [end, rad * 1.26],
    ],
    16,
  )
  p.bead(I.steel, edge + 1, y, 5, rad * 1.26, 16, 0.8)
  if (a === 2) p.bead(I.dark, end - 12, y, 8, rad * 1.47, 16, 1)
  const n = a === 2 ? 4 : 3
  p.lines(
    I.black,
    edge + 13,
    y - rad * 0.38,
    n,
    (end - edge - 17) / n,
    ((end - edge - 20) * 0.63) / n,
    rad * 0.82,
    rad * 1.33,
    -1.2,
  )
}
// Soft curves and interrupted grain on a single flat pad.
export function pad(p, x, y, w, h, d, lean = 0, color = I.black) {
  const points = [
    [x + 5, y],
    [x + w - 2, y + 2],
    [x + w + lean, y + h * 0.92],
    [x + w + lean - 3, y + h],
    [x + lean + 3, y + h],
    [x + lean, y + h - 6],
    [x + lean * 0.4, y + h * 0.52],
    [x, y + 6],
  ]
  p.panel(color, points, d, Math.min(2.2, w * 0.12), 3)
  const n = Math.max(3, Math.floor(h / 13))
  for (let i = 0; i < n; i++) {
    const t = (i + 0.8) / (n + 0.7)
    p.lines(I.rubber, x + 3 + lean * t, y + t * h, 1, 0, w - 6, 2.4, d * 0.5, 0, 0, 1.12)
  }
}
export function brush(p, x, y, w, h, z, steps = 5, skew = 0) {
  for (let i = 0; i < steps; i++) {
    const t = i / steps
    p.lines(I.shade, x + skew * t, y + t * h, 1, 0, w, Math.max(0.91, (h / steps) * 0.22), z, 0, 0, 1.15)
  }
}
export function surface(p, x, y, plane, w = 45, h = 20) {
  p.inset(I.shade, x, y, w, h, plane, 3, 1.5)
  p.inset(I.steel, x + 1.6, y + 1.5, w - 3.2, h - 3.1, plane + 1.15, 1.6, 1.6)
  p.inset(I.dark, x + 4, y + 3.4, w * 0.45, 2.2, plane + 2.4, 0.5, 0.42)
  p.lines(I.dark, x + w - 12, y + 4, 3, 3, 1.3, h - 8, plane + 2.4, 0, 0, 0.5)
}
export function disc(p, x, y, z, r = 9) {
  p.relief(I.black, ellipse(x, y, r, r, 12), z, 1.6, 0, 0.35)
  p.relief(I.steel, ellipse(x, y, 0.79 * r, 0.79 * r, 12), z + 1.23, 1.6, 0, 0.48)
  p.relief(I.shade, ellipse(x, y, 0.49 * r, 0.49 * r, 8), z + 2.5, 1.75, 0, 0.25)
  p.inset(I.steel, x - r * 0.31, y - 0.63, r * 0.62, 1.26, z + 3.9, 0, 0.51)
}
