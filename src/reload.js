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
export const reloadLength = (dry) => (dry ? 2.25 : 2.09)
const cues = (dry) => (dry ? empty : exchange)
export function advanceReload(p, dt, emit) {
  if (!p.reload) return false
  const before = (1 - p.reload) * p.reloadTime
  const time = before + dt
  p.reload = time >= p.reloadTime - 1e-9 ? 0 : 1 - time / p.reloadTime
  for (const [at, id, gain, pan] of cues(p.reloadEmpty)) {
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
  track(p.reloadEmpty ? headB : headA, t, out)
  let impact = 0,
    side = 0,
    nod = 0,
    turn = 0
  for (const [at, , , pan, delay, weight] of cues(p.reloadEmpty)) {
    if (!weight) continue
    const age = t - at - delay
    if (age < -0.09 || age > 0.232) continue
    const direction = pan < -0.18 ? 1 : -1
    const drive = beat(age, -0.029, 0.004, 0.061) - 0.26 * beat(age, 0.061, 0.096, 0.184)
    const hand = weight * (drive - 0.16 * beat(age, -0.09, -0.044, -0.029))
    impact += hand
    side += hand * direction
    const attention = Math.min(1, Math.abs(weight) ** 1.58)
    const response = beat(age, 0, 0.037, 0.103) - 0.23 * beat(age, 0.103, 0.141, 0.232)
    const head = response * weight * attention
    nod += head
    turn += head * direction
  }
  const fade = 1 - ramp(t, p.reloadTime - 0.083, p.reloadTime)
  out[0] = (out[0] + 0.0161 * nod * fade) * scale
  out[1] = (out[1] + 0.0078 * turn * fade) * scale
  out[2] = (out[2] - (0.0087 * nod - 0.0032 * turn) * fade) * scale
  out[3] = 0.135 * nod * scale * fade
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
