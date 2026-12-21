// Pure JavaScript DSP foley synthesis (zero DOM / WebGL / Three.js dependencies).
// Generates short, physically grounded, band-limited buffers once on mixer startup
// so footsteps, UI detents, combat cues, casings, crackles, stingers and ambient beds
// sound warm and tactile rather than raw white noise or pitch-gliding sine waves.

export const STEP_SURFACES = ['step', 'gravel', 'turf', 'timber', 'grate', 'splash']

const TAU = Math.PI * 2

export function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function clampFreq(sr, freq) {
  return Math.max(20, Math.min(sr * 0.45, freq))
}

function pinkNoise(length, rand) {
  const out = new Float32Array(length)
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
  for (let i = 0; i < length; i++) {
    const white = rand() * 2 - 1
    b0 = 0.99886 * b0 + white * 0.0555179
    b1 = 0.99332 * b1 + white * 0.0750759
    b2 = 0.96900 * b2 + white * 0.1538520
    b3 = 0.86650 * b3 + white * 0.3104856
    b4 = 0.55000 * b4 + white * 0.5329522
    b5 = -0.7616 * b5 - white * 0.0168980
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11
    b6 = white * 0.115926
  }
  return out
}

function biquadCoeffs(sr, type, freq, q) {
  const f = clampFreq(sr, freq)
  const w0 = (TAU * f) / sr
  const cos = Math.cos(w0)
  const sin = Math.sin(w0)
  const alpha = sin / (2 * Math.max(0.05, q))
  const a0 = 1 + alpha
  let b0, b1, b2
  if (type === 'lowpass') {
    b0 = (1 - cos) * 0.5
    b1 = 1 - cos
    b2 = b0
  } else if (type === 'highpass') {
    b0 = (1 + cos) * 0.5
    b1 = -(1 + cos)
    b2 = b0
  } else {
    // Constant-0dB-peak bandpass
    b0 = alpha
    b1 = 0
    b2 = -alpha
  }
  return [b0 / a0, b1 / a0, b2 / a0, (-2 * cos) / a0, (1 - alpha) / a0]
}

export function biquad(input, sr, type, freq, q = 0.707) {
  const [b0, b1, b2, a1, a2] = biquadCoeffs(sr, type, freq, q)
  const out = new Float32Array(input.length)
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (let i = 0; i < input.length; i++) {
    const x0 = input[i]
    const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    out[i] = y0
    x2 = x1
    x1 = x0
    y2 = y1
    y1 = y0
  }
  return out
}

function biquadSweep(input, sr, type, freqAt, q = 0.707) {
  const out = new Float32Array(input.length)
  const block = 32
  let b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (let i = 0; i < input.length; i++) {
    if ((i & (block - 1)) === 0) {
      ;[b0, b1, b2, a1, a2] = biquadCoeffs(sr, type, freqAt(i / input.length), q)
    }
    const x0 = input[i]
    const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    out[i] = y0
    x2 = x1
    x1 = x0
    y2 = y1
    y1 = y0
  }
  return out
}

function mixInto(dst, src, startIdx, gain = 1) {
  const start = Math.max(0, startIdx | 0)
  const end = Math.min(dst.length, start + src.length)
  for (let i = start; i < end; i++) {
    dst[i] += src[i - start] * gain
  }
}

export function addDampedMode(out, startSec, sr, freq, decaySec, amp, phase = 0, attackSec = 0.002) {
  const start = Math.max(0, Math.floor(startSec * sr))
  const limit = Math.min(out.length, start + Math.ceil((decaySec * 5 + attackSec) * sr))
  const w = (TAU * Math.min(freq, sr * 0.45)) / sr
  const atk = Math.max(1, Math.floor(attackSec * sr))
  const dec = Math.max(1e-5, decaySec)
  for (let i = start; i < limit; i++) {
    const n = i - start
    const t = n / sr
    const env = (n < atk ? n / atk : 1) * Math.exp(-t / dec)
    out[i] += Math.sin(w * n + phase) * env * amp
  }
}

export function addGrain(out, startSec, sr, freq, q, durSec, amp, rand) {
  const len = Math.max(8, Math.floor(durSec * sr))
  const raw = pinkNoise(len, rand)
  const filt = biquad(raw, sr, 'bandpass', freq, q)
  const start = Math.max(0, Math.floor(startSec * sr))
  const atk = Math.max(2, Math.floor(len * 0.16))
  for (let i = 0; i < len && start + i < out.length; i++) {
    const u = i / len
    const env = (i < atk ? i / atk : Math.exp(-(i - atk) / Math.max(1, len * 0.28))) * Math.sin(Math.PI * Math.min(1, u)) ** 0.35
    out[start + i] += filt[i] * env * amp
  }
}

function addEnvelopeNoise(out, startSec, sr, durSec, type, freq, q, amp, attackFrac, decayTau, rand) {
  const len = Math.max(16, Math.floor(durSec * sr))
  const raw = pinkNoise(len, rand)
  const filt = biquad(raw, sr, type, freq, q)
  const start = Math.max(0, Math.floor(startSec * sr))
  const atk = Math.max(2, Math.floor(len * attackFrac))
  for (let i = 0; i < len && start + i < out.length; i++) {
    const t = i / sr
    const env = (i < atk ? 0.5 - 0.5 * Math.cos((Math.PI * i) / atk) : 1) * Math.exp(-t / decayTau)
    out[start + i] += filt[i] * env * amp
  }
}

function gentleDcBlock(buf) {
  let x1 = 0, y1 = 0
  for (let i = 0; i < buf.length; i++) {
    const x0 = buf[i]
    const y0 = x0 - x1 + 0.995 * y1
    buf[i] = y0
    x1 = x0
    y1 = y0
  }
}

export function normalizeAndFade(buf, sr, targetPeak, fadeInMs = 1.5, fadeOutMs = 4) {
  const cap = Math.min(0.95, Math.max(0.01, targetPeak))
  gentleDcBlock(buf)
  let peak = 0
  for (let i = 0; i < buf.length; i++) {
    const v = Math.tanh(buf[i] * 1.15)
    buf[i] = v
    const a = Math.abs(v)
    if (a > peak) peak = a
  }
  const scale = peak > 1e-6 ? cap / peak : 0
  const fadeIn = Math.min(buf.length >> 1, Math.max(1, Math.floor((fadeInMs / 1000) * sr)))
  const fadeOut = Math.min(buf.length >> 1, Math.max(1, Math.floor((fadeOutMs / 1000) * sr)))
  for (let i = 0; i < buf.length; i++) {
    let g = scale
    if (i < fadeIn) g *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeIn)
    if (i >= buf.length - fadeOut) {
      const k = buf.length - 1 - i
      g *= 0.5 - 0.5 * Math.cos((Math.PI * k) / fadeOut)
    }
    buf[i] *= g
  }
  return buf
}

function footstepTailTame(buf, sr, cutoff = 3800) {
  const shaped = biquad(buf, sr, 'lowpass', cutoff, 0.65)
  buf.set(shaped)
}

export function makeStepBuffer(sr, variant = 0) {
  const rand = mulberry32(1013 + variant * 7919)
  const len = Math.floor(sr * 0.095)
  const out = new Float32Array(len)
  const tune = 0.92 + (variant % 5) * 0.04 + (rand() - 0.5) * 0.05
  // Heel strike: damped low-mid concrete thud
  addEnvelopeNoise(out, 0, sr, 0.048, 'bandpass', 105 * tune, 0.85, 1.55, 0.06, 0.015, rand)
  addDampedMode(out, 0, sr, 88 * tune, 0.018, 0.28, rand() * TAU, 0.0025)
  addEnvelopeNoise(out, 0.001, sr, 0.032, 'bandpass', 360 * tune, 0.95, 0.52, 0.1, 0.01, rand)
  // Rubber sole toe-roll scuff
  const toe = 0.026 + (rand() - 0.5) * 0.008
  addEnvelopeNoise(out, toe, sr, 0.055, 'bandpass', 980 * tune, 0.9, 0.42, 0.22, 0.018, rand)
  addEnvelopeNoise(out, toe + 0.006, sr, 0.042, 'bandpass', 2250 * tune, 1.15, 0.16, 0.2, 0.013, rand)
  footstepTailTame(out, sr, 3600)
  return normalizeAndFade(out, sr, 0.42, 1.8, 7)
}

export function makeGravelBuffer(sr, variant = 0) {
  const rand = mulberry32(2029 + variant * 6131)
  const len = Math.floor(sr * 0.125)
  const out = new Float32Array(len)
  const tune = 0.93 + (variant % 5) * 0.035
  // Soft heel weight + dry earth crunch
  addEnvelopeNoise(out, 0, sr, 0.055, 'bandpass', 95 * tune, 0.8, 1.25, 0.08, 0.018, rand)
  addEnvelopeNoise(out, 0.004, sr, 0.085, 'bandpass', 620 * tune, 0.75, 0.46, 0.16, 0.026, rand)
  // Micro-pebble grains scattered through heel settle and toe roll
  const count = 14 + Math.floor(rand() * 5)
  for (let i = 0; i < count; i++) {
    const t = 0.008 + rand() * 0.087
    const f = 1400 + rand() * 2300
    const amp = (0.18 + rand() * 0.26) * (1 - 0.45 * (t / 0.1))
    addGrain(out, t, sr, f, 2.2 + rand() * 1.4, 0.006 + rand() * 0.008, amp, rand)
  }
  footstepTailTame(out, sr, 4100)
  return normalizeAndFade(out, sr, 0.44, 1.8, 8)
}

export function makeTurfBuffer(sr, variant = 0) {
  const rand = mulberry32(3041 + variant * 5119)
  const len = Math.floor(sr * 0.115)
  const out = new Float32Array(len)
  const tune = 0.92 + (variant % 5) * 0.04
  // Soft soil thump
  addEnvelopeNoise(out, 0, sr, 0.06, 'lowpass', 135 * tune, 0.7, 1.4, 0.14, 0.022, rand)
  addDampedMode(out, 0, sr, 72 * tune, 0.022, 0.2, rand() * TAU, 0.004)
  // Velvety narrow-band grass brush (no 5kHz hiss)
  addEnvelopeNoise(out, 0.012, sr, 0.086, 'bandpass', 1650 * tune, 1.05, 0.36, 0.24, 0.028, rand)
  addEnvelopeNoise(out, 0.028, sr, 0.068, 'bandpass', 2150 * tune, 1.2, 0.18, 0.3, 0.022, rand)
  footstepTailTame(out, sr, 3200)
  return normalizeAndFade(out, sr, 0.36, 2.2, 9)
}

export function makeTimberBuffer(sr, variant = 0) {
  const rand = mulberry32(4057 + variant * 4391)
  const len = Math.floor(sr * 0.115)
  const out = new Float32Array(len)
  const tune = 0.9 + (variant % 5) * 0.05 + (rand() - 0.5) * 0.04
  // Hollow plank cavity resonance (4 damped modes, zero pitch sweep)
  addDampedMode(out, 0, sr, 134 * tune, 0.048, 0.44, rand() * TAU, 0.002)
  addDampedMode(out, 0, sr, 248 * tune, 0.04, 0.32, rand() * TAU, 0.0018)
  addDampedMode(out, 0.001, sr, 415 * tune, 0.032, 0.18, rand() * TAU, 0.0015)
  addDampedMode(out, 0.001, sr, 680 * tune, 0.024, 0.11, rand() * TAU, 0.0015)
  // Boot heel knock + toe scuff
  addEnvelopeNoise(out, 0, sr, 0.034, 'bandpass', 320 * tune, 1.0, 0.9, 0.06, 0.011, rand)
  addEnvelopeNoise(out, 0.027 + rand() * 0.008, sr, 0.052, 'bandpass', 1050 * tune, 0.95, 0.28, 0.2, 0.018, rand)
  footstepTailTame(out, sr, 3500)
  return normalizeAndFade(out, sr, 0.44, 1.5, 8)
}

export function makeGrateBuffer(sr, variant = 0) {
  const rand = mulberry32(5077 + variant * 3571)
  const len = Math.floor(sr * 0.13)
  const out = new Float32Array(len)
  const tune = 0.92 + (variant % 5) * 0.04 + (rand() - 0.5) * 0.03
  // Crisp boot strike on steel grating
  addEnvelopeNoise(out, 0, sr, 0.035, 'bandpass', 420 * tune, 0.9, 0.85, 0.05, 0.011, rand)
  addEnvelopeNoise(out, 0, sr, 0.045, 'bandpass', 1750 * tune, 0.95, 0.36, 0.08, 0.014, rand)
  // 5 restrained inharmonic plate/bar modes
  const modes = [
    [310, 0.062, 0.24],
    [565, 0.052, 0.18],
    [920, 0.044, 0.12],
    [1490, 0.036, 0.08],
    [2310, 0.028, 0.045],
  ]
  for (const [f, d, a] of modes) {
    addDampedMode(out, 0.0005, sr, f * tune * (0.97 + rand() * 0.06), d, a, rand() * TAU, 0.0012)
  }
  addEnvelopeNoise(out, 0.032 + rand() * 0.006, sr, 0.048, 'bandpass', 1420 * tune, 1.0, 0.22, 0.18, 0.016, rand)
  footstepTailTame(out, sr, 4200)
  return normalizeAndFade(out, sr, 0.45, 1.2, 8)
}

export function makeSplashBuffer(sr, variant = 0) {
  const rand = mulberry32(6089 + variant * 2909)
  const len = Math.floor(sr * 0.2)
  const out = new Float32Array(len)
  const tune = 0.92 + (variant % 5) * 0.04
  // Submerged boot push
  addEnvelopeNoise(out, 0, sr, 0.085, 'bandpass', 260 * tune, 0.85, 1.2, 0.18, 0.028, rand)
  // Organic water surge (bandpass, smooth rise/fall, zero sine bloop)
  addEnvelopeNoise(out, 0.014, sr, 0.155, 'bandpass', 980 * tune, 0.72, 0.78, 0.22, 0.052, rand)
  addEnvelopeNoise(out, 0.025, sr, 0.145, 'bandpass', 1550 * tune, 0.95, 0.34, 0.26, 0.045, rand)
  // Micro-droplet grains
  const drops = 9 + Math.floor(rand() * 4)
  for (let i = 0; i < drops; i++) {
    const t = 0.022 + rand() * 0.145
    addGrain(out, t, sr, 950 + rand() * 1550, 2.5 + rand() * 1.5, 0.007 + rand() * 0.01, 0.14 + rand() * 0.14, rand)
  }
  footstepTailTame(out, sr, 3900)
  return normalizeAndFade(out, sr, 0.46, 2.5, 12)
}

export function makeLandBuffer(sr, variant = 0) {
  const rand = mulberry32(7103 + variant * 2383)
  const len = Math.floor(sr * 0.145)
  const out = new Float32Array(len)
  const tune = 0.94 + (variant % 5) * 0.03
  // Dual-boot heavy impact + slight stagger
  addEnvelopeNoise(out, 0, sr, 0.095, 'lowpass', 155 * tune, 0.75, 1.85, 0.06, 0.032, rand)
  addDampedMode(out, 0, sr, 68 * tune, 0.042, 0.46, rand() * TAU, 0.003)
  addEnvelopeNoise(out, 0.004, sr, 0.055, 'bandpass', 490 * tune, 0.85, 0.72, 0.08, 0.018, rand)
  addEnvelopeNoise(out, 0.016, sr, 0.075, 'bandpass', 920 * tune, 0.95, 0.28, 0.18, 0.024, rand)
  // Subtle tactical gear / cloth settle
  addEnvelopeNoise(out, 0.028, sr, 0.095, 'bandpass', 1650 * tune, 1.1, 0.14, 0.28, 0.032, rand)
  footstepTailTame(out, sr, 3600)
  return normalizeAndFade(out, sr, 0.56, 1.5, 10)
}

export function makeHitBuffer(sr) {
  const rand = mulberry32(8111)
  const len = Math.floor(sr * 0.055)
  const out = new Float32Array(len)
  // Crisp tactical hitmarker: 2ms high-mid snap + tight kevlar thwack
  addEnvelopeNoise(out, 0, sr, 0.016, 'bandpass', 2500, 1.25, 1.25, 0.08, 0.0045, rand)
  addEnvelopeNoise(out, 0, sr, 0.036, 'bandpass', 380, 1.0, 1.15, 0.08, 0.012, rand)
  addDampedMode(out, 0, sr, 290, 0.014, 0.22, 0.2, 0.001)
  return normalizeAndFade(out, sr, 0.54, 0.8, 5)
}

export function makeKillBuffer(sr) {
  const rand = mulberry32(9127)
  const len = Math.floor(sr * 0.19)
  const out = new Float32Array(len)
  // Layered crisp armor-break double-thwack
  addEnvelopeNoise(out, 0, sr, 0.04, 'bandpass', 420, 0.95, 1.2, 0.06, 0.013, rand)
  addEnvelopeNoise(out, 0, sr, 0.022, 'bandpass', 2600, 1.2, 0.95, 0.08, 0.006, rand)
  addEnvelopeNoise(out, 0.018, sr, 0.05, 'bandpass', 640, 0.9, 0.82, 0.08, 0.016, rand)
  // Restrained dark-metallic confirmation (low mix)
  addDampedMode(out, 0.004, sr, 587.3, 0.082, 0.17, 0.1, 0.003)
  addDampedMode(out, 0.006, sr, 880, 0.065, 0.11, 0.4, 0.003)
  addDampedMode(out, 0.002, sr, 148, 0.048, 0.18, 0, 0.002)
  const shaped = biquad(out, sr, 'lowpass', 3800, 0.65)
  return normalizeAndFade(shaped, sr, 0.6, 0.9, 10)
}

export function makeHurtBuffer(sr) {
  const rand = mulberry32(10141)
  const len = Math.floor(sr * 0.175)
  const out = new Float32Array(len)
  // Tight chest/vest thump + dry kevlar slap
  addEnvelopeNoise(out, 0, sr, 0.125, 'lowpass', 170, 0.85, 2.0, 0.05, 0.042, rand)
  addDampedMode(out, 0, sr, 74, 0.055, 0.52, 0.15, 0.003)
  addEnvelopeNoise(out, 0, sr, 0.05, 'bandpass', 920, 0.85, 0.92, 0.08, 0.017, rand)
  addEnvelopeNoise(out, 0.012, sr, 0.075, 'bandpass', 480, 0.9, 0.45, 0.15, 0.025, rand)
  const shaped = biquad(out, sr, 'lowpass', 3000, 0.65)
  return normalizeAndFade(shaped, sr, 0.66, 1.2, 10)
}

export function makeSlashBuffer(sr) {
  const rand = mulberry32(11159)
  const len = Math.floor(sr * 0.165)
  const raw = pinkNoise(len, rand)
  const body = biquadSweep(raw, sr, 'bandpass', (u) => 360 + Math.sin(u * Math.PI) * 1090, 1.05)
  const shimmer = biquadSweep(pinkNoise(len, rand), sr, 'bandpass', (u) => 1900 + Math.sin(u * Math.PI) * 1400, 1.8)
  const out = new Float32Array(len)
  for (let i = 0; i < len; i++) {
    const u = i / len
    const env = Math.sin(u * Math.PI) ** 1.45 * (1 - 0.25 * u)
    out[i] = (body[i] * 1.4 + shimmer[i] * 0.22) * env
  }
  return normalizeAndFade(out, sr, 0.46, 3, 12)
}

export function makeSlideBuffer(sr) {
  const rand = mulberry32(12163)
  const len = Math.floor(sr * 0.5)
  const out = new Float32Array(len)
  // Initial knee/hip drop thump
  addEnvelopeNoise(out, 0, sr, 0.085, 'lowpass', 180, 0.8, 1.25, 0.08, 0.026, rand)
  addDampedMode(out, 0, sr, 84, 0.032, 0.22, 0, 0.003)
  // Textured cloth + grit deceleration
  const raw = pinkNoise(len, rand)
  const drag = biquadSweep(raw, sr, 'bandpass', (u) => 1180 - 680 * u * u, 0.72)
  for (let i = 0; i < len; i++) {
    const u = i / len
    const mod = 0.82 + 0.18 * Math.sin(u * 29 + Math.sin(u * 11) * 1.3)
    const env = Math.min(1, u / 0.07) * (1 - u) ** 1.35
    out[i] += drag[i] * env * mod * 1.15
  }
  for (let i = 0; i < 24; i++) {
    const t = 0.02 + rand() * 0.36
    const decay = 1 - t / 0.48
    addGrain(out, t, sr, 1200 + rand() * 2100, 2.0 + rand() * 1.4, 0.009 + rand() * 0.012, 0.12 * decay, rand)
  }
  footstepTailTame(out, sr, 3700)
  return normalizeAndFade(out, sr, 0.42, 3, 24)
}

export function makeOpenBuffer(sr) {
  const rand = mulberry32(13177)
  const len = Math.floor(sr * 0.24)
  const out = new Float32Array(len)
  // Metallic latch release click at 0ms
  addEnvelopeNoise(out, 0, sr, 0.02, 'bandpass', 2100, 1.4, 0.85, 0.08, 0.006, rand)
  addDampedMode(out, 0.001, sr, 1180, 0.018, 0.18, 0.2, 0.001)
  addDampedMode(out, 0.001, sr, 2420, 0.012, 0.11, 0.8, 0.001)
  // Hollow case / lid lift at ~70ms
  addEnvelopeNoise(out, 0.068, sr, 0.12, 'bandpass', 360, 0.85, 0.72, 0.18, 0.04, rand)
  addDampedMode(out, 0.07, sr, 205, 0.045, 0.16, 0, 0.004)
  addEnvelopeNoise(out, 0.082, sr, 0.13, 'bandpass', 1150, 1.0, 0.24, 0.28, 0.044, rand)
  const shaped = biquad(out, sr, 'lowpass', 3800, 0.65)
  return normalizeAndFade(shaped, sr, 0.44, 1.5, 14)
}

export function makePickupBuffer(sr) {
  const rand = mulberry32(14197)
  const len = Math.floor(sr * 0.125)
  const out = new Float32Array(len)
  // Soft nylon pouch brush
  addEnvelopeNoise(out, 0, sr, 0.085, 'bandpass', 1350, 0.85, 0.64, 0.22, 0.028, rand)
  addEnvelopeNoise(out, 0.012, sr, 0.06, 'bandpass', 680, 0.9, 0.38, 0.2, 0.02, rand)
  // Subtle warm muted mechanical detent (zero arcade coin beep)
  addDampedMode(out, 0.042, sr, 620, 0.02, 0.18, 0.1, 0.002)
  addDampedMode(out, 0.042, sr, 1240, 0.013, 0.09, 0.5, 0.0015)
  const shaped = biquad(out, sr, 'lowpass', 3500, 0.65)
  return normalizeAndFade(shaped, sr, 0.34, 2, 10)
}

export function makeHealBuffer(sr) {
  const rand = mulberry32(15217)
  const len = Math.floor(sr * 0.38)
  const out = new Float32Array(len)
  // Wrapper / velcro micro-crinkle (0..120ms)
  for (let i = 0; i < 16; i++) {
    const t = 0.005 + rand() * 0.115
    addGrain(out, t, sr, 1450 + rand() * 1900, 2.2 + rand() * 1.4, 0.007 + rand() * 0.008, 0.18 + rand() * 0.16, rand)
  }
  addEnvelopeNoise(out, 0.015, sr, 0.11, 'bandpass', 1650, 0.9, 0.28, 0.22, 0.036, rand)
  // Warm bandage pull / cloth wrap (140..360ms)
  addEnvelopeNoise(out, 0.135, sr, 0.215, 'bandpass', 760, 0.78, 0.68, 0.24, 0.072, rand)
  addEnvelopeNoise(out, 0.185, sr, 0.165, 'bandpass', 1520, 0.95, 0.24, 0.3, 0.055, rand)
  const shaped = biquad(out, sr, 'lowpass', 3600, 0.65)
  return normalizeAndFade(shaped, sr, 0.36, 3, 20)
}

export function makeTickBuffer(sr) {
  const rand = mulberry32(16223)
  const len = Math.floor(sr * 0.048)
  const out = new Float32Array(len)
  // Crisp watch / telemetry detent click
  addEnvelopeNoise(out, 0, sr, 0.01, 'bandpass', 2200, 1.5, 0.65, 0.1, 0.003, rand)
  addDampedMode(out, 0.001, sr, 1150, 0.015, 0.3, 0.1, 0.0012)
  addDampedMode(out, 0.001, sr, 580, 0.012, 0.14, 0.4, 0.0012)
  return normalizeAndFade(out, sr, 0.34, 0.8, 5)
}

export function makeCalibrateBuffer(sr) {
  const rand = mulberry32(17239)
  const len = Math.floor(sr * 0.105)
  const out = new Float32Array(len)
  // Safe tumbler click + subtle brass lock detent
  addEnvelopeNoise(out, 0, sr, 0.016, 'bandpass', 1900, 1.5, 0.7, 0.1, 0.0045, rand)
  addDampedMode(out, 0.002, sr, 420, 0.018, 0.18, 0.2, 0.0015)
  addDampedMode(out, 0.014, sr, 980, 0.036, 0.22, 0.1, 0.002)
  addDampedMode(out, 0.014, sr, 1470, 0.028, 0.12, 0.6, 0.002)
  const shaped = biquad(out, sr, 'lowpass', 3600, 0.65)
  return normalizeAndFade(shaped, sr, 0.36, 0.8, 8)
}

export function makeUiClickBuffer(sr) {
  const rand = mulberry32(18251)
  const len = Math.floor(sr * 0.02)
  const out = new Float32Array(len)
  addEnvelopeNoise(out, 0, sr, 0.007, 'bandpass', 1450, 1.2, 0.55, 0.15, 0.0022, rand)
  addDampedMode(out, 0, sr, 520, 0.006, 0.28, 0, 0.001)
  return normalizeAndFade(out, sr, 0.2, 0.8, 3.5)
}

export function makeMenuTickBuffer(sr) {
  const rand = mulberry32(19267)
  const len = Math.floor(sr * 0.026)
  const out = new Float32Array(len)
  // Mechanical optic turret detent click
  addEnvelopeNoise(out, 0, sr, 0.009, 'bandpass', 2100, 1.4, 0.62, 0.1, 0.0028, rand)
  addDampedMode(out, 0, sr, 880, 0.009, 0.24, 0.15, 0.001)
  addDampedMode(out, 0, sr, 1850, 0.006, 0.16, 0.6, 0.001)
  return normalizeAndFade(out, sr, 0.28, 0.7, 3.5)
}

export function makeCasingBuffer(sr, variant = 0) {
  const rand = mulberry32(20287 + variant * 1973)
  const len = Math.floor(sr * 0.22)
  const out = new Float32Array(len)
  const tune = 0.94 + (variant % 4) * 0.04 + (rand() - 0.5) * 0.03
  const bounces = [
    [0, 1.0],
    [0.078 + rand() * 0.012, 0.58],
    [0.138 + rand() * 0.015, 0.3],
  ]
  for (const [t, g] of bounces) {
    addDampedMode(out, t, sr, 2900 * tune, 0.011, 0.18 * g, rand() * TAU, 0.0007)
    addDampedMode(out, t, sr, 4450 * tune, 0.009, 0.13 * g, rand() * TAU, 0.0007)
    addDampedMode(out, t, sr, 6100 * tune, 0.007, 0.07 * g, rand() * TAU, 0.0006)
    addGrain(out, t, sr, 3600 * tune, 1.8, 0.0045, 0.14 * g, rand)
  }
  return normalizeAndFade(out, sr, 0.26, 0.6, 8)
}

export function makeCrackleBuffer(sr, variant = 0) {
  const rand = mulberry32(21293 + variant * 1721)
  const len = Math.floor(sr * 0.085)
  const out = new Float32Array(len)
  const snaps = 2 + (variant % 2)
  for (let i = 0; i < snaps; i++) {
    const t = i * 0.022 + rand() * 0.02
    addGrain(out, t, sr, 1800 + rand() * 2400, 2.8 + rand() * 1.4, 0.0035 + rand() * 0.0035, 0.45 + rand() * 0.3, rand)
  }
  addEnvelopeNoise(out, 0, sr, 0.075, 'lowpass', 240, 0.75, 0.26, 0.25, 0.028, rand)
  return normalizeAndFade(out, sr, 0.32, 1, 8)
}

function addWarmTone(out, startSec, sr, freq, durSec, amp, detune = 1) {
  const start = Math.max(0, Math.floor(startSec * sr))
  const len = Math.min(out.length - start, Math.floor(durSec * sr))
  const f = freq * detune
  const atk = Math.max(8, Math.floor(0.045 * sr))
  const rel = Math.max(16, Math.floor(durSec * 0.58 * sr))
  for (let i = 0; i < len; i++) {
    const t = i / sr
    const a = i < atk ? 0.5 - 0.5 * Math.cos((Math.PI * i) / atk) : 1
    const r = i > len - rel ? ((len - i) / rel) ** 1.65 : 1
    // Gentle filtered-brass-like harmonic blend (fundamental + soft 2nd/3rd)
    const ph = TAU * f * t
    const sig = Math.sin(ph) * 0.7 + Math.sin(ph * 2 + 0.12) * 0.2 + Math.sin(ph * 3 + 0.24) * 0.07
    out[start + i] += sig * a * r * amp
  }
}

export function makeStingerBuffer(sr, kind = 'start') {
  const specs = {
    start: { dur: 1.15, notes: [[0, 146.83, 1.05, 0.24], [0.09, 220, 0.98, 0.2], [0.18, 293.66, 0.92, 0.17], [0, 73.42, 1.08, 0.22]], lp: 1150 },
    win: { dur: 1.38, notes: [[0, 196, 1.25, 0.22], [0.08, 246.94, 1.18, 0.18], [0.16, 293.66, 1.12, 0.17], [0.24, 392, 1.08, 0.15], [0, 98, 1.3, 0.22]], lp: 1450 },
    lose: { dur: 1.32, notes: [[0, 164.81, 1.16, 0.22], [0.12, 146.83, 1.12, 0.2], [0.24, 123.47, 1.04, 0.19], [0, 65.41, 1.24, 0.24]], lp: 820 },
  }
  const spec = specs[kind] ?? specs.start
  const len = Math.floor(sr * spec.dur)
  const left = new Float32Array(len)
  const right = new Float32Array(len)
  const rand = mulberry32(kind === 'win' ? 31013 : kind === 'lose' ? 32027 : 33041)
  for (const [t, freq, d, amp] of spec.notes) {
    addWarmTone(left, t, sr, freq, d, amp, 0.9965)
    addWarmTone(right, t + 0.008, sr, freq, d, amp, 1.0035)
  }
  // Subtle warm air breath underneath
  const airL = biquad(pinkNoise(len, rand), sr, 'bandpass', 520, 0.65)
  const airR = biquad(pinkNoise(len, rand), sr, 'bandpass', 540, 0.65)
  for (let i = 0; i < len; i++) {
    const u = i / len
    const env = Math.sin(Math.min(1, u / 0.15) * Math.PI * 0.5) * (1 - u) ** 1.8
    left[i] += airL[i] * env * 0.06
    right[i] += airR[i] * env * 0.06
  }
  const outL = biquad(left, sr, 'lowpass', spec.lp, 0.65)
  const outR = biquad(right, sr, 'lowpass', spec.lp, 0.65)
  normalizeAndFade(outL, sr, 0.32, 8, 60)
  normalizeAndFade(outR, sr, 0.32, 8, 60)
  return [outL, outR]
}

export function makeAmbientNoise(sr, seconds = 7) {
  const len = Math.max(1024, Math.floor(sr * seconds))
  const fade = Math.min(len >> 2, Math.floor(sr * 0.6))
  const gen = (seed) => {
    const rand = mulberry32(seed)
    const raw = pinkNoise(len + fade, rand)
    // Gentle high-cut keeps the bed warm and airy without fatiguing hiss
    const warm = biquad(raw, sr, 'lowpass', 4800, 0.6)
    const out = new Float32Array(len)
    out.set(warm.subarray(0, len))
    // Equal-power crossfade tail into head for a seamless loop
    for (let i = 0; i < fade; i++) {
      const a = i / fade
      const wHead = Math.sin(a * Math.PI * 0.5)
      const wTail = Math.cos(a * Math.PI * 0.5)
      out[i] = warm[i] * wHead + warm[len + i] * wTail
    }
    return out
  }
  return [gen(41017), gen(42029)]
}

export function buildFoleyBank(sr) {
  const v5 = (fn) => [0, 1, 2, 3, 4].map((i) => fn(sr, i))
  const v4 = (fn) => [0, 1, 2, 3].map((i) => fn(sr, i))
  return {
    step: v5(makeStepBuffer),
    gravel: v5(makeGravelBuffer),
    turf: v5(makeTurfBuffer),
    timber: v5(makeTimberBuffer),
    grate: v5(makeGrateBuffer),
    splash: v5(makeSplashBuffer),
    land: v5(makeLandBuffer),
    casing: v4(makeCasingBuffer),
    crackle: v4(makeCrackleBuffer),
    hit: makeHitBuffer(sr),
    kill: makeKillBuffer(sr),
    hurt: makeHurtBuffer(sr),
    slash: makeSlashBuffer(sr),
    slide: makeSlideBuffer(sr),
    open: makeOpenBuffer(sr),
    pickup: makePickupBuffer(sr),
    heal: makeHealBuffer(sr),
    tick: makeTickBuffer(sr),
    calibrate: makeCalibrateBuffer(sr),
    ui: makeUiClickBuffer(sr),
    menu: makeMenuTickBuffer(sr),
    start: makeStingerBuffer(sr, 'start'),
    win: makeStingerBuffer(sr, 'win'),
    lose: makeStingerBuffer(sr, 'lose'),
    ambient: makeAmbientNoise(sr, 7),
  }
}
