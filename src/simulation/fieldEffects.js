import { heldTier } from './weaponSlots.js'
import { gameStats, gameDamage, maxGameRange, damageFactor } from './gameStats.js'
import { rayBlock } from './geometry.js'
import { STEP } from './timing.js'
import { shotNoise } from './recoil.js'

const rad = Math.PI / 180
const pitchLimit = Math.PI / 2 - 0.001
export const sightPitch = (pitch) => Math.max(-pitchLimit, Math.min(pitchLimit, pitch))
const clamp = (n) => Math.max(0, Math.min(1, n))
const running = (p) => clamp(Math.hypot(p.vx || 0, p.vz || 0) / 2.3)

// Only the display shake is scaled by the camera preference. The centre
// shared with the room is simulation state, independent of frame rate.
export function aimOffset(p) {
  if (p.slot === 1 || !heldTier(p.gear,p.slot)) return { x: 0, y: 0 }
  const s = gameStats(p.gear, p.moduleOn, p.slot)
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
  if (p.slot === 1 || !heldTier(p.gear,p.slot)) return 0
  const s = gameStats(p.gear, p.moduleOn, p.slot)
  const idle = s.spread + (s.movingSpread - s.spread) * running(p)
  return (idle + (s.maxSpread - idle) * clamp(p.bloom || 0)) * (1 - clamp(p.aim || 0))
}
// Clients send only a lean intention. Both sides move the eye by the same
// bounded amount and check the path from the head before releasing a trace.
export function sightOrigin(p, solids, yaw = p.yaw) {
  const eye = { x: p.x, y: p.y + p.height, z: p.z }
  const amount = Math.min(0.32, Math.abs(p.roll || 0) * 2.15)
  if (amount < 0.0001) return eye
  const side = Math.sign(p.roll)
  const dir = { x: -side * Math.cos(yaw), y: 0, z: side * Math.sin(yaw) }
  const gap = rayBlock(eye, dir, solids, amount + 0.06, undefined, false)
  const step = Math.max(0, gap - 0.06)
  eye.x += step * dir.x
  eye.z += step * dir.z
  return eye
}
// A spread sample is part of the game event, never a client-provided result.
export function gameDirection(p, pose, ordinal) {
  const offset = aimOffset(p)
  const pitch = sightPitch(pose.pitch + offset.y)
  const yaw = pose.yaw + offset.x
  const c = Math.cos(pitch), s = Math.sin(pitch)
  const u = Math.sin(yaw), v = Math.cos(yaw)
  const angle = dispersion(p)
  if (!angle) return { x: -u * c, z: -v * c, y: s }
  // Uniform area in a disk perpendicular to the sight line, including on
  // steep slopes. Two independent lanes avoid a repeated spiral pattern.
  const phase = shotNoise(p.shotKey, ordinal, 0) * Math.PI * 2
  const radius = Math.tan(rad * angle) * Math.sqrt(shotNoise(p.shotKey, ordinal, 1))
  const right = radius * Math.cos(phase), up = radius * Math.sin(phase)
  const length = Math.sqrt(1 + radius * radius)
  return {
    x: (-u * (c - s * up) + v * right) / length,
    z: (-v * (c - s * up) - u * right) / length,
    y: (s + c * up) / length,
  }
}
export function createTrace(p, origin, pose, solids, ordinal, radius = maxGameRange) {
  const dir = gameDirection(p, pose, ordinal)
  const limit = Math.min(radius, p.slot === 1 ? 2.3 : maxGameRange)
  const stats = p.slot === 1 ? null : gameStats(p.gear, p.moduleOn, p.slot)
  return {
    from: p,
    ammoLevel: stats ? p.ammoLevel : undefined,
    origin: { x: origin.x, y: origin.y, z: origin.z },
    dir,
    stats,
    limit,
    wall: rayBlock(origin, dir, solids, limit, undefined, p.slot !== 1),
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
export function losses(hp, armor, points, armorPoints = Math.ceil(points * 0.71), ammoLevel = 1) {
  const armorLoss = Math.min(armor || 0, armorPoints)
  // The fractional coverage of this hit scales mitigation. Higher armor
  // damage must never make the other player's armor more protective.
  const mitigation = ammoLevel === 3 ? 0.49 : ammoLevel === 2 ? 0.60 : 0.71
  const block = armorPoints > 0 ? Math.min(points, Math.ceil((points * mitigation * armorLoss) / armorPoints)) : 0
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
      ammoLevel: q.ammoLevel,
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
