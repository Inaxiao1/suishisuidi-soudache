// Project-internal art reuse audit. Work only with the already-shipped 16-bit
// normalized vertex coordinates. Material, AO, node order and winding are
// intentionally ignored. The comparison exports counts, never geometry.
export function compareBaseMeshes(models) {
  const records = Array.from(models, ([id, model]) => {
    const frequencies = new Map()
    const points = new Set()
    let count = 0
    for (const layer of model.layers) {
      const { indices, points: packed } = layer
      const point = (index) => {
        const k = index * 4
        const xyz = packed[k] + ',' + packed[k + 1] + ',' + packed[k + 2]
        points.add(xyz)
        return xyz
      }
      for (let i = 0; i < indices.length; i += 3) {
        const key = [point(indices[i]), point(indices[i + 1]), point(indices[i + 2])].sort().join('|')
        frequencies.set(key, (frequencies.get(key) || 0) + 1)
        count++
      }
    }
    return { id, points, frequencies, count }
  })
  let best,
    comparisons = 0
  for (const [i, a] of records.entries()) {
    for (const b of records.slice(i + 1)) {
      comparisons++
      let overlap = 0
      for (const [key, n] of a.frequencies) {
        overlap += Math.min(n, b.frequencies.get(key) || 0)
      }
      const fraction = overlap / Math.max(a.count, b.count)
      if (best && best.fraction >= fraction) continue
      const vertices = Array.from(a.points).filter((x) => b.points.has(x)).length
      best = {
        ids: [a.id, b.id],
        counts: [a.count, b.count],
        vertices,
        pointCounts: [a.points.size, b.points.size],
        overlap,
        fraction,
      }
    }
  }
  return { ...best, comparisons, modelCount: records.length }
}
