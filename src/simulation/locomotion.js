import { move, floorAt } from './geometry.js'
import { characterOf } from '../content/characters.js'
import { carriedMass } from '../cargo.js'
import { wading } from '../valley.js'
import { advancePose, SPRINT_GATE } from '../action.js'

const damp = (a, b, s, dt) => {
  const k = 1 - Math.exp(-s * dt)
  return (1 - k) * a + k * b
}
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
// Exponential release from a full run reaches the shared input gate at
// sprintMs. Peers replay the same curve even before the first action arrives.
const release = -1000 * Math.log(SPRINT_GATE)
export function jump(p) {
  if (!p.ground || p.stamina < 10) return false
  p.ground = false
  p.vy = 5.82
  p.slide = 0
  p.stamina -= 10
  return true
}
// Inputs are movement intentions. No dependency on keyboard, camera or scene.
export function advanceMovement(
  p,
  boxes,
  dt,
  {
    dx = 0,
    dz = 0,
    crouch = false,
    canAim = false,
    hold = false,
    run = false,
    busy = false,
    firing = false,
    slideDir,
  },
) {
  const character = characterOf(p)
  let landed = false
  const stats = advancePose(p, dt, canAim, busy || run || p.slide > 0, hold)
  const decay = stats?.sprintMs && !p.slot ? release / stats.sprintMs : firing || p.fireBuffer ? 19 : 14
  p.sprint = damp(p.sprint, +run, run ? 10 : decay, dt)
  p.strafe = damp(p.strafe, dx * (run ? 0.68 : 1), 12, dt)
  p.glide = damp(p.glide, Number(p.slide > 0), p.slide ? 19 : 12, dt)
  p.landV += (-p.land * 255 - p.landV * 21) * dt
  p.land += p.landV * dt
  p.crouch = damp(p.crouch, +crouch, 14, dt)
  p.stamina = clamp(p.stamina + dt * (run ? -12 : p.slide || !p.ground ? 0 : 10), 0, p.maxStamina)
  const load = carriedMass(p)
  const speed =
    (wading(p) ? 0.72 : 1) *
    (run
      ? character.sprint
      : crouch
        ? character.crouch
        : canAim
          ? (stats?.walkSpeed ?? 2.38)
          : character.walk) *
    (p.slot ? 1.16 : 1) *
    (p.heal ? 0.53 : 1) *
    (1 - Math.min(0.19, 0.0042 * load))
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const gain = speed / Math.max(1, Math.hypot(dx, dz))
  let desiredX = (c * dx - s * dz) * gain,
    desiredZ = (-s * dx - c * dz) * gain
  if (p.slide > 0) {
    desiredX = slideDir.x * (2 + p.slide * 10)
    desiredZ = slideDir.z * (2 + p.slide * 10)
    p.slide = Math.max(0, p.slide - dt)
  }
  const braking = desiredX * p.vx + desiredZ * p.vz < 0
  const push = p.ground ? (p.slide ? 19 : braking ? 27 : dx || dz ? (run ? 12 : 19) : 24) : 3.35
  p.vx = damp(p.vx, desiredX, push, dt)
  p.vz = damp(p.vz, desiredZ, push, dt)
  const traveled = move(p, p.vx * dt, p.vz * dt, boxes, 0.32, p.height)
  const floor = floorAt(p, boxes)
  p.vy -= 17 * dt
  let ceiling = Infinity
  if (p.vy > 0)
    for (const b of boxes.local?.(p.x, p.z) ?? boxes) {
      if (
        b.y >= p.y + p.height &&
        Math.abs(p.x - b.x) < b.w / 2 + 0.32 &&
        Math.abs(p.z - b.z) < b.d / 2 + 0.32
      )
        ceiling = Math.min(ceiling, b.y)
    }
  p.y += p.vy * dt
  if (p.y + p.height + 0.09 >= ceiling) {
    p.y = ceiling - p.height - 0.1
    p.vy = 0
  }
  p.ground = p.y <= floor || (p.ground && p.vy <= 0 && p.y - floor < 0.23)
  if (p.ground) {
    p.y = floor
    if (p.vy < -3.5) {
      landed = true
      p.swayY = -0.031
      p.landV = Math.min(28, -p.vy * 3.8)
    }
    p.vy = 0
  }
  p.height = character.height - 0.58 * p.crouch - p.glide * 0.23
  p.phase += traveled * (2.83 - 0.73 * p.sprint) * (1 - p.glide * 0.85)
  p.bob = damp(
    p.bob,
    p.ground && traveled > 0.001 && !p.slide ? (0.56 + 0.44 * p.sprint) * (1 - p.aim * 0.83) : 0,
    12,
    dt,
  )
  return landed
}
