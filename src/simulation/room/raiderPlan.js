import { exitStatus } from '../../basin.js'
import { stream } from '../../dispatch.js'
import { clearLine, distance } from '../geometry.js'
import { EXIT_SECONDS, TICK_HZ } from '../timing.js'
import { bearing, watchDirection, wrap } from './patrolMind.js'
import { passable, stairLanding } from './raiderNavigation.js'

// Target *completion* of extraction. Rejection sampling keeps the tails
// smooth instead of piling runners at fixed first and last departure times.
// For a 30 minute raid: mean 18 min, sigma 4.5 min, window 6–28 min.
export function extractionTime(duration, random) {
  for (;;) {
    const normal = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random())
    const fraction = 0.6 + 0.15 * normal
    if (fraction >= 0.2 && fraction <= 28 / 30) return duration * fraction
  }
}

export function landmarks(map) {
  return [...(map.districts ?? []), ...(map.sites ?? [])].map(([x, z]) => ({ x, z }))
}

// The itinerary is frozen at deployment. Squads rotate between named loot
// districts, including one common crossing or the announced freight stop.
export function squadPlan(map, p, seed, index, objective) {
  const random = stream(Math.imul(seed ^ Math.imul(index + 1, 0x5a684cdf), 0x85ebca6b))
  const until = extractionTime(p.clock, random)
  const districts = landmarks(map)
  const route = []
  let hub = objective ?? (index % 2 && p.dispatch ? { x: p.dispatch.x, z: p.dispatch.z } : null)
  let from = p
  for (let at = 0; at < until && (hub || districts.length); at += 154 + random() * 99) {
    if (!hub) {
      let cost = Infinity
      for (const point of districts) {
        const gap = distance(from, point)
        if (districts.length > 2 && (gap < 45 || point === route.at(-2)?.hub)) continue
        const score = gap * (0.55 + random())
        if (score < cost) {
          cost = score
          hub = point
        }
      }
      if (!hub) break
    }
    route.push({ tick: Math.round(at * TICK_HZ), hub })
    from = hub
    hub = null
  }
  return {
    route, claims: new Map(), exit: null, until, departing: false,
    nearby: 1 + Math.floor(random() * 2),
  }
}

export function availableExit(map, p, state, plan, blocked, squad) {
  const usable = e => (blocked.get(e) ?? 0) <= state.tick && !exitStatus(e, p, state.power)
  if (plan.exit && usable(plan.exit) && travelSeconds(p, plan.exit) < p.clock) return plan.exit
  // Agree on the quickest gate for the last surviving member to arrive.
  // A key or a light pack only qualifies its carrier. Keep a personal
  // fallback if there is no shared gate everyone can still reach in time.
  let best = Infinity, nearest = Infinity, chosen, fallback
  for (const e of map.exits) {
    if (!usable(e)) continue
    let cost = travelSeconds(p, e)
    if (cost < nearest) {
      nearest = cost
      fallback = e
    }
    if (cost >= p.clock) continue
    if (squad) for (const mate of squad) {
      const q = mate.p
      if (q === p || mate.report || q.hp <= 0) continue
      const travel = travelSeconds(q, e)
      if (travel >= q.clock || exitStatus(e, q, state.power)) {
        cost = Infinity
        break
      }
      cost = Math.max(cost, travel)
    }
    if (cost < best) {
      best = cost
      chosen = e
    }
  }
  return chosen ?? fallback
}

// Reserve the actual run and the same full extraction hold as a player.
// Re-check while looting: crossing to another district can change the best gate.
export function travelSeconds(p, exit) {
  return EXIT_SECONDS + 4 + distance(p, exit) / 4.4 + Math.abs(p.y - (exit.base ?? 0)) * 1.7
}

// A later arrival needs a clear approach as well as a free destination.
function crossesPost(p, spot, other) {
  const dx = spot.x - p.x, dz = spot.z - p.z
  const x = other.x - p.x, z = other.z - p.z
  const t = (dx * x + dz * z) / (dx * dx + dz * dz)
  return t > 0 && t < 1 && Math.hypot(x - t * dx, z - t * dz) < 0.95
}

// Pick a reachable spot just inside the gate. Start on the near side,
// then fan out around a teammate already covering that approach.
export function exitPost(seat, exit, world) {
  const { p, squad } = seat
  const from = bearing(exit, p)
  // Keep the left and right runners on their own sides when they arrive
  // abreast. Reserving only the endpoints lets the middle runner cut across.
  let lane = 0
  for (const mate of squad ?? []) {
    if (mate === seat || mate.report || mate.p.hp <= 0 ||
        Math.abs(mate.p.y - p.y) > 1.2 || distance(mate.p, exit) > 7) continue
    const angle = wrap(bearing(exit, mate.p) - from)
    if (Math.abs(angle) > 0.1 && Math.abs(angle) < 0.85) lane -= Math.sign(angle)
  }
  let alternative
  for (const side of [0, 1, -1, 2, -2, 3]) {
    const yaw = from + Math.sign(lane) * Math.PI / 4 + side * Math.PI / 3
    const spot = {
      x: exit.x - Math.sin(yaw) * 1.78, y: exit.base ?? 0,
      z: exit.z - Math.cos(yaw) * 1.78, yaw, exit,
    }
    let crossing = false
    if (squad?.some(m => {
      if (m === seat || m.report || m.p.hp <= 0 || Math.abs(m.p.y - spot.y) >= 1.2) return false
      const reserved = m.post?.exit === exit ? m.post : m.p
      if (crossesPost(p, spot, reserved)) crossing = true
      return distance(spot, reserved) < 1.4 || distance(spot, m.p) < 1.15
    })) continue
    if (!passable(p, spot, world)) continue
    if (!crossing) {
      alternative = spot
      break
    }
    alternative ??= spot
  }
  if (alternative) alternative.yaw = watchDirection({ ...alternative, height: 1.08 }, world.solids)
  return alternative
}

// Only one nearby squadmate holds an approach while someone has both eyes
// on their pack. No following a teammate through walls or waiting on stairs.
export function guardMate(seat, plan, tick, solids) {
  const { p, squad } = seat
  if (!squad || squad.length < 2 || seat.focus || p.slide || !p.ground || !p.ammo || p.slot === 1) return
  const watch = plan.watch
  if (watch && tick < watch.until + TICK_HZ * 3) {
    if (watch.guard !== seat || tick >= watch.until) return
    const mate = watch.mate
    if (mate.report || (!mate.p.heal && !mate.focus) || distance(p, mate.p) > 9 ||
        Math.abs(p.y - mate.p.y) > 1.2) return
    return watch.angle + 0.22 * Math.sin((tick - watch.from) / 23)
  }
  for (const mate of squad) {
    const q = mate.p
    if (mate === seat || mate.report || (!q.heal && !mate.focus) || q.hp <= 0 ||
        Math.abs(q.y - p.y) > 1.2 || distance(p, q) > 8) continue
    if (!clearLine({ x: p.x, y: p.y + p.height, z: p.z },
        { x: q.x, y: q.y + q.height * 0.84, z: q.z }, solids) || stairLanding(p, p, solids)) continue
    const angle = watchDirection(p, solids, q)
    plan.watch = { guard: seat, mate, angle, from: tick, until: tick + 3 * TICK_HZ }
    return angle
  }
}
