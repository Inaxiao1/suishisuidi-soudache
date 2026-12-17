import { nearRect, waterBarrier } from './geometry.js'
import { characterOf } from '../content/characters.js'
import { inside } from '../valley.js'
import { TICK_HZ } from './timing.js'

const radius = 0.32
const reach = 0.99
const clearance = 1.32
const curve = (v, a, b) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Resolve a single face, never a player-supplied destination. Windows and
// low dividers have a far edge. Wider ledges must support the whole stance.
export function findTraversal(p, solids) {
  if (!p.ground || p.stamina < 10 || p.slide || p.heal || p.reload || p.switching || !solids) return null
  const sx = -Math.sin(p.yaw), sz = -Math.cos(p.yaw)
  const across = Math.abs(sx) > Math.abs(sz)
  const dx = across ? Math.sign(sx) : 0
  const dz = across ? 0 : Math.sign(sz)
  const sign = dx || dz
  const along = across ? p.x : p.z
  const side = across ? p.z : p.x
  // The spatial index pads every bin by one metre, enough for the initial reach.
  const nearby = solids.local?.(p.x, p.z) ?? solids
  let edge, distance = reach
  for (const b of nearby) {
    if (b.boundary || b.stairs || b.water || b.basin || b.slope || b.ground) continue
    const rise = b.y + b.h - p.y
    if (rise < 0.39 || rise > 1.72 || b.y > p.y + 1.28) continue
    const offset = (across ? b.x : b.z) - along
    const depth = across ? b.w : b.d
    const gap = offset * sign - depth * 0.5
    if (gap < radius - 0.002 || gap > distance + 1e-6) continue
    const width = across ? b.d : b.w
    if (Math.abs(side - (across ? b.z : b.x)) > width / 2 - 0.21) continue
    if (edge && gap >= distance - 1e-6 && b.y + b.h <= edge.y + edge.h) continue
    distance = gap
    edge = b
  }
  if (!edge) return null
  const depth = across ? edge.w : edge.d
  const top = edge.y + edge.h
  const vault = depth < 0.67
  const length = distance + (vault ? depth + 0.5 : Math.min(0.57, depth * 0.5))
  const endX = p.x + dx * length, endZ = p.z + dz * length
  if (solids.terrain?.valley && !inside(endX, endZ)) return null

  // Swept head/torso clearance on approach, above the entire lip, then
  // standing room on the far side. A jamb or another wall blocks the move.
  const stand = characterOf(p).height + 0.1
  for (const b of solids.range?.(p.x, p.z, dx, dz, length) ?? solids) {
    const high = b.y + b.h
    if (high <= p.y + 0.038 && !b.water && !b.basin) continue
    const front = ((across ? b.x : b.z) - along) * sign
    const half = (across ? b.w : b.d) * 0.5
    if (front + half <= -radius + 0.001 || front - half >= length + radius) continue
    if (Math.abs(side - (across ? b.z : b.x)) >= (across ? b.d : b.w) / 2 + radius - 0.001) continue
    if (b.boundary || waterBarrier(b, p.y, endX, endZ, nearby)) return null
    if (high <= p.y + 0.038) continue
    if (front - half < distance - 0.003 && b.y < p.y + p.height + 0.07) return null
    if (high > top + 0.005 && b.y < top + clearance) return null
    if (high > top + 0.005 && b.y < top + stand && nearRect(endX, endZ, radius, b)) return null
  }
  const ticks = Math.round((0.41 + (top - p.y) * 0.21 + (vault ? 0.05 : 0)) * TICK_HZ)
  return { x: p.x, y: p.y, z: p.z, dx, dz, distance, length, top, ticks, step: 0, vault }
}

export function ledgeContact(a) {
  const d = a.distance + 0.103
  return { x: a.x + a.dx * d, y: a.top + 0.04, z: a.z + a.dz * d }
}

export function traversalPose(t) {
  const press = curve(t, 0, 0.22) - curve(t, 0.51, 0.95)
  const reach = curve(t, 0, 0.195) - curve(t, 0.49, 0.84)
  const knee = curve(t, 0.22, 0.49) - curve(t, 0.61, 0.99)
  return { press, reach, knee }
}

export function advanceTraversal(p, dt) {
  const a = p.traversal
  const step = Math.min(a.ticks, a.step + dt * TICK_HZ)
  const t = step / a.ticks
  const approach = Math.max(0, a.distance - radius - 0.005)
  const lift = curve(t, 0.095, 0.53)
  const over = curve(t, 0.53, 1)
  const offset = approach * curve(t, 0, 0.4) + (a.length - approach) * over
  const x = a.x + a.dx * offset, z = a.z + a.dz * offset
  const y = a.y + (a.top - a.y) * lift + 0.066 * (curve(t, 0.4, 0.62) - curve(t, 0.63, 1))
  p.vx = (x - p.x) / dt
  p.vz = (z - p.z) / dt
  p.vy = (y - p.y) / dt
  p.x = x
  p.z = z
  p.y = y
  p.crouch = a.startCrouch * (1 - curve(t, 0, 0.24)) +
    (0.65 * curve(t, 0, 0.22) + 0.35 * curve(t, 0.22, 0.42)) * (1 - curve(t, a.vault ? 0.91 : 0.68, 1))
  p.height = characterOf(p).height - p.crouch * 0.58
  p.bob *= Math.exp(-17 * dt)
  if (step < a.ticks) {
    p.traversal = { ...a, step }
    return
  }
  p.traversal = null
  p.y = a.top
  p.vy = a.vault ? -0.8 : 0
  p.ground = !a.vault
  const speed = a.vault ? 1.95 : 0.74
  p.vx = a.dx * speed
  p.vz = a.dz * speed
  if (!a.vault) p.landV = 3.3
}
