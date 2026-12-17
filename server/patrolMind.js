// Patrol perception is sampled on the room clock. Only confirmed visual contact
// may carry an actor reference. All other observations are stationary locations.
import { clearLine, distance } from '../src/simulation/geometry.js'
import { TICK_HZ } from '../src/simulation/timing.js'

export const scanEvery = 6
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export const bearing = (g, p) => Math.atan2(g.x - p.x, g.z - p.z)
export const sight = (g, p, boxes) =>
  clearLine({ x: g.x, z: g.z, y: g.y + 1.46 }, { x: p.x, z: p.z, y: p.y + p.height }, boxes, true)

function change(g, mode, tick) {
  if (mode === g.mode) return
  g.mode = mode
  g.since = tick
  g.reroute = tick
  g.pause = 0
  g.stalled = 0
  g.dodge = 0
}

export function resume(g, tick) {
  change(g, 'patrol', tick)
  g.crossing = null
  g.seen = g.target = null
  g.until = 0
}

export function lose(g, tick) {
  g.target = null
  if (g.mode === 'track') change(g, 'investigate', tick)
}

export function lookAround(g, tick) {
  change(g, 'search', tick)
  g.heading = g.yaw
  g.until = Math.min(g.until, tick + Math.round(2.45 * TICK_HZ))
}

// Do not follow an actor through a wall between two sensory samples.
export function remember(g, p, tick) {
  if (g.target !== p) {
    g.crossing = null
    g.wait = Math.max(g.wait, Math.round(0.42 * TICK_HZ))
    g.reroute = tick
  }
  change(g, 'track', tick)
  g.target = p
  g.seen = { x: p.x, y: p.y, z: p.z }
  g.until = tick + 7 * TICK_HZ
  // Record the lip only when the actor can be seen passing over it. The
  // observer must find its own path and check the landing independently.
  const a = p.traversal
  if (a?.vault && a.step >= a.ticks * 0.64 && Math.abs(g.y - a.y) < 0.24 && distance(g, p) < 7) {
    g.crossing = {
      x: a.x + a.dx * a.distance, z: a.z + a.dz * a.distance,
      dx: a.dx, dz: a.dz, top: a.top, expires: tick + 3 * TICK_HZ,
    }
  }
}

function investigate(g, point, tick) {
  if (g.seen && distance(g.seen, point) < 1.2 && Math.abs(g.seen.y - point.y) < 1) return
  change(g, 'investigate', tick)
  g.crossing = null
  g.reroute = tick
  g.seen = point
  g.until = tick + 4 * TICK_HZ
}

export function observe(g, humans, state, boxes) {
  const { tick } = state
  const active = g.mode !== 'patrol'
  let best = Infinity, sound = 0, target, noise
  g.awake = false
  for (const p of humans) {
    const d = distance(g, p)
    if (d >= Math.min(125, state.radius)) continue
    g.awake = true
    const dy = Math.abs(p.y - g.y)
    const loud = p.firedAt && tick > p.firedAt && tick - p.firedAt <= scanEvery
    const running = p.ground && p.sprint > 0.48 && Math.hypot(p.vx, p.vz) > 2.5
    const close = p.ground && p.crouch < 0.5 && d < 2.6
    const radius = loud ? Math.min(36, p.audible || 0) : running ? 12 : close ? 3 : 0
    const hear = radius > d + dy * 2.6
    const old = g.target === p
    const arc = Math.abs(wrap(bearing(g, p) - g.yaw))
    const watch =
      d < (active ? 36 : 23 - p.crouch * 5) &&
      dy < 14 &&
      arc < (old ? 1.95 : active ? 1.52 : 1.17)
    if (!watch && !hear) continue
    const visible = sight(g, p, boxes)
    if (watch && visible) {
      // Prefer keeping a visible contact over flicking between adjacent players.
      const score = d + 0.45 * dy + 2 * arc - (old ? 3.25 : 0)
      if (score < best) {
        best = score
        target = p
      }
    } else if (hear) {
      const weight = radius * (visible ? 1 : 0.49) - d - dy * 2.6
      if (weight > sound) {
        sound = weight
        const cell = visible ? 3 : 5
        noise = { x: Math.round(p.x / cell) * cell, z: Math.round(p.z / cell) * cell, y: g.y }
      }
    }
  }
  if (target) return remember(g, target, tick)
  lose(g, tick)
  if (g.hurtTick && tick > g.hurtTick && tick - g.hurtTick <= scanEvery) {
    const a = g.yaw - g.hurtAngle
    investigate(g, { x: g.x - 5 * Math.sin(a), z: g.z - 5 * Math.cos(a), y: g.y }, tick)
  } else if (noise && tick >= g.listen && (!g.seen || tick - g.since > 0.6 * TICK_HZ)) {
    investigate(g, noise, tick)
    g.listen = tick + Math.round(0.9 * TICK_HZ)
  }
}
