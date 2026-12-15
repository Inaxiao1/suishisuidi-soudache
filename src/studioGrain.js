import * as T from 'three'

// Shared linear RGBA field. Independently filterable large mottling, fine
// pebbling, satin grain, and short broken scratches. Generated just once.
let texture
export function studioGrain() {
  if (texture) return texture
  let seed = 917113
  const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) / 16777216
  const n = 512
  const data = new Uint8ClampedArray(n * n * 4)
  const alpha = (x, y, v) => {
    const idx = 4 * ((x & 511) + ((y & 511) << 9)) + 3
    if (v > data[idx]) data[idx] = v
  }
  const smooth = (t) => t * t * (3 - 2 * t)
  function field(nx, ny) {
    const values = Float32Array.from({ length: nx * ny }, noise)
    return (x, y) => {
      x *= nx / n
      y *= ny / n
      const l = x | 0,
        t = y | 0,
        r = (l + 1) % nx,
        b = (t + 1) % ny
      const u = smooth(x - l),
        v = smooth(y - t)
      return (
        (values[t * nx + l] * (1 - u) + values[t * nx + r] * u) * (1 - v) +
        (values[b * nx + l] * (1 - u) + values[b * nx + r] * u) * v
      )
    }
  }
  const large = field(6, 6),
    mid = field(17, 17),
    soft = field(40, 40)
  const small = field(167, 177),
    fibre = field(13, 298),
    line = field(40, 512)
  for (let j = 0, i = 0; j < n; j++)
    for (let x = 0; x < n; x++, i += 4) {
      const r = noise()
      data[i] = 255 * (0.43 * large(x, j) + 0.27 * mid(x, j) + 0.2 * soft(x, j) + 0.1 * small(x, j))
      data[i + 1] = 255 * (0.62 * small(x, j) + 0.38 * r)
      data[i + 2] = 255 * (0.38 * fibre(x, j) + 0.45 * line(x, j) + 0.17 * r)
    }
  for (let i = 0; i < 1640; i++) {
    const x = noise() * n,
      y = noise() * n,
      theta = (noise() - 0.5) * 4.4
    const len = 1.5 + noise() ** 4 * 29,
      dx = Math.cos(theta),
      dy = Math.sin(theta)
    const strength = (noise() ** 2 * 0.64 + 0.16) * 255
    for (let t = 0; t < len; t += 0.75) {
      if (noise() < 0.14) continue
      const weight = Math.sin((Math.PI * t) / len) ** 0.4
      const u = Math.floor(x + t * dx),
        v = Math.floor(y + t * dy)
      alpha(u, v, weight * strength * (0.6 + 0.4 * noise()))
      if (i % 6 === 0) alpha(u - 1, v, weight * strength * 0.4)
    }
  }
  texture = new T.DataTexture(new Uint8Array(data.buffer), n, n, T.RGBAFormat)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}
