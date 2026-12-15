// Sample the profile of the artist's original drawing. Workbench ornaments
// use this silhouette instead of the fixed height of the old illustration.
// No camera measurements, equipment effects or simulation parameters enter it.
const cache = new WeakMap()
function profile(shape) {
  if (cache.has(shape)) return cache.get(shape)
  // Store only the highest and lowest screen-space intersections and depth.
  const bins = 256
  const top = new Float32Array(bins).fill(-1)
  const low = new Float32Array(bins).fill(2)
  const side = new Float32Array(bins)
  for (const { points: p, indices, region } of shape.layers) {
    if (region !== 0) continue
    for (let i = 0; i < indices.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        let a = indices[i + j] * 4,
          b = indices[i + ((j + 1) % 3)] * 4
        if (p[a] > p[b]) [a, b] = [b, a]
        const l = (p[a] * bins) / 65535,
          r = (p[b] * bins) / 65535
        const end = Math.min(bins - 1, Math.floor(r))
        for (let k = Math.floor(l); k <= end; k++) {
          const t = Math.min(1, Math.max(0, (k + 0.5 - l) / Math.max(0.001, r - l)))
          const y = (p[a + 1] + t * (p[b + 1] - p[a + 1])) / 65535
          const z = (p[a + 2] + t * (p[b + 2] - p[a + 2])) / 65535
          top[k] = Math.max(top[k], y)
          low[k] = Math.min(low[k], y)
          side[k] = Math.max(side[k], Math.abs(z - 0.5))
        }
      }
    }
  }
  const data = { top, low, side, bins }
  cache.set(shape, data)
  return data
}
export function outline(frame) {
  const { shape, x, width, height, depth, mark, grade } = frame
  const { top, low, side, bins } = profile(shape)
  const horizon = mark?.[0] ?? grade[2]
  return (z) => {
    const i = Math.max(0, Math.min(bins - 1, Math.floor(((x - z * 0.001) * bins) / width)))
    return {
      high: (top[i] - horizon) * height * 1000,
      low: (low[i] - horizon) * height * 1000,
      half: side[i] * depth * 1000,
    }
  }
}
