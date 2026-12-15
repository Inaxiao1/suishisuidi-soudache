// Additional very short-range, side-projected ambient shadow. The mesh AO
// channel carries the wider shadows and covers all angles. This mask anchors
// fine raised paint on broad faces, even where the face has no extra vertices.
import assert from 'node:assert/strict'

const offsets = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
]
export function reliefField(meshes, width, height, scale, face) {
  const field = new Float32Array(width * height)
  for (const { geometry: g } of meshes) {
    const pos = g.attributes.position,
      indices = g.index.array
    const xyz = Float32Array.from(pos.array, (a, i) =>
      i % 3 === 0 ? a * width : i % 3 === 1 ? a * scale : face > 0 ? 1 + a * width : width + 1 - a * width,
    )
    for (let i = 0; i < indices.length; i += 3) {
      const a = 3 * indices[i],
        b = 3 * indices[i + 1],
        c = 3 * indices[i + 2]
      const x0 = xyz[a],
        x1 = xyz[b],
        x2 = xyz[c]
      const y0 = xyz[a + 1],
        y1 = xyz[b + 1],
        y2 = xyz[c + 1]
      const z0 = xyz[a + 2],
        z1 = xyz[b + 2],
        z2 = xyz[c + 2]
      const dx = x1 - x0,
        dy = y1 - y0,
        dz = z1 - z0
      const ex = x2 - x0,
        ey = y2 - y0,
        ez = z2 - z0
      const area = dx * ey - dy * ex
      if (Math.abs(area) < 1e-5) continue
      const minX = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5))
      const maxX = Math.min(width - 1, Math.floor(Math.max(x0, x1, x2) - 0.5))
      const minY = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5))
      const maxY = Math.min(height - 1, Math.floor(Math.max(y0, y1, y2) - 0.5))
      for (let y = minY; y <= maxY; y++) {
        const h = y + 0.5 - y0
        for (let x = minX; x <= maxX; x++) {
          const l = x + 0.5 - x0
          const t = (ey * l - ex * h) / area,
            u = (dx * h - dy * l) / area
          if (t < -0.000001 || u < -0.000001 || t + u > 1.000001) continue
          const j = y * width + x
          field[j] = Math.max(field[j], z0 + dz * t + ez * u)
        }
      }
    }
  }
  return field
}
function occlusion(field, w, h) {
  const output = new Uint8Array(field.length)
  const taps = offsets.map(([a, b]) => [a + w * b, Math.hypot(a, b)])
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
      const z = field[i]
      if (!z) continue
      let value = 0
      const margin = Math.min(x, w - x - 1, y, h - y - 1)
      for (let k = 0; k < 8; k++) {
        const stride = taps[k][0],
          length = taps[k][1]
        let best = 0
        for (let d = 1; d <= margin && d <= 8; d *= 2) {
          const delta = field[i + stride * d] - z
          if (delta < 0.22 * d) continue
          const slope = (delta - 0.2) / (length * d)
          const v = (slope / (slope + 0.62)) * (1 - d / 11)
          if (v > best) best = v
        }
        value += best
      }
      // A non-linear ramp gives shallow relief a distinct shadow without
      // crushing the darkest openings.
      output[i] = Math.max(0, Math.min(15, Math.round((value - 0.18) * 5.44)))
    }
  }
  return output
}
// The most common byte is empty. A zero token uses the low 7 bits for its
// run length, nonzero tokens use 3 length bits and 4 intensity bits.
function pack(pixels, out) {
  for (let i = 0, j; i < pixels.length; i = j) {
    const v = pixels[i],
      end = Math.min(i + (v ? 8 : 128), pixels.length)
    for (j = i + 1; j < end && pixels[j] === v; j++);
    out.push(v ? 128 | ((j - i - 1) << 4) | v : j - i - 1)
  }
}
export function cavity(illustration, width = 1280) {
  const { meshes, size } = illustration
  const scale = size.y / size.x
  const height = Math.ceil(scale * width)
  assert.ok(height <= width)
  const data = []
  let front
  for (const face of [1, -1]) {
    const field = reliefField(meshes, width, height, height / scale, face)
    const pixels = occlusion(field, width, height)
    if (front) {
      // Most of the two projected reliefs agree. XOR makes these runs empty.
      for (let i = 0; i < pixels.length; i++) pixels[i] ^= front[i]
    } else front = pixels
    pack(pixels, data)
  }
  return { width, height, data }
}
