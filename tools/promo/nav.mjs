// Walkable route between two world points, found against the same collision
// data the room uses. The director follows the returned waypoints.
import { move, floorAt } from '../../src/simulation/geometry.js'
import { spillwayWorld } from '../../server/map.js'

const world = spillwayWorld()

// Walk a probe from a to b. Returns the height the probe ends on, or null
// when the way is blocked, leaves the map or changes level too abruptly.
export function stepTo(a, b, { radius = 0.32, height = 1.69, slack = 0.16 } = {}) {
  const probe = { x: a.x, y: a.y ?? 0, z: a.z, ground: true }
  const dx = b.x - a.x, dz = b.z - a.z
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2))
  for (let i = 0; i < n; i++) {
    move(probe, dx / n, dz / n, world.solids, radius, height)
    if (!world.inside(probe.x, probe.z)) return null
    const floor = floorAt(probe, world.solids)
    if (Math.abs(floor - probe.y) > 0.35) return null
    probe.y = floor
  }
  return Math.hypot(probe.x - b.x, probe.z - b.z) < slack ? probe.y : null
}

export const walkable = (a, b, options) => stepTo(a, b, options) !== null

// Breadth-first search over a quarter-metre grid inside the corridor that
// contains both ends, so a door narrower than a coarse cell is still found.
export function route(from, to, { step = 0.25, y = 0, margin = 16 } = {}) {
  const cell = (v) => Math.round(v / step)
  const start = { ix: cell(from.x), iz: cell(from.z), y }
  const goal = { ix: cell(to.x), iz: cell(to.z) }
  const loX = Math.min(start.ix, goal.ix) - Math.round(margin / step)
  const hiX = Math.max(start.ix, goal.ix) + Math.round(margin / step)
  const loZ = Math.min(start.iz, goal.iz) - Math.round(margin / step)
  const hiZ = Math.max(start.iz, goal.iz) + Math.round(margin / step)
  const key = (c) => c.ix + ',' + c.iz
  const seen = new Map([[key(start), null]])
  const queue = [start]
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
  let found = null
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head]
    if (cur.ix === goal.ix && cur.iz === goal.iz) {
      found = cur
      break
    }
    for (const [dx, dz] of dirs) {
      const next = { ix: cur.ix + dx, iz: cur.iz + dz, y: cur.y }
      if (next.ix < loX || next.ix > hiX || next.iz < loZ || next.iz > hiZ) continue
      const id = key(next)
      if (seen.has(id)) continue
      const a = { x: cur.ix * step, y: cur.y, z: cur.iz * step }
      const b = { x: next.ix * step, y: cur.y, z: next.iz * step }
      // No corner cutting: both orthogonal neighbours must be open too.
      if (dx && dz && (stepTo(a, { x: b.x, y: cur.y, z: a.z }) === null || stepTo(a, { x: a.x, y: cur.y, z: b.z }) === null)) continue
      const reached = stepTo(a, b)
      if (reached === null) continue
      next.y = reached
      seen.set(id, cur)
      queue.push(next)
    }
  }
  if (!found) return null
  const path = []
  for (let c = found; c; c = seen.get(key(c))) path.unshift({ x: c.ix * step, y: c.y, z: c.iz * step })
  // Drop the waypoints a straight walk can skip.
  const out = [path[0]]
  let anchor = 0
  for (let i = 2; i < path.length; i++) {
    if (!walkable(path[anchor], path[i], { slack: 0.3 })) {
      out.push(path[i - 1])
      anchor = i - 1
    }
  }
  out.push(path.at(-1))
  return out
}

if (process.argv[1]?.endsWith('nav.mjs')) {
  const [fx, fz, tx, tz] = process.argv.slice(2).map(Number)
  const path = route({ x: fx, z: fz }, { x: tx, z: tz })
  console.log(path ? JSON.stringify(path.map((p) => [+p.x.toFixed(2), +p.z.toFixed(2)])) : 'no route')
  if (path) console.log('points', path.length)
}
