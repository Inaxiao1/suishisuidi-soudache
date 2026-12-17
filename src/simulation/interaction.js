import { searchPoint } from '../content/maps/furnishing.js'
import { clearLine, distance } from './geometry.js'

export const LOOT_RADIUS = 2.85
export const OBSERVATION_RADIUS = 4.45
export const LOOT_HEIGHT = 1.6
export const RELAY_SECONDS = 18

// A client can use these distances to display hints. The host always checks
// its own player, floor and geometry again when processing an interaction.
export function inReach(p, box, solids, radius = LOOT_RADIUS, d = box && distance(p, box)) {
  if (!box || !(d < radius)) return false
  const base = box.base ?? 0
  return (
    Math.abs(p.y - base) < LOOT_HEIGHT &&
    clearLine({ x: p.x, z: p.z, y: p.y + p.height }, searchPoint(box), solids)
  )
}

export function nearbyRelay(p, relays) {
  return relays.find((r) => Math.abs(p.y - r.y) < 1.35 && distance(p, r) < 2.7)
}

// Network views may know a container is non-empty without receiving its items.
export const hasLoot = (box) => box.available ?? !!box.contents?.length

// Resolve overlapping pickup zones by preferring the object in view. Range
// and occlusion are still checked independently by the authoritative room.
export function interactionPriority(p, box, d = distance(p, box)) {
  const target = searchPoint(box)
  const dy = target.y - (p.y + p.height)
  const forward = (p.x - target.x) * Math.sin(p.yaw) + (p.z - target.z) * Math.cos(p.yaw)
  const cosine = (forward * Math.cos(p.pitch) + dy * Math.sin(p.pitch)) /
    Math.max(0.001, Math.hypot(p.x - target.x, p.z - target.z, dy))
  return d + 1.85 * (1 - cosine)
}
