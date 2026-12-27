import { reliefDelay } from './relief.js'
// Patrol perception is sampled on the room clock. Only confirmed visual contact
// may carry an actor reference. All other observations are stationary locations.
import { clearLine, distance, floorAt, rayBlock } from '../geometry.js'
import { TICK_HZ } from '../timing.js'

export const scanEvery = 6
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export const bearing = (g, p) => Math.atan2(g.x - p.x, g.z - p.z)
export const eyeLevel = g => 1.46 - (g.crouch ?? 0) * 0.58
export function sight(g, p, boxes) {
  const eye = { x: g.x, z: g.z, y: g.y + eyeLevel(g) }
  const target = { x: p.x, z: p.z, y: p.y + p.height * 0.65 }
  // A visible hairline over a sill is not a clear shot. Limit vertical
  // acquisition too, so a guard cannot spot a floor directly overhead.
  const slope = Math.atan2(target.y - eye.y, distance(g, p))
  if (Math.abs(slope - (g.pitch ?? 0)) > 0.86) return false
  if (clearLine(eye, target, boxes, true)) return true
  target.y = p.y + p.height * 0.87
  return clearLine(eye, target, boxes, true)
}

// Sample the sound of an action starting, not the entire time the
// inventory is open. Neither an idle actor nor a crouch walk emits steps.
const recent = (at, tick) => at > 0 && at <= tick && tick - at <= scanEvery
export function soundRange(p, tick, steps, gun) {
  const shot = recent(p.firedAt, tick) ? Math.min(gun, p.audible ?? 24) : 0
  if (shot >= steps) return shot
  let radius = shot
  if (recent(p.landedAt, tick) || p.slide > 0) radius = Math.max(radius, steps * 0.8)
  if (recent(p.bot ? p.gearAt : p.actionTick, tick)) {
    if (p.reload) radius = Math.max(radius, 6.5)
    else if (p.searching) radius = Math.max(radius, p.crouch > 0.5 ? 2.5 : 6.5)
    else if (p.heal || p.switching) radius = Math.max(radius, 4.5)
  }
  if (p.ground && !p.slide) {
    const speed = p.vx * p.vx + p.vz * p.vz
    if (p.sprint > 0.48 && speed > 4) return Math.max(radius, steps)
    if (p.crouch < 0.35 && speed > 1.15 ** 2) radius = Math.max(radius, steps * 0.4)
  }
  return radius
}

// At an inspection stop, look down an actual opening rather than facing
// the wall at the end of the path. The samples only query fixed geometry.
// A squadmate being covered should not end up in the middle of the sight.
export function watchDirection(p, solids, mate) {
  const origin = { x: p.x, y: p.y + Math.min(1.35, p.height), z: p.z }
  const toward = mate && bearing(p, mate)
  let best = -Infinity, look = p.yaw
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8
    const side = mate ? Math.cos(angle - toward) : 0
    if (side > 0.8) continue
    const dir = { x: -Math.sin(angle), y: 0, z: -Math.cos(angle) }
    const gap = rayBlock(origin, dir, solids, 12, undefined, false)
    const score = gap + 2 * Math.cos(angle - p.yaw) - 2.5 * side
    if (score > best) {
      best = score
      look = angle
    }
  }
  return wrap(look)
}

// Prefer a short sidestep into cover when hurt or reloading.
// This only chooses a direction. The room still resolves every movement tick.
export function sidestep(p, point, solids, preferred) {
  const yaw = bearing(p, point)
  let free = 0
  for (const side of [preferred, -preferred]) {
    const x = p.x + Math.cos(yaw) * side * 1.65
    const z = p.z - Math.sin(yaw) * side * 1.65
    const shoulder = { x: p.x, y: p.y + 1, z: p.z }
    const next = { x, z, y: shoulder.y }
    if (floorAt({ x, z, y: p.y, ground: true }, solids) < p.y - 0.5 || !clearLine(shoulder, next, solids)) continue
    if (!clearLine(next, point, solids, true)) return side
    if (!free) free = side
  }
  return free
}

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
    const reaction = (g.duty?.reaction ?? 0.42) + reliefDelay(p)
    g.wait = Math.max(g.wait, Math.round(reaction * TICK_HZ))
    g.burst = 0
    g.reroute = tick
  }
  change(g, 'track', tick)
  g.target = p
  g.seen = { x: p.x, y: p.y, z: p.z }
  g.until = tick + (6 + (g.rank ?? 1)) * TICK_HZ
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

// A nearby guard can turn toward a colleague's report. Only the location
// of that report is shared. No player reference, tracking or chain alerts.
export function callBackup(g, state, boxes) {
  if (g.rank < 1 || state.tick < (g.nextCall ?? 0)) return
  g.nextCall = state.tick + TICK_HZ * 7
  for (const ally of state.actors.around(g, 16)) {
    if (!ally.bot || ally === g || ally.hp <= 0 || ally.mode !== 'patrol' ||
        ally.call || Math.abs(ally.y - g.y) > 1.3) continue
    if (distance(g, ally) > 8 && !sight(ally, g, boxes)) continue
    const at = state.tick + 18 + ally.phase
    ally.call = { at, point: { x: g.x, y: g.y, z: g.z } }
    break
  }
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
    const radius = soundRange(p, tick, g.duty?.hear ?? 12, g.duty?.chase ?? 36)
    const hear = radius > d + dy * 2.6
    const old = g.target === p
    const arc = Math.abs(wrap(bearing(g, p) - g.yaw))
    const watch =
      d < (active ? (g.duty?.chase ?? 36) : (g.duty?.watch ?? 23) - p.crouch * 5) &&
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
  const call = g.call
  if (call && tick >= call.at) g.call = null
  if (target) return remember(g, target, tick)
  lose(g, tick)
  if (g.hurtTick && tick > g.hurtTick && tick - g.hurtTick <= scanEvery) {
    const a = g.yaw - g.hurtAngle
    investigate(g, { x: g.x - 5 * Math.sin(a), z: g.z - 5 * Math.cos(a), y: g.y }, tick)
  } else if (noise && tick >= g.listen && (!g.seen || tick - g.since > 0.6 * TICK_HZ)) {
    investigate(g, noise, tick)
    g.listen = tick + Math.round(0.9 * TICK_HZ)
  } else if (call && g.awake && !active && tick >= call.at && tick < call.at + TICK_HZ) {
    investigate(g, call.point, tick)
  }
}
