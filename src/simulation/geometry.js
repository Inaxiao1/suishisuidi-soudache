import { elevation, outer } from '../valley.js'
import { transit } from '../transit.js'
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const nearRect = (x, z, r, b) => x > b.left - r && x < b.right + r && z > b.top - r && z < b.bottom + r
// Water rectangles reserve shoreline, not platforms. The sublevel and
// elevated bridges remain usable where they cross a channel.
export function waterBarrier(b, feet, x, z, nearby) {
  if (!(b.water || b.basin) || feet < -1) return false
  // Some solid decks cross above the central channel. Mere altitude
  // (jumping down from a roof) does not imply a bridge underfoot.
  if (feet > b.y + b.h && nearby) {
    for (const deck of nearby) {
      const top = deck.y + deck.h
      if ((deck.deck || deck.stairs) && top > b.y + b.h && top <= feet + 0.24 && nearRect(x, z, 0.32, deck)) return false
    }
  }
  return true
}
export function move(s, dx, dz, boxes, r = 0.32, height = 1.67) {
  const oldX = s.x,
    oldZ = s.z,
    feet = s.y ?? 0
  for (const axis of ['x', 'z']) {
    const d = axis === 'x' ? dx : dz
    if (!d) continue
    s[axis] += d
    const nearby = boxes.local?.(s.x, s.z) ?? boxes
    for (const b of nearby) {
      if (b.y > feet + height || !nearRect(s.x, s.z, r, b)) continue
      if (b.y + b.h <= feet + (b.stairs && s.ground ? 0.24 : 0.04) &&
          !waterBarrier(b, feet, s.x, s.z, nearby)) continue
      // Clamp along the attempted step. At a meeting of two strips the
      // previous sample can already overlap the second one's padded edge.
      // Snapping to its opposite side would send a player across the inlet.
      const before = axis === 'x' ? oldX : oldZ
      const edge = axis === 'x' ? (d > 0 ? b.left - r : b.right + r) : d > 0 ? b.top - r : b.bottom + r
      s[axis] = d > 0 ? Math.max(before, edge) : Math.min(before, edge)
    }
  }
  return Math.hypot(s.x - oldX, s.z - oldZ)
}
export function floorAt(s, boxes) {
  // The B1 extension passes under the exterior terrain mesh. Its own
  // collision slabs are authoritative below the surface, as in the city.
  let ground = boxes.terrain?.valley && !(s.y < -1) && outer(s.x, s.z) ? elevation(s.x, s.z) : boxes.terrain ? -6 : 0
  let floor = -Infinity
  for (const b of boxes.local?.(s.x, s.z) ?? boxes) {
    if (b.water || b.basin) {
      if (b.water && nearRect(s.x, s.z, 1e-7, b)) ground = -6
      continue
    }
    if (b.y + b.h <= s.y + (b.stairs && s.ground ? 0.24 : 0.05) && nearRect(s.x, s.z, 0.321, b))
      floor = Math.max(floor, b.y + b.h)
  }
  return Math.max(floor, ground)
}
// Slab test for walls and cover. Distances use normalized direction vectors.
export function rayBlock(o, v, boxes, limit = 150, destinationSocket, throughPanes = true) {
  const ix = 1 / (v.x || 1e-10),
    iy = 1 / (v.y || 1e-10),
    iz = 1 / (v.z || 1e-10)
  let nearest = !boxes.terrain && v.y < 0 ? Math.min(limit, -o.y * iy) : limit
  for (const b of boxes.range?.(o.x, o.z, v.x, v.z, limit) ?? boxes) {
    // Invisible bank guards and panes never absorb a round. Physical
    // checks (head clearance and looting) still respect closed glazing.
    if (b.water || (throughPanes && b.pane)) continue
    // A search ends inside its own solid. Other furniture and walls still occlude it.
    if (destinationSocket && b.socket === destinationSocket) continue
    const x0 = (b.left - o.x) * ix,
      x1 = (b.right - o.x) * ix,
      z0 = (b.top - o.z) * iz,
      z1 = (b.bottom - o.z) * iz
    const a = Math.max(Math.min(x0, x1), Math.min(z0, z1), 0),
      end = Math.min(Math.max(x0, x1), Math.max(z0, z1))
    if (a > end || a >= nearest) continue
    const y0 = (b.y - o.y) * iy,
      y1 = (b.y + b.h - o.y) * iy
    const t = Math.max(a, Math.min(y0, y1))
    if (t < nearest && t <= Math.min(end, Math.max(y0, y1))) nearest = t
  }
  if (boxes.terrain?.valley && o.y >= -1 && (outer(o.x, o.z) || outer(o.x + v.x * nearest, o.z + v.z * nearest))) {
    for (let t = 0.16; t < nearest; t += 0.56) {
      const x = o.x + v.x * t,
        z = o.z + v.z * t
      if (outer(x, z) && o.y + v.y * t < elevation(x, z)) {
        let lo = Math.max(0, t - 0.56),
          hi = t
        for (let j = 0; j < 5; j++) {
          const m = (lo + hi) * 0.5
          if (o.y + v.y * m < elevation(o.x + v.x * m, o.z + v.z * m)) hi = m
          else lo = m
        }
        return hi
      }
    }
  }
  return nearest
}
export function clearLine(a, b, boxes, throughPanes = false) {
  const x = b.x - a.x,
    y = b.y - a.y,
    z = b.z - a.z,
    d = Math.hypot(x, y, z)
  return !d || rayBlock(a, { x: x / d, y: y / d, z: z / d }, boxes, d, b.socket, throughPanes) >= d - 0.02
}
// One walkable grid for AI routing and reachability tests. Eight neighbors, no diagonal corner cutting.
export function navigation(boxes) {
  if (boxes.terrain) return transit(boxes)
  const W = 185,
    H = 169,
    count = W * H,
    walk = new Uint8Array(count),
    queue = new Int32Array(count),
    parent = new Int32Array(count)
  const coords = (i) => ({ x: ((i % W) - 92) * 0.5, z: (Math.floor(i / W) - 84) * 0.5 })
  for (let i = W; i < count - W; i++) {
    const { x, z } = coords(i)
    walk[i] =
      Math.abs(x) < 45.5 && Math.abs(z) < 41.5 && !boxes.some((b) => b.y < 1.9 && nearRect(x, z, 0.39, b))
  }
  const nearest = ({ x, z }) => {
    const i = Math.round(z * 2 + 84) * W + Math.round(x * 2 + 92)
    if (walk[i]) return i
    for (let r = 1; r <= 8; r++)
      for (let u = -r; u <= r; u++)
        for (let v = -r; v <= r; v++) {
          const n = i + u * W + v
          if (walk[n]) return n
        }
    return -1
  }
  const steps = [1, -1, W, -W, W + 1, W - 1, 1 - W, -1 - W]
  function route(start, goal) {
    const from = nearest(start),
      to = nearest(goal)
    if (from < 0 || to < 0) return []
    parent.fill(-1)
    queue[0] = from
    parent[from] = from
    let head = 0,
      tail = 1
    while (head < tail && parent[to] === -1) {
      const here = queue[head++]
      for (const k of steps) {
        const j = here + k
        if (!walk[j] || parent[j] !== -1) continue
        if (Math.abs(k) > 1 && Math.abs(k) !== W) {
          const y = k > 0 ? W : -W
          if (!walk[here + y] || !walk[j - y]) continue
        }
        parent[j] = here
        queue[tail++] = j
      }
    }
    if (parent[to] < 0) return []
    const path = []
    for (let cur = to; cur !== from; cur = parent[cur]) path.push(coords(cur))
    return path.reverse()
  }
  return { nearest, coords, route }
}
