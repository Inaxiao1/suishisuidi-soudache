import { spillwayWorld } from '../../server/map.js'
import { walkable } from './nav.mjs'
const world = spillwayWorld()
const step = 0.5
function flood(from, label) {
  const cell = (v) => Math.round(v / step)
  const start = { ix: cell(from.x), iz: cell(from.z), y: from.y ?? 0 }
  const key = (c) => c.ix + ',' + c.iz
  const seen = new Map([[key(start), null]])
  const queue = [start]
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]]
  let minX = start.ix, maxX = start.ix, minZ = start.iz, maxZ = start.iz
  while (queue.length) {
    const cur = queue.shift()
    minX = Math.min(minX, cur.ix); maxX = Math.max(maxX, cur.ix)
    minZ = Math.min(minZ, cur.iz); maxZ = Math.max(maxZ, cur.iz)
    for (const [dx, dz] of dirs) {
      const next = { ix: cur.ix + dx, iz: cur.iz + dz, y: cur.y }
      if (seen.has(key(next))) continue
      const a = { x: cur.ix * step, y: cur.y, z: cur.iz * step }
      const b = { x: next.ix * step, y: cur.y, z: next.iz * step }
      if (!walkable(a, b)) continue
      seen.set(key(next), cur)
      queue.push(next)
    }
  }
  console.log(label, 'cells', seen.size, 'x', (minX * step).toFixed(1), (maxX * step).toFixed(1), 'z', (minZ * step).toFixed(1), (maxZ * step).toFixed(1))
  return seen
}
const a = flood({ x: 445.1, z: -43.3 }, 'fromStart')
const b = flood({ x: 459, z: -110 }, 'fromExit')
let best = null
for (const [k, v] of b) {
  const [ix, iz] = k.split(',').map(Number)
  const d = Math.hypot(ix * step - 445.1, iz * step + 43.3)
  if (!best || d < best.d) best = { d, x: ix * step, z: iz * step }
}
console.log('exit component closest to start', JSON.stringify(best))
let bestA = null
for (const [k] of a) {
  const [ix, iz] = k.split(',').map(Number)
  const d = Math.hypot(ix * step - 459, iz * step + 110)
  if (!bestA || d < bestA.d) bestA = { d, x: ix * step, z: iz * step }
}
console.log('start component closest to exit', JSON.stringify(bestA))
