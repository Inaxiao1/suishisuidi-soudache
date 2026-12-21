import { findTraversal, advanceTraversal } from './traversal.js'
import { move, floorAt } from './geometry.js'
import { characterOf } from '../content/characters.js'
import { carriedMass } from '../cargo.js'
import { advancePose, SPRINT_GATE } from '../action.js'

const damp = (a, b, s, dt) => {
  const k = 1 - Math.exp(-s * dt)
  return (1 - k) * a + k * b
}
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
// Exponential release from a full run reaches the shared input gate at
// sprintMs. Peers replay the same curve even before the first action arrives.
const release = -1000 * Math.log(SPRINT_GATE)
export function jump(p, boxes) {
  if (!p.ground || p.stamina < 10) return false
  const ledge = findTraversal(p, boxes)
  if (ledge) {
    p.traversal = { ...ledge, startCrouch: p.crouch }
    p.vx = p.vz = p.vy = 0
    p.fireBuffer = 0
  } else p.vy = 5.82
  p.ground = false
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
    lean = 0,
    run = false,
    busy = false,
    firing = false,
    slideDir,
  },
) {
  const character = characterOf(p)
  if (p.traversal) {
    advancePose(p, dt, false, true, false)
    p.sprint = damp(p.sprint, 0, 20, dt)
    p.strafe = damp(p.strafe, 0, 16, dt)
    p.landV = p.land = 0
    advanceTraversal(p, dt)
    return false
  }
  const stats = advancePose(p, dt, canAim, busy || run || p.slide > 0, hold)
  const decay = stats?.sprintMs && p.slot !== 1 ? release / stats.sprintMs : firing || p.fireBuffer ? 19 : 14
  p.sprint = damp(p.sprint, +run, run ? 10 : decay, dt)
  p.strafe = damp(p.strafe, dx * (run ? 0.68 : 1), 12, dt)
  p.glide = damp(p.glide, Number(p.slide > 0), p.slide ? 19 : 12, dt)
  p.landV += (-p.land * 255 - p.landV * 21) * dt
  p.land += p.landV * dt
  p.crouch = damp(p.crouch, +crouch, 14, dt)
  p.stamina = clamp(p.stamina + dt * (run ? -12 : p.slide || !p.ground ? 0 : 10), 0, p.maxStamina)
  const tilt = lean * 0.114 - p.strafe * 0.019 * (1 - 0.6 * p.aim) - p.glide * 0.09
  p.roll = damp(p.roll || 0, tilt, 11, dt)
  const load = carriedMass(p)
  const speed =
    (run
      ? character.sprint
      : crouch
        ? character.crouch
        : canAim
          ? (stats?.walkSpeed ?? 2.38)
          : character.walk) *
    (p.slot === 1 ? 1.16 : 1) *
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
  const landed = advanceVertical(p, boxes, dt)
  p.height = character.height - 0.58 * p.crouch - p.glide * 0.23
  // One full left/right cycle in 0.60 s at unloaded firearm sprint speed.
  // Follow distance so a heavy load or pushing into a wall slows the cycle.
  const rate = p.slot === 1 ? 2.83 - 0.73 * p.sprint : 2.22 - 0.69 * p.sprint
  p.phase += traveled * rate * (1 - p.glide * 0.85)
  p.bob = damp(
    p.bob,
    p.ground && traveled > 0.001 && !p.slide ? (0.56 + 0.44 * p.sprint) * (1 - p.aim * 0.83) : 0,
    12,
    dt,
  )
  return landed
}

// The landing surface, gravity and ceiling response are shared with autonomous actors.
export function advanceVertical(p, boxes, dt) {
  let landed = false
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
  return landed
}
