// Find UV charts on broad, almost coplanar faces in an unwrapped colour
// layer. Small facets stay plain. Position and extent use the same scale so
// the same brushed finish can run on any imported game prop.
export function surfaceCharts(faces, vertex, compact) {
  const scale = compact ? 1980 : 1000
  const seen = new Set()
  for (const seed of faces) {
    if (seen.has(seed) || Math.abs(seed.normal.x) < 0.86) continue
    const island = [seed],
      boundary = []
    let sum = 0
    seen.add(seed)
    for (const face of island) {
      sum += face.area * 0.5
      for (const [j, e] of face.sides.entries()) {
        const across = e.shared.find((other) => other !== face && seed.normal.dot(other.normal) > 0.9994)
        if (across) {
          if (!seen.has(across)) {
            island.push(across)
            seen.add(across)
          }
        } else {
          const a = vertex[face.order[(j + 1) % 3]],
            b = vertex[face.order[(j + 2) % 3]]
          boundary.push([a, b, e.len])
        }
      }
    }
    if (boundary.length < 3 || sum * scale * scale < 530) continue
    const [a, b] = boundary.reduce((best, e) => (e[2] > best[2] ? e : best))
    const dx = a.z - b.z,
      dy = b.y - a.y
    const length = Math.hypot(dx, dy)
    if (length < 1e-6) continue
    const opts = [
      [1, 0],
      [dx / length, dy / length],
    ]
    let best
    for (let [c, s] of opts) {
      if (c < 0) {
        c = -c
        s = -s
      }
      const local = (p) => [(-p.z * c + p.y * s) * scale, (p.y * c + p.z * s) * scale]
      let l = Infinity,
        r = -Infinity,
        bottom = Infinity,
        top = -Infinity
      for (const [a, b] of boundary)
        for (const p of [a, b]) {
          const [x, y] = local(p)
          l = Math.min(l, x)
          r = Math.max(r, x)
          bottom = Math.min(bottom, y)
          top = Math.max(top, y)
        }
      const w = r - l,
        h = top - bottom,
        area = w * h
      if (best && area >= best.area * 0.98) continue
      best = {
        area,
        w,
        h,
        coords(p) {
          const [x, y] = local(p)
          return [x - (l + r) * 0.5, y - (bottom + top) * 0.5, w * 0.5, h * 0.5]
        },
      }
    }
    // A triangle or a deeply concave shape cannot hold a full imprint.
    if (Math.min(best.w, best.h) < 11 || sum * Math.abs(seed.normal.x) * scale * scale < best.area * 0.72)
      continue
    for (const f of island) f.chart = best
  }
}
