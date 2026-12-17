import { DEFAULT_INSPECTION, heldDesign, performanceFor, clipLength, motionTime, responseFor } from './weaponPerformance.js'
import { heldTier } from './simulation/weaponSlots.js'
import { gameStats } from './simulation/gameStats.js'
import { buildImpulse, sampleImpulse } from './simulation/recoil.js'

// All timing is in seconds. The simulation clock, not the display refresh, owns cadence.
const sat = (x) => Math.min(1, Math.max(0, x))
const smooth = (x) => sat(x) ** 2 * (3 - 2 * sat(x))
export const BEAT = 0.074
export const INSPECTION = DEFAULT_INSPECTION
export const SWING_SECONDS = 0.42
export const SPRINT_GATE = 0.36
const profile = (gear, active, slot) =>
  heldTier(gear,slot) ? gameStats(gear, active, slot) : null
// The starter's 811/min display rounds an exact 74 ms animation cycle.
const period = (stats) => (!stats?.rpm || stats.rpm === 811 ? BEAT : 60 / stats.rpm)
export const cadence = (gear, moduleOn = false, slot = 0) => period(profile(gear, moduleOn, slot))

export function actionState(gear) {
  const focusMax = profile(gear, false, gear?.weapon ? 0 : gear?.secondary ? 3 : 2)?.holdSeconds ?? 0
  return {
    shots: [],
    lastShot: -10,
    burst: 0,
    twist: 0,
    lift: 0,
    kick: 0,
    recoil: 0,
    lateral: 0,
    bloom: 0,
    shake: 0,
    flash: 0,
    inspecting: 0,
    inspectWeight: 0,
    inspectTurn: 0,
    inspectAge: 0,
    inspectRelease: 0,
    aimPhase: 0,
    aimClock: 0,
    focus: 0,
    focusMax,
    focusLeft: focusMax,
    focusLocked: false,
    reloadEmpty: false,
    reloadTime: 0,
    fireBuffer: 0,
  }
}
export function inspect(p) {
  if (p.swing > 0 || p.traversal || p.switching || p.heal || p.reload || p.sprint > 0.1 || p.aim > 0.15) return false
  if (p.inspecting > 0) {
    p.inspecting = 0
    return false
  }
  // Finish a short interruption before starting another wrist arc.
  if (p.inspectWeight > 0) return false
  p.inspectAge = 0
  p.inspectKind = performanceFor(heldDesign(p.gear, p.slot))
  p.inspecting = clipLength(p.inspectKind)
  return true
}

// Also evaluated on a disposable render snapshot between simulation ticks.
// On interruption keep the current wrist angle and phase until the blend ends.
export function advanceInspection(p, dt, interrupt = false) {
  if (interrupt || p.swing > 0 || p.traversal || p.switching || p.heal || p.reload) p.inspecting = 0
  if (p.inspecting > 0) {
    p.inspecting = p.inspecting <= dt + 1e-9 ? 0 : p.inspecting - dt
    const age = clipLength(p.inspectKind) - p.inspecting
    p.inspectAge = age
    p.inspectWeight = smooth(age / 0.376) * smooth(p.inspecting / 0.398)
    p.inspectTurn = p.inspectKind === 'ak' ? smooth((age - 2.88) / 0.53) : smooth((motionTime(p.inspectKind,age) - 2.265) / 0.422)
    p.inspectRelease = p.inspectWeight
  } else {
    p.inspectWeight = Math.max(0, p.inspectWeight - dt * 9)
  }
  if (!p.inspectWeight && !p.inspecting) p.inspectAge = p.inspectTurn = p.inspectRelease = 0
}
function advanceFocus(p, dt, aim, hold, limit, settled) {
  // Keep the fraction already spent across inventory changes and module toggles.
  // A temporary empty slot must not erase that fraction.
  if (limit > 0 && limit !== p.focusMax) {
    p.focusLeft = p.focusMax > 0 ? limit * sat(p.focusLeft / p.focusMax) : limit
    p.focusMax = limit
  }
  if (!hold) p.focusLocked = false
  const canFocus = limit > 0 && aim && p.slot !== 1 && !p.switching && !p.reload && !p.heal && !p.slide
  if (canFocus && p.aimPhase >= 1 && hold && !p.focusLocked && p.focusLeft > 0) {
    // A single step may straddle the end of the aim transition. Only the
    // settled fraction consumes reserve, including at low render rates.
    p.focusLeft = Math.max(0, p.focusLeft - settled)
    p.focus = Math.min(sat(p.focus + settled / 0.16), sat(p.focusLeft / 0.13))
    if (p.focusLeft <= 1e-8) {
      p.focusLeft = p.focus = 0
      p.focusLocked = true
    }
  } else {
    const recovering = canFocus ? Math.max(0, dt - p.focus * 0.13) : dt
    p.focus = canFocus ? sat(p.focus - dt / 0.13) : 0
    // Recovery cannot overlap a live focus effect. A held key never restarts
    // the action after exhaustion, including during a view or item switch.
    if (recovering && p.focusLeft < p.focusMax)
      p.focusLeft = Math.min(p.focusMax, p.focusLeft + recovering * 0.8)
  }
}
export function advancePose(p, dt, aim, interrupt, hold = false) {
  p.aimClock = ((p.aimClock || 0) + dt) % 60
  const stats = profile(p.gear, p.moduleOn, p.slot)
  advanceInspection(p, dt, interrupt || aim)
  const duration = (stats?.adsMs ?? 202) / 1000
  const untilSettled = (1 - p.aimPhase) * duration
  p.aimPhase = aim && dt + 1e-9 >= untilSettled ? 1 : sat(p.aimPhase + (aim ? dt / duration : -dt / 0.174))
  p.aim = smooth(p.aimPhase)
  advanceFocus(p, dt, aim, hold, stats?.holdSeconds, Math.max(0, dt - untilSettled))
  return stats
}
export function advanceTrigger(p, dt, held, queued) {
  // Carry only the portion of this step that crossed a cooldown. A new
  // input after an idle step should never be dated a whole tick earlier.
  p.wait = p.wait > 0 ? Math.max(-dt, p.wait - dt) : 0
  if (queued) {
    const transition = p.sprint > SPRINT_GATE && p.slot !== 1 ? (profile(p.gear, p.moduleOn, p.slot)?.sprintMs ?? 0) : 0
    p.fireBuffer = Math.max(0.126, transition / 1000 + dt)
  } else p.fireBuffer = Math.max(0, p.fireBuffer - dt)
  if (!held && !p.fireBuffer) {
    p.wait = Math.max(0, p.wait)
    return false
  }
  if (p.traversal || p.switching || p.heal || p.reload || p.swing > 0) {
    p.fireBuffer = 0
    return false
  }
  if (p.sprint > SPRINT_GATE + 1e-9 || p.inspectWeight > 0.16 || p.wait > 1e-7) return false
  p.fireBuffer = 0
  return true
}
export function pulse(p, now, ordinal) {
  const stats = profile(p.gear, p.moduleOn, p.slot)
  const beat = period(stats)
  const remaining = now - p.lastShot < beat + 0.042 ? Math.min(0, p.wait) : 0
  const start = now + remaining
  const design = heldDesign(p.gear, p.slot)
  const lead = start - p.lastShot > 0.198 || p.shotSlot !== p.slot || design !== p.shotDesign
  p.burst = lead ? 1 : p.burst + 1
  p.lastShot = start
  p.shotSlot = p.slot
  p.shotDesign = design
  p.wait = beat + remaining
  const n = p.burst
  // Snapshot the existing animation's gains. Later changes affect new pulses
  // without discontinuities in the tail of a pulse that is already visible.
  const control = 1 - (p.focus || 0) * (1 - (stats?.holdControl ?? 1))
  const shot = {
    start,
    response: responseFor(p.shotDesign),
    power: (lead ? 1.1 : 0.91) + 0.074 * Math.sin(n * 4.27),
    aim: p.aim ?? 0,
    vertical: (stats?.kickV ?? 1) * control,
    horizontal: (stats?.kickH ?? 1) * control,
    shake: stats?.shake ?? 1,
  }
  buildImpulse(p, shot, beat, ordinal ?? n)
  p.shots.push(shot)
}
// The fast pose, slow shoulder lift, and optical-center movement use different envelopes.
// Superimposing recent pulses lets the gun settle continuously even when input stops mid-burst.
export function sample(p, now, prune = true) {
  let travel = 0,
    settle = 0,
    kick = 0,
    twist = 0,
    lift = 0,
    up = 0,
    pan = 0,
    shake = 0
  const live = p.shots
  while (prune && live.length && now - live[0].start > 0.84) live.shift()
  for (const e of live) {
    const t = Math.max(0, now - e.start) + 0.01
    const attack = Math.sin(45 * t) * Math.exp(-26.7 * t) * 2.15 * e.power
    const shoulder = (1 - Math.exp(-45 * t)) * Math.exp(-10 * t)
    const [strength, speed, inertia] = e.response ?? responseFor(-1)
    const dt = t * speed
    travel += strength * Math.sin(45 * dt) * Math.exp(-26.7 * dt) * 2.15 * e.power * e.vertical
    settle += inertia * (1 - Math.exp(-45 * dt)) * Math.exp(-10 * dt) * 0.64 * e.vertical
    kick += attack * e.vertical
    twist += e.side * (attack * 0.84 + shoulder * 0.42) * e.horizontal
    lift += shoulder * 0.64 * e.vertical
    up += attack * (0.0036 - e.aim * 0.0015) * e.vertical
    pan += e.side * attack * (0.0038 - e.aim * 0.0018) * e.horizontal
    shake += e.side * attack * 0.006 * e.shake
  }
  p.travel = travel
  p.settle = settle
  p.kick = kick
  p.twist = twist
  p.lift = lift
  sampleImpulse(p, now)
  p.recoil += up
  p.lateral += pan
  p.shake = shake
  p.flash = Math.max(0, 0.036 - (now - p.lastShot))
}
