import { designOf } from './kitCatalog.js'
import { heldTier } from './simulation/weaponSlots.js'

// All channels share the same animation clock, in seconds. A cue starts on its
// leading edge. The short offset marks the loudest contact inside that sample.
const exchange = [
  // time, sound, gain, pan, peak delay, signed camera impulse
  [0.012, 'cloth', 0.49, -0.29],
  [0.166, 0, 0.54, -0.12, 0.035, -0.49],
  [0.378, 'cloth', 0.56, -0.46],
  [0.639, 1, 0.81, -0.3, 0.018, 0.65],
  [0.741, 2, 0.68, -0.2, 0.06, -0.58],
  [0.97, 3, 0.76, -0.32, 0.046, 0.44],
  [1.189, 4, 0.93, -0.09, 0.04, 1.12],
  [1.443, 'cloth', 0.54, -0.52],
  [1.744, 'cloth', 0.35, -0.31],
  [1.948, 5, 0.64, -0.16, 0.03, -0.54],
]
const empty = [
  [0.008, 'cloth', 0.54, -0.28],
  [0.136, 6, 0.64, -0.15, 0.02, -0.72],
  [0.296, 'cloth', 0.42, -0.47],
  [0.453, 7, 0.38, -0.51, 0.06, 0.13],
  [0.695, 8, 0.34, -0.43, 0.02, -0.14],
  [0.884, 'cloth', 0.65, -0.51],
  [1.104, 9, 0.47, -0.4, 0.01, 0.28],
  [1.186, 10, 0.63, -0.2, 0.016, -0.33],
  [1.307, 11, 0.96, -0.08, 0.036, 1.28],
  [1.521, 'cloth', 0.28, -0.25],
  [1.631, 12, 0.82, -0.19, 0.1, -0.83],
  [1.834, 'cloth', 0.51, -0.27],
  [2.146, 13, 0.46, -0.13, 0.019, 0.36],
]
// Rifle contacts share the pull, alignment and seating beats of the
// straight stroke. Delays account for the lead-in in each existing sound.
const rifleExchange = [
  [0.016, 'cloth', 0.44, -0.34],
  [0.33, 'cloth', 0.54, -0.41],
  [0.609, 0, 0.76, -0.19, 0.035, 0.61],
  [0.776, 1, 0.89, -0.28, 0.018, -0.79],
  [1.029, 2, 0.52, -0.21, 0.06, -0.51],
  [1.102, 3, 0.74, -0.18, 0.046, 0.45],
  [1.232, 4, 1, -0.09, 0.04, -1.08],
  [1.471, 'cloth', 0.67, -0.49],
  [1.758, 'cloth', 0.39, -0.28],
  [1.925, 5, 0.69, -0.15, 0.03, -0.15],
]
export const reloadLength = (dry) => (dry ? 2.25 : 2.09)
function rifleSlot(p) {
  const longGun = p.slot === 0 || p.slot === 3
  return longGun && designOf('weapon', heldTier(p.gear, p.slot))?.family === 'rifle'
}
function cues(p, rifle = rifleSlot(p)) {
  return p.reloadEmpty ? empty : rifle ? rifleExchange : exchange
}
export function advanceReload(p, dt, emit) {
  if (!p.reload) return false
  const before = (1 - p.reload) * p.reloadTime
  const time = before + dt
  p.reload = time >= p.reloadTime - 1e-9 ? 0 : 1 - time / p.reloadTime
  for (const [at, id, gain, pan] of cues(p)) {
    if (before + 1e-9 < at && time + 1e-9 >= at) emit(id, gain, pan)
  }
  return !p.reload
}

export function ramp(t, a, b) {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return u * u * (3 - 2 * u)
}
// Cubic interpolation with tangent limits at reversals. Uneven spacing lets a
// fast accent land exactly on a key without overshooting the next hand pose.
export function track(frames, t, out) {
  let j = 1
  while (j < frames.length - 1 && frames[j][0] < t) j++
  const b = frames[j - 1],
    c = frames[j],
    a = frames[j - 2] || b,
    d = frames[j + 1] || c
  const span = c[0] - b[0],
    u = Math.max(0, Math.min(1, (t - b[0]) / span))
  const s = u * u * (3 - 2 * u)
  for (let i = 1; i < c.length; i++) {
    const delta = c[i] - b[i]
    const left = (b[i] - a[i]) * delta > 0 ? ((c[i] - a[i]) * span) / (c[0] - a[0]) : 0
    const right = (d[i] - c[i]) * delta > 0 ? ((d[i] - b[i]) * span) / (d[0] - b[0]) : 0
    const lim = 2 * Math.abs(delta)
    out[i - 1] =
      b[i] +
      s * delta +
      u * (1 - u) * ((1 - u) * Math.max(-lim, Math.min(lim, left)) - u * Math.max(-lim, Math.min(lim, right)))
  }
  return out
}

// Slow transfer of weight between shoulders. The brief stops are added
// separately below, so a small fabric sound never shakes the whole frame.
const headA = [
  [0, 0, 0, 0],
  [0.143, -0.008, 0.002, -0.004],
  [0.339, 0.009, 0.008, -0.016],
  [0.574, 0.005, 0.006, -0.012],
  [0.902, -0.009, -0.004, 0.002],
  [1.103, -0.005, -0.008, 0.008],
  [1.193, -0.007, -0.006, 0.006],
  [1.285, 0.0105, 0.003, -0.011],
  [1.492, 0.003, 0.005, -0.009],
  [1.759, 0.0004, 0.001, -0.006],
  [1.967, -0.009, -0.004, 0.005],
  [2.061, 0.0017, 0.0008, -0.001],
  [2.09, 0, 0, 0],
]
const headB = [
  [0, 0, 0, 0],
  [0.078, -0.002, 0.001, -0.003],
  [0.21, 0.012, 0.01, -0.012],
  [0.41, 0.004, 0.006, -0.004],
  [0.656, 0.003, 0.003, -0.005],
  [0.934, -0.009, -0.007, -0.016],
  [1.169, -0.005, -0.005, -0.012],
  [1.302, -0.0075, -0.004, -0.01],
  [1.396, 0.011, 0.006, 0.009],
  [1.562, 0.003, 0.003, -0.005],
  [1.686, 0.006, -0.001, -0.008],
  [1.81, -0.011, -0.008, 0.012],
  [2.018, 0.004, 0.002, -0.004],
  [2.12, -0.003, 0.001, 0.002],
  [2.25, 0, 0, 0],
]

// Broad gaze motion from the background, independent of the front sight.
// The view dips on the draw, checks to the left on insertion, then rises.
const rifleHead = [
  [0, 0, 0, 0],
  [.09, -.002, .008, -.003],
  [.204, -.013, .026, -.009],
  [.304, -.014, .019, -.012],
  [.467, -.033, .001, .003],
  [.602, -.041, -.026, .018],
  [.684, -.044, -.029, .02],
  [.764, -.05, .006, .003],
  [.832, -.052, .036, -.011],
  [.93, -.052, .003, .01],
  [1.05, -.05, -.029, .025],
  [1.16, -.037, -.024, .021],
  [1.25, -.031, -.009, .013],
  [1.351, -.028, -.009, .014],
  [1.438, -.028, .001, .005],
  [1.554, -.035, .03, -.031],
  [1.626, -.036, .028, -.027],
  [1.774, -.039, .007, .001],
  [1.888, -.018, -.003, .006],
  [1.978, -.003, -.001, .001],
  [2.025, .001, 0, 0],
  [2.09, 0, 0, 0],
]

// Indexed by the contact sound. Sideways force at the receiver and delayed
// head rotation (pitch, yaw, roll in radians) have independent directions.
// Stereo panning is an audio cue and should not steer the player's view.
const rifleHits = [
  [.43, -.009, -.011, .012],
  [.67, .009, .013, -.014],
  [-.33, .01, -.008, .008],
  [-.24, -.009, .005, -.007],
  [.74, -.023, .014, .018],
  [-.16, .002, -.002, -.002],
  // Empty reload uses its own drop, seat and action timing.
  [-.42, -.011, -.006, .01],
  [.07, .001, 0, 0],
  [-.1, -.002, .001, .001],
  [-.3, .007, -.005, .006],
  [.25, -.006, .005, -.005],
  [.78, .022, .013, -.017],
  [-.66, -.017, -.012, .014],
  [.08, .0015, .001, -.001],
]

// Finite impulse response. Only one return past equilibrium: no fixed
// frequency buzz. The hands brake on the audio peak and the heavier head
// catches up later. At low frame rates each lobe still spans a full frame.
function beat(t, attack, peak, stop) {
  return ramp(t, attack, peak) - ramp(t, peak, stop)
}
export function reloadMotion(p, scale, out) {
  out.fill(0)
  if (!p.reload) return out
  const t = (1 - p.reload) * p.reloadTime
  const rifle = rifleSlot(p)
  const events = cues(p, rifle)
  track(p.reloadEmpty ? headB : rifle ? rifleHead : headA, t, out)
  let impact = 0,
    side = 0,
    nod = 0,
    turn = 0,
    roll = 0,
    fov = 0
  for (const [at, id, , pan, delay, weight] of events) {
    if (!weight) continue
    const age = t - at - delay
    if (age < -0.09 || age > 0.232) continue
    const hit = rifle && rifleHits[id]
    const drive = beat(age, -0.029, 0.004, 0.061) - 0.26 * beat(age, 0.061, 0.096, 0.184)
    const hand = drive - 0.16 * beat(age, -0.09, -0.044, -0.029)
    impact += weight * hand
    const response = beat(age, 0, 0.037, 0.103) - 0.23 * beat(age, 0.103, 0.141, 0.232)
    if (hit) {
      side += hand * hit[0]
      nod += response * hit[1]
      turn += response * hit[2]
      roll += response * hit[3]
      fov += response * hit[1] * 11
    } else {
      const direction = pan < -0.18 ? 1 : -1
      const head = response * weight * Math.min(1, Math.abs(weight) ** 1.58)
      side += weight * hand * direction
      nod += head * 0.0161
      turn += head * direction * 0.0078
      roll -= head * (0.0087 - 0.0032 * direction)
      fov += head * 0.135
    }
  }
  const fade = 1 - ramp(t, p.reloadTime - 0.083, p.reloadTime)
  out[0] = (out[0] + nod * fade) * scale
  out[1] = (out[1] + turn * fade) * scale
  out[2] = (out[2] + roll * fade) * scale
  out[3] = fov * scale * fade
  out[4] = impact * fade
  out[5] = side * fade
  return out
}

// Add a short, soft body only under accented samples. Bake into the local
// decoded buffer so pitch variation, cancellation and room effects all share
// the original sound's clock. The stored reference audio is never modified.
export function contactResonance(samples, sampleRate, id) {
  const cue = exchange.find((row) => row[1] === id) || empty.find((row) => row[1] === id)
  if (!cue || Math.abs(cue[5]) < 0.64) return
  const peak = cue[4]
  const strength = Math.min(1, Math.abs(cue[5]) ** 2)
  const start = Math.floor((peak - 0.0035) * sampleRate)
  let warmth = 0
  for (let i = start; i < samples.length; i++) {
    const t = (i - start) / sampleRate
    const envelope =
      ramp(t, 0, 0.0035) * Math.exp(-38 * t) * (1 - ramp(i, samples.length - 240, samples.length - 1))
    const phase = 2 * Math.PI * (77 * t + 0.97 * (1 - Math.exp(-71 * t)))
    warmth += (samples[i] - warmth) * 0.067
    const low = 0.21 * Math.sin(phase) + 0.065 * Math.sin(phase * 1.83 + 0.18)
    samples[i] = samples[i] * (1 - 0.085 * envelope * strength) + strength * envelope * (low + warmth * 0.36)
  }
}
