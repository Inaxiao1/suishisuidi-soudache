import { reliefField } from './cavity.mjs'

// The same label is projected onto both sides. Find a clear patch close to
// the artist's mark when a new bevel crosses the original ink rectangle.
export function registerStamp(picture) {
  const { meshes, registration: mark, size } = picture
  const ratio = size.y / size.x,
    width = 1280,
    height = Math.ceil(width * ratio)
  const sides = [1, -1].map((s) => reliefField(meshes, width, height, height / ratio, s))
  const [, cx, cy, w, h] = mark
  const x0 = Math.round(cx * width),
    y0 = Math.round(cy * height)
  function clean(x, y, r, t) {
    if (x <= r || y <= t || x + r >= width || y + t >= height) return false
    for (const field of sides) {
      for (let j = y - t + 1; j <= y + t; j++) {
        for (let i = x - r + 1; i <= x + r; i++) {
          const k = j * width + i,
            a = field[k]
          if (!a || Math.abs(a - field[k - 1]) > 1.2 || Math.abs(a - field[k - width]) > 1.2) return false
        }
      }
    }
    return true
  }
  if (clean(x0, y0, Math.ceil(w * width * 0.46), Math.ceil(h * height * 0.4))) return picture
  for (const scale of [1, 0.86, 0.7, 0.55, 0.41, 0.32]) {
    const r = Math.ceil(w * width * scale * 0.46) + 1,
      t = Math.ceil(h * height * scale * 0.4) + 1
    for (let n = 0; n < 168; n += 4) {
      for (let a = -n; a <= n; a += 4) {
        for (const [dx, dy] of [
          [a, n],
          [a, -n],
          [n, a],
          [-n, a],
        ]) {
          const x = x0 + dx,
            y = y0 + dy
          if (clean(x, y, r, t)) {
            mark.splice(1, 4, x / width, y / height, w * scale, h * scale)
            return picture
          }
        }
      }
    }
  }
  throw new Error('No clear ink surface on this gallery prop')
}
