import { move, floorAt, distance } from '../geometry.js'
import { advanceVertical } from '../locomotion.js'
import { advanceTraversal, findTraversal } from '../traversal.js'
import { STEP, TICK_HZ } from '../timing.js'
import { bearing, wrap, lookAround, lose, sidestep, eyeLevel, sight, watchDirection } from './patrolMind.js'
import { stairLanding } from './raiderNavigation.js'

function face(g, angle, rate) {
  const error = wrap(angle - g.yaw)
  const limit = rate * STEP
  g.yaw = wrap(g.yaw + Math.max(-limit, Math.min(limit, error * 9 * STEP)))
}

function arrive(g, tick, boxes) {
  g.route = []
  g.cursor = 0
  if (g.mode !== 'patrol') {
    lookAround(g, tick)
    return
  }
  g.index = (g.index + 1) % g.way.length
  g.heading = watchDirection(g, boxes)
  const glance = Math.abs(wrap(g.heading - g.yaw)) / 2.37
  g.pause = tick + Math.round((0.26 + 0.9 * g.decide() + glance) * TICK_HZ)
  g.reroute = g.pause
}

function follow(g, nav, tick, boxes) {
  const goal = g.seen ?? g.way[g.index]
  const d = distance(g, goal)
  const stair = g.route[g.cursor]?.stair
  if (!stair && d < 0.74 && Math.abs(g.y - goal.y) < 0.85) return arrive(g, tick, boxes)
  if (!stair && tick >= g.reroute) {
    const landing = stairLanding(g, goal, boxes)
    g.route = nav.route(landing ?? g, goal, undefined, 40960)
    if (landing) g.route.unshift({ ...landing, stair: true })
    g.cursor = 0
    // Fixed patrol routes do not need a fresh path every few metres.
    g.reroute = g.mode === 'track' ? tick + Math.round(0.66 * TICK_HZ) : Infinity
  }
  while (g.route[g.cursor] && distance(g, g.route[g.cursor]) < 0.13) g.cursor++
  const next = g.route[g.cursor]
  if (!next) {
    if (g.target || tick < g.phase) return
    return arrive(g, tick, boxes)
  }
  const heading = bearing(g, next)
  if (!g.target) face(g, heading, g.seen ? 4.7 : 3.5)
  const bend = g.target ? 0 : Math.abs(wrap(heading - g.yaw))
  const pace = g.duty?.pace ?? 1.38
  const speed = (g.seen ? pace * 1.87 : pace) * Math.max(0.23, Math.cos(bend * 0.63)) *
    Math.min(1, Math.hypot(d, g.y - goal.y) * 1.25)
  return { x: -Math.sin(heading) * speed, z: -Math.cos(heading) * speed, stair: next.stair }
}

// Alternate short, bounded position changes with pauses. Stop at blocked
// edges and let navigation handle staircases and changes of elevation.
function shuffle(g, tick, range, boxes) {
  if (tick < g.since + 0.64 * TICK_HZ || range < 1.1 || Math.abs(g.y - g.seen.y) > 1.2) return
  if (tick >= g.dodge) {
    g.side = g.side ? -g.side : g.decide() < 0.5 ? -1 : 1
    if (g.rank >= 2 || g.reload || g.ammo === 0 || g.hp < 45)
      g.side = sidestep(g, { ...g.seen, y: g.seen.y + 1.1 }, boxes, g.side)
    g.stepUntil = tick + Math.round((0.62 + 0.69 * g.decide()) * TICK_HZ)
    g.dodge = g.stepUntil + Math.round((0.47 + 0.8 * g.decide()) * TICK_HZ)
  }
  if (tick >= g.stepUntil) return
  const right = g.side * 1.46, back = range < 4 || g.ammo === 0 ? 0.85 : 0
  const c = Math.cos(g.yaw), s = Math.sin(g.yaw)
  return { x: c * right + s * back, z: -s * right + c * back, local: true }
}

// A lateral step is part of the same firing stance. Re-evaluate when
// advancing, when the distance closes, or when cover blocks the lower eye.
// Hysteresis avoids twitching at the edge of a window or around six metres.
function holdLow(g, wish, tick, range, boxes) {
  if (g.heal || g.reload) return true
  if (g.rank < 2 || !g.target || tick < g.standUntil) return false
  const settled = g.crouch > 0.45
  if (range > (settled ? 5 : 7) && (!wish || (settled && wish.local)) &&
      sight({ x: g.x, y: g.y, z: g.z, crouch: 1 }, g.target, boxes)) return true
  if (settled) g.standUntil = tick + TICK_HZ
  return false
}

function separate(g, wish, actors) {
  for (const other of actors.around(g, 1.16)) {
    if (other === g || Math.abs(other.y - g.y) > 0.8) continue
    const d = distance(g, other)
    const repel = (1.16 - d) * 1.52
    const side = g.id < other.id ? 1 : -1
    const x = d ? (g.x - other.x) / d : side, z = d ? (g.z - other.z) / d : 0
    wish.x += repel * (x + 0.45 * z)
    wish.z += repel * (z - 0.45 * x)
  }
}

function travel(g, wish, state, boxes) {
  const { tick } = state
  if (wish && !wish.stair) separate(g, wish, state.actors)
  const gain = wish ? 0.27 : 0.34
  const vx = g.vx + gain * ((wish?.x ?? 0) - g.vx)
  const vz = g.vz + gain * ((wish?.z ?? 0) - g.vz)
  const x = g.x, z = g.z
  if (Math.hypot(vx, vz) > 0.025) {
    move(g, vx * STEP, vz * STEP, boxes, 0.32, g.height)
    const y = floorAt(g, boxes)
    if (Math.abs(y - g.y) > 0.27) {
      g.x = x
      g.z = z
    } else g.y = y
  }
  g.vx = (g.x - x) / STEP
  g.vz = (g.z - z) / STEP
  const speed = Math.hypot(g.vx, g.vz)
  g.sprint += (Math.min(0.54, Math.max(0, (speed - 1.55) * 0.49)) - g.sprint) * 0.16
  if (!wish || speed > 0.18) g.stalled = 0
  else if (++g.stalled >= 18) {
    if (wish.local) g.stepUntil = tick
    else if (g.stalled >= 54) {
      arrive(g, tick, boxes)
      g.stalled = 0
    } else if (!(g.stalled % 18)) {
      g.route = []
      g.reroute = tick
    }
  }
  if (speed > 0) state.actors.update(g)
}

// A remembered low opening is a short-lived option, not a new navigation
// link. Reject an occupied sill, an obstructed run-up or a drop to another floor.
function approachOpening(g, state, boxes) {
  const a = g.crossing
  const dx = a.x - g.x, dz = a.z - g.z
  const gap = a.dx * dx + a.dz * dz
  const lateral = dx * a.dz - dz * a.dx
  if (state.tick > a.expires || gap < 0.317 || g.stalled > 12 || Math.abs(lateral) > 2) return false
  const yaw = Math.atan2(-a.dx, -a.dz)
  if (gap > 0.85 || Math.abs(lateral) > 0.25) {
    const x = dx - a.dx * 0.57, z = dz - a.dz * 0.57
    const k = Math.min(6, 2.54 / Math.hypot(x, z))
    face(g, Math.atan2(-x, -z), 5)
    travel(g, { x: x * k, z: z * k }, state, boxes)
    return true
  }
  face(g, yaw, 5)
  if (Math.abs(wrap(yaw - g.yaw)) > 0.15) {
    travel(g, null, state, boxes)
    return true
  }
  const plan = findTraversal(g, boxes)
  if (!plan?.vault || Math.abs(plan.top - a.top) > 0.05 || Math.abs(plan.distance - gap) > 0.05) return false
  for (const delta of [0, 0.48]) {
    const landing = {
      x: g.x + plan.dx * (plan.length + delta),
      z: g.z + plan.dz * (plan.length + delta),
      y: plan.top,
    }
    if (Math.abs(floorAt(landing, boxes) - g.y) > 0.25) return false
    if (state.actors.around(landing, 0.68).some(o => o !== g && Math.abs(o.y - g.y) < 1.5)) return false
  }
  g.traversal = { ...plan, startCrouch: g.crouch }
  g.crossing = null
  lose(g, state.tick)
  g.ground = false
  g.yaw = yaw
  g.vx = g.vz = g.vy = g.sprint = 0
  g.route = []
  g.cursor = 0
  g.reroute = state.tick
  return true
}

export function finishCrossing(g, boxes, state) {
  if (g.traversal) advanceTraversal(g, STEP)
  else {
    g.vx *= Math.exp(-3.35 * STEP)
    g.vz *= Math.exp(-3.35 * STEP)
    move(g, g.vx * STEP, g.vz * STEP, boxes, 0.32, g.height)
    if (advanceVertical(g, boxes, STEP)) g.landedAt = state.tick
  }
  state.actors.update(g)
}

export function advancePatrol(g, nav, boxes, state, range) {
  const { tick } = state
  let wish
  if (g.crossing) {
    if (approachOpening(g, state, boxes)) return
    g.crossing = null
    g.reroute = tick
  }
  if (g.target) {
    face(g, bearing(g, g.target), 5.8)
    const up = g.target.y + g.target.height * 0.65 - g.y - eyeLevel(g)
    g.pitch += (Math.atan2(up, Math.max(range, 0.1)) - g.pitch) * 0.15
  } else g.pitch *= 0.88
  if (g.heal) {
    face(g, g.heading ?? g.yaw, 2.4)
  } else if (g.mode === 'search' || tick < g.pause) {
    const searching = g.mode === 'search'
    const time = (tick - (searching ? g.since : g.pause)) / TICK_HZ
    face(g, g.heading + Math.sin(time * 3.1) * (searching ? 1.04 : 0.43), 2.37)
  } else if (g.mode === 'investigate' && tick - g.since < 0.38 * TICK_HZ && !g.route[g.cursor]?.stair) {
    face(g, bearing(g, g.seen), 5.1)
  } else if (
    g.target && (range <= 15 || g.ammo === 0) && !g.route[g.cursor]?.stair &&
    (!g.target.ground || Math.abs(g.target.y - g.y) < 0.4)
  ) {
    wish = shuffle(g, tick, range, boxes)
  } else wish = follow(g, nav, tick, boxes)
  const low = holdLow(g, wish, tick, range, boxes)
  g.crouch += (Number(low) - g.crouch) * 0.15
  g.height = g.standing - 0.58 * g.crouch
  travel(g, wish, state, boxes)
}
