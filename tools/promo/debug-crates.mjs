import { spillwayWorld } from '../../server/map.js'
import { walkable } from './nav.mjs'

const world = spillwayWorld()
const step = 0.5
function flood(from) {
  const cell = (v) => Math.round(v / step)
  const start = { ix: cell(from.x), iz: cell(from.z), y: 0 }
  const key = (c) => c.ix + ',' + c.iz
  const seen = new Map([[key(start), null]])
  const queue = [start]
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head]
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = { ix: cur.ix + dx, iz: cur.iz + dz, y: cur.y }
      if (seen.has(key(next))) continue
      const a = { x: cur.ix * step, y: cur.y, z: cur.iz * step }
      const b = { x: next.ix * step, y: cur.y, z: next.iz * step }
      if (!walkable(a, b, { slack: 0.3 })) continue
      seen.set(key(next), cur)
      queue.push(next)
    }
  }
  return seen
}
const exitSet = flood({ x: 459, z: -110 })
const reachable = (x, z) => exitSet.has(Math.round(x / step) + ',' + Math.round(z / step))
const { boxes } = world.populate(8)
console.log('total containers', boxes.length, 'sample', JSON.stringify(boxes[0]).slice(0, 300))
const water = world.solids.filter((b) => b.water && b.left < 480 && b.right > 420 && b.top < -50 && b.bottom > -100)
console.log('water near x440', water.map((b) => [b.left, b.right, b.top, b.bottom].map((v) => v.toFixed(1)).join('/')).join('  '))
const cand = boxes.filter((b) => b.x != null && Math.hypot(b.x - 459, b.z + 110) < 95)
console.log('containers within 95 m of B', cand.length)
for (const b of cand) {
  const spots = [[0, 1.4], [0, -1.4], [1.4, 0], [-1.4, 0]].map(([dx, dz]) => ({ x: b.x + dx, z: b.z + dz }))
  const ok = spots.find((s) => reachable(s.x, s.z))
  console.log(' ', b.id, b.name ?? '', 'at', b.x?.toFixed(1), b.z?.toFixed(1), 'dist', Math.hypot(b.x - 459, b.z + 110).toFixed(0), 'items', (b.contents ?? []).map((c) => c.id ?? c).join(','), 'spot', ok ? ok.x.toFixed(1) + ',' + ok.z.toFixed(1) : 'unreachable')
}
