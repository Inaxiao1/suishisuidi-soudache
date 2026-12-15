// An appearance check for *our own* generated game art. Project exactly the
// same width and centre for every virtual camera. Rasterize each triangle at
// pixel centres, ignoring material, AO, lighting and triangle winding.
export function silhouette(model, width = 320) {
  const height = width,
    mask = new Uint8Array(width * height)
  for (const layer of model.layers) {
    const { points, indices } = layer
    const x = [],
      y = []
    for (let i = 0; i < points.length; i += 4) {
      x.push((points[i] / 65535) * width)
      y.push((points[i + 1] / 65535 - 0.5) * model.h * width + height * 0.5)
    }
    for (let k = 0; k < indices.length; k += 3) {
      const a = indices[k],
        b = indices[k + 1],
        c = indices[k + 2]
      const low = Math.max(0, Math.ceil(Math.min(y[a], y[b], y[c]) - 0.5))
      const high = Math.min(height, Math.ceil(Math.max(y[a], y[b], y[c]) - 0.5))
      if (high <= low) continue
      for (let j = low; j < high; j++) {
        const m = j + 0.5
        let l = Infinity,
          r = -Infinity
        for (let h = 0; h < 3; h++) {
          const u = indices[k + h],
            v = indices[k + ((h + 1) % 3)]
          const before = y[u] <= m,
            after = y[v] <= m
          if (before === after) continue
          const s = x[u] + ((x[v] - x[u]) * (m - y[u])) / (y[v] - y[u])
          l = Math.min(l, s)
          r = Math.max(r, s)
        }
        if (l < r)
          mask.fill(
            1,
            j * width + Math.max(0, Math.ceil(l - 0.5)),
            j * width + Math.min(width, Math.ceil(r - 0.5)),
          )
      }
    }
  }
  let n = 0
  const bits = new Uint32Array(Math.ceil(mask.length / 32))
  for (let i = 0; i < mask.length; i++)
    if (mask[i]) {
      bits[i >> 5] |= 1 << (i & 31)
      n++
    }
  return { bits, n, mask }
}
export function similarity(a, b) {
  let common = 0
  for (let i = 0; i < a.bits.length; i++) {
    let v = a.bits[i] & b.bits[i]
    v = v - ((v >>> 1) & 0x55555555)
    v = (v & 0x33333333) + ((v >>> 2) & 0x33333333)
    common += (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
  }
  return common / Math.max(1, a.n + b.n - common)
}
export function compareProfiles(data) {
  const icons = [...data].map(([id, v]) => ({ id, ...silhouette(v) }))
  const pairs = []
  for (const [i, first] of icons.entries())
    for (const next of icons.slice(i + 1)) {
      pairs.push({ a: first.id, b: next.id, iou: similarity(first, next) })
    }
  return pairs.sort((a, b) => b.iou - a.iou)
}
