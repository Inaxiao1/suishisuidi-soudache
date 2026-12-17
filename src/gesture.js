import { inspectionEvents, clipLength, heldDesign } from './weaponPerformance.js'
import { meleeCamera } from './meleeMotion.js'
import { sample, advanceInspection, INSPECTION, SWING_SECONDS } from './action.js'
import { ramp, track, reloadMotion } from './reload.js'

// Only the movement tick can emit a sound. Repainting the same pose, pausing
// or replaying network prediction never starts another sleeve sound.
const sleeve = [
  [0.092, 0.39, -0.33],
  [0.326, 0.19, 0.14],
  [2.282, 0.48, 0.24],
  [2.556, 0.23, -0.17],
  [4.218, 0.46, -0.25],
  [4.46, 0.26, -0.34],
]
// Times after the first report on the two manual-action recordings.
// The fixed tick emits each sound once. The render sampler can seek the
// same mechanism freely without replaying it or altering ammunition.
const cycleKeys = {
  bolt: [[.392,22,.48,.26],[.792,23,.4,.19]],
  pump: [[.343,20,.52,-.12],[.531,21,.49,-.17]],
}
function mechanism(p, now) {
  if (p.lastShot <= 0 || now - p.lastShot > 1.12 || p.slot !== p.shotSlot ||
      p.reload || p.heal || p.switching || p.inspectWeight || p.traversal) return
  const id = heldDesign(p.gear,p.slot)
  if (p.shotDesign!==id) return
  if (id===16 || id===19) return 'pump'
  if (id>=8 && id<=10) return 'bolt'
}
export function mechanismSound(p, now, dt, emit) {
  const cues=cycleKeys[mechanism(p,now)]
  if (!cues) return
  const elapsed=now-p.lastShot
  for(const [at,index,level,pan] of cues)
    if(elapsed-dt+1e-9<at && elapsed+1e-9>=at)emit(14+index,level,pan)
}
export function inspectionSound(before, p, emit) {
  if (!(before > 0 && p.inspecting > 0)) return
  const cues = inspectionEvents[p.inspectKind]
  const from = clipLength(p.inspectKind) - before
  if (cues) {
    for (const [at, sample, gain, pan] of cues)
      if (from + 1e-9 < at && p.inspectAge + 1e-9 >= at) emit(14 + sample, gain, pan)
  } else {
    for (const [at, gain, pan] of sleeve)
      if (from + 1e-9 < at && p.inspectAge + 1e-9 >= at) emit('cloth', gain, pan)
  }
}

// The gaze trails the shoulder, taking a softer, shorter path. Long keys
// leave room for regular breathing, with no per-frame camera noise.
// time, pitch, yaw, roll
const gaze = [
  [0, 0, 0, 0],
  [0.134, -0.0036, 0.0012, 0.002],
  [0.422, 0.0142, 0.0067, -0.012],
  [0.739, 0.0093, 0.0047, -0.0082],
  [1.449, 0.0068, -0.0033, -0.0046],
  [2.071, 0.0097, -0.0056, -0.0091],
  [2.331, 0.0116, -0.0027, -0.0118],
  [2.548, -0.0125, 0.0079, 0.0017],
  [2.774, -0.0041, 0.0117, 0.0136],
  [3.084, -0.006, 0.0081, 0.0089],
  [3.816, -0.0033, 0.0051, 0.0066],
  [4.231, -0.0062, 0.0072, 0.0093],
  [4.398, -0.0147, 0.0037, 0.0044],
  [4.568, 0.0027, -0.0023, -0.0014],
  [INSPECTION, 0, 0, 0],
]

// One sampler per local view. Scratch channels live for one render only.
// Sample the gap between ticks on the copy, without changing the player's
// timers, movement, view angles, sound events or authoritative inventory.
export function createGestureSampler() {
  const impact = new Float64Array(6)
  const look = new Float64Array(3)
  const body = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, tuck: 0, reach: 0 }
  const stow = { owner: null }
  return (p, time, fraction, strideRate, scale) => {
    const q = { ...p }
    if (fraction > 0) {
      if (p.shots?.length) sample(q, time + fraction, false)
      if (p.inspecting || p.inspectWeight) advanceInspection(q, fraction)
      if (p.reload && p.reloadTime) q.reload = Math.max(0, p.reload - fraction / p.reloadTime)
      if (p.switching > 0) q.switching = Math.max(0, p.switching - fraction / 0.34)
      if (p.swing > 0) q.swing = Math.max(0, p.swing - fraction / SWING_SECONDS)
      q.phase += strideRate * fraction
    }
    q.bob *= scale
    q.land *= scale
    q.strafe *= scale
    q.swayX *= scale
    q.swayY *= scale
    q.viewTime = time + fraction
    q.mechanism = mechanism(q,q.viewTime)
    if (!q.inspecting && q.inspectRelease) {
      // Preserve the original interruption/input gate in the simulation.
      q.inspectWeight = q.inspectRelease * ramp(q.inspectWeight, 0, q.inspectRelease)
    }
    // If a swap interrupts a gesture, let the arm descend from the last
    // displayed pose instead of flashing back to its rest position.
    q.reloadBlend = 1
    if (q.reload) {
      stow.owner = p
      stow.reload = q.reload
      stow.reloadEmpty = q.reloadEmpty
      stow.reloadTime = q.reloadTime
    } else if (q.switching > 0.5 && q.slot !== 1 && stow.owner === p) {
      q.reloadBlend = ramp(q.switching, 0.56, 1)
      q.reload = stow.reload
      q.reloadEmpty = stow.reloadEmpty
      q.reloadTime = stow.reloadTime
    } else {
      stow.owner = null
    }
    reloadMotion(q, scale * q.reloadBlend, impact)
    q.jolt = impact[4]
    q.nudge = impact[5]
    q.head = impact
    const inspecting = q.inspectWeight || 0
    const t = q.viewTime
    const elapsed = q.reloadTime * (1 - q.reload)
    const exchanging = q.reload
      ? ramp(elapsed, 0, 0.21) * ramp(q.reloadTime - elapsed, 0, 0.26) * q.reloadBlend
      : 0
    const weight = inspecting + exchanging * (1 - inspecting)

    // The rib cage moves more vertically, while the weight shifts between
    // the shoulders on a slower, separate cycle. Walking never freezes either.
    const shift = Math.sin(1.29 * t + 0.72) + 0.29 * Math.sin(2.47 * t - 0.23)
    const inhale = Math.sin(1.69 * t) + 0.18 * Math.sin(3.38 * t - 0.54)
    q.drift = scale * shift
    q.breath = scale * inhale
    const step = q.phase
    if (q.slot === 1) {
      const run = q.bob * q.sprint
      meleeCamera(1 - (q.swing || 0), look)
      impact[0] += scale * look[0] + 0.0026 * run * Math.sin(step * 2 - 0.64)
      impact[1] += scale * look[1] + 0.0032 * run * Math.sin(step - 0.18)
      impact[2] += scale * look[2] + 0.006 * run * Math.cos(step - 0.41)
    }
    if (!weight) return q
    const shoulder = Math.cos(1.69 * t - 0.38)
    const sway = weight * (0.72 + 0.28 * inspecting)
    const stride = Math.cos(step - 0.18) * q.bob
    const fall = Math.sin(2 * step - 0.64) * q.bob
    body.x =
      sway *
      (scale * (0.0084 * shift + 0.0024 * shoulder) + 0.011 * stride - 0.012 * q.strafe + q.swayX * 0.67)
    body.y =
      sway * (scale * (0.0078 * inhale - 0.0025 * shift) - 0.008 * fall + q.swayY * 0.63 + q.land * 0.021)
    body.z = sway * (0.0074 * shoulder * scale + 0.008 * stride - 0.002 * fall)
    body.pitch =
      sway *
      (scale * (0.012 * inhale + 0.006 * shift) +
        0.012 * Math.cos(2 * step - 0.37) * q.bob -
        q.land * 0.03 +
        q.swayY * 0.8)
    body.yaw = sway * (scale * (0.018 * shift - 0.004 * inhale) + 0.009 * stride - 0.015 * q.strafe + q.swayX)
    body.roll = sway * (scale * (0.021 * shift - 0.008 * shoulder) + 0.02 * stride - 0.019 * q.strafe)
    body.tuck = inspecting * (1 - q.inspectTurn)
    body.reach = inspecting * q.inspectTurn
    q.shoulder = body

    const age = q.inspectAge || 0
    track(gaze, age * INSPECTION / clipLength(q.inspectKind), look)
    const events = inspectionEvents[q.inspectKind]
    if (events) for (const [at,, gain, pan] of events) {
      const dt = age - at - 0.052
      if (dt < 0 || dt > .26) continue
      const force = gain * Math.exp(-16 * dt) * Math.sin(48 * dt)
      look[0] += .0075 * force
      look[2] += .02 * pan * force
    }
    impact[0] += scale * (inspecting * look[0] + sway * 0.0037 * Math.sin(1.69 * t - 0.4))
    impact[1] += scale * (inspecting * look[1] + sway * 0.0035 * Math.sin(1.29 * t + 0.38))
    impact[2] += scale * (inspecting * look[2] + sway * 0.003 * shift)
    return q
  }
}
