import { distance, floorAt, move, navigation } from '../geometry.js'
import { inReach, LOOT_RADIUS } from '../interaction.js'
import { caseBounds } from '../../content/maps/furnishing.js'

// The collision bake and the A* workspace are shared by all rooms. Route
// queries are synchronous. Only the returned points belong to one actor.
const grids = new WeakMap()
export function sharedNavigation(solids) {
  if (!grids.has(solids)) grids.set(solids, navigation(solids))
  return grids.get(solids)
}

// Containers can be solid furniture. Pick an unobstructed interaction point
// on the correct floor, on the side closest to the approach if possible.
function approach(p, box, grid, solids) {
  let point, best = Infinity
  for (let x = -2; x <= 2; x++) {
    for (let z = -2; z <= 2; z++) {
      const cell = grid.nearest({ x: box.x + x, z: box.z + z, y: box.base ?? 0 })
      if (cell < 0) continue
      const pos = grid.coords(cell)
      const d = distance(pos, box)
      const cost = Math.abs(d - 1.04) + 0.27 * distance(pos, p)
      if (cost >= best || d >= LOOT_RADIUS) continue
      pos.y ??= 0
      if (Math.abs(pos.y - (box.base ?? 0)) > 0.45 ||
          !inReach({ ...pos, height: p.height }, box, solids)) continue
      point = pos
      best = cost
    }
  }
  return point
}

// A ray tests vision, not body clearance. Try a short shortcut on a probe
// with the same collision and support rules as the player, never on p.
export function passable(p, next, world, radius = 0.35) {
  const n = Math.max(1, Math.ceil(distance(p, next) / 0.28))
  const probe = { x: p.x, y: p.y, z: p.z, ground: true }
  const dx = (next.x - p.x) / n, dz = (next.z - p.z) / n
  for (let i = 0; i < n; i++) {
    move(probe, dx, dz, world.solids, radius, p.height)
    if (!world.inside(probe.x, probe.z)) return false
    const y = floorAt(probe, world.solids)
    if (Math.abs(y - probe.y) > 0.4) return false
    probe.y = y
  }
  return distance(probe, next) < 0.04 && Math.abs(probe.y - (next.y ?? 0)) < 0.6
}

// The last metre is smaller than a navigation cell. Stop just short of
// the *near edge* of a case, not a fixed radius from the middle. A desk,
// railing or a stair lip can still require using the longer legal reach.
export function stepToCase(p, box, world) {
  if (!p.ground || Math.abs(p.y - (box.base ?? 0)) > 0.33) return 0
  const dx = box.x - p.x, dz = box.z - p.z
  const [, , w, d] = box.dynamic || box.node ? [0, 0, 0.4, 0.4] : caseBounds(box)
  const gap = Math.hypot(Math.max(0, Math.abs(dx) - w / 2), Math.max(0, Math.abs(dz) - d / 2))
  if (gap < 0.54) return 0
  const step = Math.min(gap - 0.43, 0.2)
  const k = step / Math.hypot(dx, dz)
  const next = { x: p.x + dx * k, y: p.y, z: p.z + dz * k }
  return passable(p, next, world, 0.32) ? step : 0
}

// Keep the short axial and diagonal probes first. A narrow passage can
// open into a walkable cell one metre across and three metres down.
const probes = []
for (let r = 1; r <= 4; r++) {
  probes.push([0, r], [r, 0], [-r, 0], [0, -r], [r, r], [r, -r], [-r, r], [-r, -r])
}
for (let r = 2; r <= 4; r++) {
  for (let i = 1; i < r; i++) {
    probes.push([i, r], [-i, r], [i, -r], [-i, -r], [r, i], [r, -i], [-r, i], [-r, -i])
  }
}

// Strafing or vaulting can put a player between the one-metre nav cells
// and a piece of furniture. The geometrically closest cell may be outside
// the room. Walk back to a cell on the accessible side of the partition.
function rejoin(p, grid, world) {
  const nearest = grid.nearest(p)
  if (nearest < 0) return
  const origin = grid.coords(nearest)
  if (distance(p, origin) < 0.05) return
  if (distance(p, origin) < 2 && passable(p, origin, world, 0.32)) return origin
  const seen = new Set([nearest])
  for (const [dx, dz] of probes) {
    const cell = grid.nearest({ x: p.x + dx, y: p.y, z: p.z + dz })
    if (cell < 0 || seen.has(cell)) continue
    seen.add(cell)
    const point = grid.coords(cell)
    if (distance(p, point) < 5 && passable(p, point, world, 0.32)) return point
  }
  // A player can fit down a passage with no grid centres in it. Try a
  // short leg along the passage, with half a body radius of lateral
  // clearance for projecting corners, then a second leg onto the grid.
  for (const [dx, dz] of probes) {
    if (dx && dz) continue
    for (const offset of [0, -0.16, 0.16]) {
      const via = { x: p.x + (dx || offset), y: p.y, z: p.z + (dz || offset), height: p.height }
      if (!passable(p, via, world, 0.32)) continue
      const cell = grid.nearest(via)
      if (cell < 0) continue
      const point = grid.coords(cell)
      if (distance(via, point) < 2 && passable(via, point, world, 0.32)) return { ...point, via }
    }
  }
}

// A fight or a withdrawal order can interrupt a stair crossing. Mid-flight
// feet may be closer to the height of a completely unrelated deck. Rejoin
// the current flight at an actual landing before querying the floor grid.
export function stairLanding(p, dest, solids) {
  for (const step of solids.terrain?.steps ?? []) {
    const { x, z, y, dir, width, rise, length } = step
    if (Math.abs(p.x - x) > width / 2 + 0.32 || p.y <= y + 0.04 || p.y >= y + rise - 0.04) continue
    const along = (p.z - z) * dir
    if (along < -0.32 || along > length + 0.32 || Math.abs(y + rise * along / length - p.y) > 0.55) continue
    return dest.y > p.y ? { x, y: y + rise, z: z + dir * (length + 0.94) } : { x, y, z: z - dir * 0.96 }
  }
}

export function createRaiderNavigation(world) {
  const grid = sharedNavigation(world.solids)
  const trips = new WeakMap()
  return function next(p, goal, stopRadius = 1.8) {
    if (!goal || !world.inside(goal.x, goal.z)) return null
    const loot = goal.contents !== undefined
    const y = goal.base ?? goal.y ?? 0
    if (loot ? inReach(p, goal, world.solids, stopRadius) :
      distance(p, goal) < stopRadius && Math.abs(p.y - y) < 1.1) {
      trips.delete(p)
      return { x: p.x, z: p.z }
    }
    let trip = trips.get(p)
    // A normal navigation step (0.1 s) stays within one grid cell. Combat
    // and vaulting interrupt the route and can leave the next waypoint on
    // the other side of a railing or on a different floor.
    if (!trip || trip.x !== goal.x || trip.z !== goal.z || trip.y !== y ||
      trip.id !== goal.id || distance(p, trip.last) > 1 || Math.abs(p.y - trip.last.y) > 1) {
      const dest = loot ? approach(p, goal, grid, world.solids) : { x: goal.x, z: goal.z, y }
      if (!dest) return null
      const landing = stairLanding(p, dest, world.solids) ?? rejoin(p, grid, world)
      const start = landing ?? p
      const path = grid.route(start, dest, undefined, 40960)
      if (!path.length && (distance(start, dest) > 2 || !passable(start, dest, world))) return null
      if (landing) path.unshift(landing)
      if (landing?.via) path.unshift(landing.via)
      if (!path.length || distance(path.at(-1), dest) > 0.1) path.push(dest)
      trip = { x: goal.x, z: goal.z, y, id: goal.id, path, index: 0, target: 0, last: { x: p.x, y: p.y, z: p.z }, stuck: 0 }
      trips.set(p, trip)
    }
    const { path, last } = trip
    trip.stuck = distance(p, last) < 0.05 ? trip.stuck + 1 : 0
    last.x = p.x
    last.y = p.y
    last.z = p.z
    if (trip.stuck >= 9) {
      trips.delete(p)
      return null
    }
    // Skip collinear cells and round bends only when there is room. When a
    // turn stalls, fall back to the exact path through the opening.
    let near = distance(p, path[trip.index])
    for (let i = trip.index + 1; i <= Math.min(path.length - 1, trip.target); i++) {
      const gap = distance(p, path[i])
      if (gap < near) {
        near = gap
        trip.index = i
      }
    }
    if (trip.target && trip.stuck === 0 && distance(p, path[trip.target]) > 2.5) return path[trip.target]
    const end = Math.min(path.length - 1, trip.index + (trip.stuck > 2 ? 2 : 6))
    for (let i = end; i > trip.index; i--) {
      if (!passable(p, path[i], world)) continue
      trip.target = i
      return path[i]
    }
    trip.target = trip.index
    return path[trip.index]
  }
}
