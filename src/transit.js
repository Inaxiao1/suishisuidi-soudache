import { elevation, perimeter } from './valley.js'
import { bounds, level, depth, entries } from './basin.js'
export function indexTerrain(boxes, features) {
  const bins = new Map()
  const key = (i, j) => j * 256 + i
  for (const b of boxes)
    for (let i = Math.floor((b.left - 1) / 8); i <= Math.floor((b.right + 1) / 8); i++)
      for (let j = Math.floor((b.top - 1) / 8); j <= Math.floor((b.bottom + 1) / 8); j++) {
        const k = key(i, j)
        if (!bins.has(k)) bins.set(k, [])
        bins.get(k).push(b)
      }
  const empty = []
  boxes.local = (x, z) => bins.get(key(Math.floor(x / 8), Math.floor(z / 8))) ?? empty
  boxes.range = (x, z, dx, dz, len) => {
    const n = Math.max(1, Math.ceil((Math.max(Math.abs(dx), Math.abs(dz)) * len) / 1.5))
    // A straight segment cannot re-enter a cell. Most short visibility
    // checks stay in one bin, so they need no Set, flatten or array copy.
    let last, result
    for (let i = 0; i <= n; i++) {
      const px = x + (dx * len * i) / n,
        pz = z + (dz * len * i) / n
      const group = boxes.local(px, pz)
      if (group === last || !group.length) continue
      if (last) {
        result ??= last.slice()
        for (const box of group) result.push(box)
      }
      last = group
    }
    return result ?? last ?? empty
  }
  boxes.terrain = features
  return boxes
}
export const heights = [0, level, level * 2, level * 3, depth, 6.86]
// One independent raster per floor. Stair edges carry ordered samples, shared
// by the route planner and patrols. Cells never connect through a slab.
export function transit(boxes) {
  const W = 2 * bounds.x + 1,
    H = 2 * bounds.z + 1,
    N = W * H,
    total = heights.length * N
  const walk = new Uint8Array(total),
    parent = new Int32Array(total),
    stamp = new Int32Array(total)
  const links = new Map()
  let pass = 0
  const at = (x, z, k) => k * N + (Math.round(z) + bounds.z) * W + Math.round(x) + bounds.x
  function coords(i) {
    const x = (i % W) - bounds.x,
      z = Math.floor((i % N) / W) - bounds.z
    return { x, z, y: i < N && boxes.terrain.valley ? elevation(x, z) : heights[Math.floor(i / N)] }
  }
  function raster(b, k, pad, value) {
    const left = Math.max(1, Math.ceil(b.left - pad) + bounds.x),
      right = Math.min(W - 2, Math.floor(b.right + pad) + bounds.x)
    if (right < left) return
    for (
      let j = Math.max(1, Math.ceil(b.top - pad) + bounds.z);
      j <= Math.min(H - 2, Math.floor(b.bottom + pad) + bounds.z);
      j++
    ) {
      walk.fill(value, N * k + j * W + left, N * k + j * W + right + 1)
    }
  }
  if (boxes.terrain.valley) {
    for (let z = -bounds.z + 1; z < bounds.z; z++) {
      const cuts = []
      for (let k = 0, j = perimeter.length - 1; k < perimeter.length; j = k++) {
        const [a, b] = perimeter[k],
          [c, d] = perimeter[j]
        if (b > z !== d > z) cuts.push(a + ((z - b) * (c - a)) / (d - b))
      }
      cuts.sort((a, b) => a - b)
      for (let i = 0; i < cuts.length; i += 2)
        walk.fill(1, at(Math.ceil(cuts[i]), z, 0), at(Math.ceil(cuts[i + 1]), z, 0))
    }
    for (let z = -156; z <= 156; z++) walk.fill(0, at(-180, z, 0), at(180, z, 0) + 1)
  }
  for (const b of boxes)
    if (b.deck || b.ground) {
      const k = heights.findIndex((n) => Math.abs(n - b.y - b.h) < 0.015)
      if (k >= 0) raster(b, k, 0.005, 1)
    }
  // Reserve half a cell so a thin partition between two cell centres cannot be crossed.
  for (const b of boxes) {
    if (b.slope) {
      raster(b, 0, 0.6, 0)
      continue
    }
    for (let k = 0; k < heights.length; k++) {
      const y = heights[k]
      if (b.y < y + 1.85 && b.y + b.h > y + 0.07) raster(b, k, 0.501, 0)
    }
  }
  const nearest = ({ x, z, y = 0 }, k = null) => {
    if (k === null && y >= -1 && boxes.terrain.valley && elevation(x, z) > 0.001) k = 0
    if (k === null) k = heights.reduce((a, h, i) => (Math.abs(h - y) < Math.abs(heights[a] - y) ? i : a), 0)
    let best = -1,
      d = Infinity
    for (let r = 0; r <= 12; r++) {
      for (let i = -r; i <= r; i++)
        for (let j = -r; j <= r; j++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue
          const a = Math.round(x) + i,
            b = Math.round(z) + j
          if (Math.abs(a) >= bounds.x || Math.abs(b) >= bounds.z) continue
          const spot = at(a, b, k)
          if (!walk[spot]) continue
          const dist = (x - a) ** 2 + (z - b) ** 2
          if (dist < d) {
            best = spot
            d = dist
          }
        }
      if (best >= 0) return best
    }
    return -1
  }
  for (const { x, z, y, dir, length, rise } of boxes.terrain.steps) {
    const low = nearest({ x, y, z: z - dir * 0.96 }),
      high = nearest({ x, y: y + rise, z: z + dir * (length + 0.94) })
    if (low < 0 || high < 0) continue
    const way = Array.from({ length: Math.ceil(length) + 1 }, (_, i) => {
      const f = i / Math.ceil(length)
      return { x, y: y + rise * f, z: z + length * f * dir, stair: true }
    })
    for (const [a, b, list] of [
      [low, high, way],
      [high, low, [...way].reverse()],
    ]) {
      if (!links.has(a)) links.set(a, new Map())
      links.get(a).set(b, list)
    }
  }
  // The elevation raster also covers isolated wall cavities and capped
  // roofs. Reject pins in them before the nearest-cell search, so a click
  // on a wall resolves to the reachable side of it. Reuse A* scratch space.
  if (boxes.terrain.valley) {
    let read = 0,
      write = 0
    const admit = (i) => {
      if (walk[i] !== 1) return
      walk[i] = 2
      parent[write++] = i
    }
    admit(nearest(entries[0], 0))
    while (read < write) {
      const i = parent[read++]
      admit(i - 1)
      admit(i + 1)
      admit(i - W)
      admit(i + W)
      if (links.has(i)) for (const j of links.get(i).keys()) admit(j)
    }
    for (let i = 0; i < walk.length; i++) walk[i] = walk[i] === 2 ? 1 : 0
  }
  // Use an 8-connected A* search. Ground travel over long distances should not
  // force a breadth-first flood over every building in the centre.
  // The atlas and the patrols share a reusable frontier. Avoid allocating
  // thousands of objects during a long detour or a multi-stop search.
  let heap = new Int32Array(4096),
    keys = new Float64Array(4096),
    size = 0
  const cost = new Float32Array(total)
  const surface = new Float32Array(N)
  if (boxes.terrain.valley)
    for (let i = 0; i < N; i++)
      if (walk[i]) surface[i] = elevation((i % W) - bounds.x, Math.floor(i / W) - bounds.z)
  const flightCost = new WeakMap()
  for (const [a, targets] of links)
    for (const [b, list] of targets) {
      let prev = coords(a),
        sum = 0
      for (const q of [...list, coords(b)]) {
        sum += Math.hypot(q.x - prev.x, q.y - prev.y, q.z - prev.z)
        prev = q
      }
      flightCost.set(list, sum)
    }
  function push(id, key) {
    if (size === heap.length) {
      const ids = new Int32Array(2 * size),
        ranks = new Float64Array(2 * size)
      ids.set(heap)
      ranks.set(keys)
      heap = ids
      keys = ranks
    }
    let k = size++
    while (k > 0) {
      const up = (k - 1) >> 1
      if (keys[up] <= key) break
      keys[k] = keys[up]
      heap[k] = heap[up]
      k = up
    }
    heap[k] = id
    keys[k] = key
  }
  function pop() {
    const first = heap[0],
      tail = heap[--size],
      rank = keys[size]
    if (size) {
      let i = 0
      while (i * 2 + 1 < size) {
        let child = i * 2 + 1
        if (child + 1 < size && keys[child + 1] < keys[child]) child++
        if (keys[child] >= rank) break
        keys[i] = keys[child]
        heap[i] = heap[child]
        i = child
      }
      heap[i] = tail
      keys[i] = rank
    }
    return first
  }
  // Real-time agents can trade a slightly longer path for a fixed search
  // budget. The atlas and patrols keep the original unbounded A* search.
  function route(start, goal, pressure, budget = Infinity) {
    const weight = budget < Infinity ? 1.8 : 1
    const from = nearest(start),
      to = nearest(goal)
    if (from < 0 || to < 0 || from === to) return []
    const tx = to % W,
      tz = Math.floor((to % N) / W)
    size = 0
    stamp[from] = ++pass
    cost[from] = 0
    push(from, 0)
    function offer(n, j, delta) {
      if (!walk[j] || stamp[j] === -pass) return
      if (j < N && n < N) {
        const dy = surface[j] - surface[n]
        if (dy) delta = Math.sqrt(delta * delta + dy * dy)
      }
      if (pressure) {
        const exposure = (j >= 4 * N && j < 5 * N ? pressure.tunnels : pressure.field)[j % N]
        delta += delta * exposure * 0.01
      }
      const g = Math.fround(cost[n] + delta)
      if (stamp[j] === pass && g >= cost[j]) return
      parent[j] = n
      cost[j] = g
      stamp[j] = pass
      const dx = Math.abs(tx - (j % W)),
        dz = Math.abs(tz - Math.floor((j % N) / W))
      // The octile lower bound remains valid across ramps and slopes.
      // On ties prefer the cell nearer the destination.
      const h = Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz)
      push(j, g + weight * h + 0.000001 * h)
    }
    // The heap is preallocated. Only size tracks the remaining frontier.
    while (size && budget-- > 0) {
      const n = pop()
      if (stamp[n] === -pass) continue
      stamp[n] = -pass
      if (n === to) break
      offer(n, n - 1, 1)
      offer(n, n + 1, 1)
      offer(n, n - W, 1)
      offer(n, n + W, 1)
      for (let a = -1; a < 2; a += 2)
        for (let b = -W; b <= W; b += W * 2) {
          if (walk[n + a] && walk[n + b]) offer(n, n + a + b, Math.SQRT2)
        }
      const ramps = links.get(n)
      if (ramps) for (const [j, ramp] of ramps) offer(n, j, flightCost.get(ramp))
    }
    if (stamp[to] !== -pass) return []
    const out = []
    for (let i = to; i !== from; i = parent[i]) {
      out.push(coords(i))
      const via = links.get(parent[i])?.get(i)
      if (via) for (let k = via.length - 1; k >= 0; k--) out.push(via[k])
    }
    return out.reverse()
  }
  return { coords, nearest, route, walk, links }
}
