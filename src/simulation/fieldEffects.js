import { gameStats, gameDamage, maxGameRange, damageFactor } from './gameStats.js'
import { rayBlock } from './geometry.js'
import { STEP } from './timing.js'

const rad = Math.PI / 180
const clamp = (n) => Math.max(0, Math.min(1, n))
const running = (p) => clamp(Math.hypot(p.vx || 0, p.vz || 0) / 2.3)

// Only the display shake is scaled by the camera preference. The centre
// shared with the room is simulation state, independent of frame rate.
export function aimOffset(p) {
  if (p.slot || !p.gear?.weapon) return { x: 0, y: 0 }
  const s = gameStats(p.gear, p.moduleOn)
  const focus = p.focus || 0,
    aim = p.aim || 0
  const phase = ((p.aimClock || 0) * Math.PI) / 30
  const movement = running(p)
  const breath = (s.sway + (s.holdSway - s.sway) * focus) * rad * aim
  const walk = movement * aim * s.movingSway * 0.0019
  const impact = clamp((p.pain || 0) / 0.45)
  const flinch = Math.sin(Math.PI * impact) * impact * s.flinch * 0.024
  return {
    x: (p.lateral || 0) + Math.sin(phase * 13) * breath + Math.sin(phase * 62) * walk,
    y: (p.recoil || 0) + Math.sin(phase * 21) * breath * 0.72 + Math.cos(phase * 112) * walk + flinch,
  }
}
export function dispersion(p) {
  if (p.slot || !p.gear?.weapon) return 0
  const s = gameStats(p.gear, p.moduleOn)
  const idle = s.spread + (s.movingSpread - s.spread) * running(p)
  return (idle + (s.maxSpread - idle) * clamp(p.kick || 0)) * (1 - clamp(p.aim || 0))
}
// A spread sample is part of the game event, never a client-provided result.
export function gameDirection(p, pose, ordinal) {
  const offset = aimOffset(p)
  const phase = ordinal * 2.39996323
  const scatter = rad * dispersion(p) * Math.sqrt(((ordinal * 53) % 97) / 97)
  const pitch = pose.pitch + offset.y + Math.sin(phase) * scatter
  const yaw = pose.yaw + offset.x + Math.cos(phase) * scatter
  const c = Math.cos(pitch)
  return { x: -Math.sin(yaw) * c, z: -Math.cos(yaw) * c, y: Math.sin(pitch) }
}
export function createTrace(p, origin, pose, solids, ordinal, radius = maxGameRange) {
  const dir = gameDirection(p, pose, ordinal)
  const limit = Math.min(radius, p.slot ? 2.3 : maxGameRange)
  const stats = p.slot ? null : gameStats(p.gear, p.moduleOn)
  return {
    from: p,
    origin: { x: origin.x, y: origin.y, z: origin.z },
    dir,
    stats,
    limit,
    wall: rayBlock(origin, dir, solids, limit),
    distance: 0,
  }
}
export function gameImpact(stats, distance, zone) {
  if (!stats) return { points: 75, armorPoints: 54 }
  return {
    points: gameDamage(stats, distance, zone),
    armorPoints: Math.round(stats.armor * damageFactor(stats, distance)),
  }
}
export function losses(hp, armor, points, armorPoints = Math.ceil(points * 0.71)) {
  const armorLoss = Math.min(armor || 0, armorPoints)
  // The fractional coverage of this hit scales mitigation. Higher armor
  // damage must never make the other player's armor more protective.
  const block = armorPoints > 0 ? Math.min(points, Math.ceil((points * 0.71 * armorLoss) / armorPoints)) : 0
  return { healthLoss: Math.min(hp, Math.max(0, points - block)), armorLoss }
}
const point = (q, d) => ({
  x: q.origin.x + q.dir.x * d,
  y: q.origin.y + q.dir.y * d,
  z: q.origin.z + q.dir.z * d,
})
// Sweep only this tick's interval. Re-querying targets each tick means a
// character that moves away before arrival is no longer counted as struck.
export function advanceTrace(q, targets, dt = STEP) {
  const { dir, from, stats, wall } = q
  const end = Math.min(wall, stats ? q.distance + stats.speed * dt : q.limit)
  const start = point(q, q.distance)
  let nearest = end - q.distance,
    target,
    zone
  const box = {},
    volume = Object.assign([box], { terrain: { valley: false } })
  for (const other of targets) {
    if (other === from || (other.hp ?? other.health) <= 0) continue
    const h = other.height ?? 1.68
    const width = stats ? 0.28 : 0.44
    if (Math.abs(other.x - start.x) > nearest + width || Math.abs(other.z - start.z) > nearest + width)
      continue
    for (let i = 0; i < 2; i++) {
      const w = i ? (stats ? 0.161 : 0.321) : width
      Object.assign(box, {
        left: other.x - w,
        right: other.x + w,
        top: other.z - w,
        bottom: other.z + w,
        y: other.y + (i ? h - 0.18 : 0),
        h: i ? 0.36 : h - 0.18,
      })
      const d = rayBlock(start, dir, volume, nearest)
      if (d >= nearest) continue
      nearest = d
      target = other
      const height = start.y + d * dir.y - other.y
      zone = i && stats ? 'head' : height < h * 0.39 ? 'limb' : 'body'
    }
  }
  if (target) {
    const distance = q.distance + nearest
    return {
      from,
      to: target,
      zone,
      precise: zone === 'head',
      distance,
      at: point(q, distance),
      ...gameImpact(stats, distance, zone),
    }
  }
  q.distance = end
  if (end >= wall) return { from, distance: end, at: point(q, end), wall: wall < q.limit }
  return null
}
