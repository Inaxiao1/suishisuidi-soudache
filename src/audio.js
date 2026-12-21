import { heldDesign, shotIds, shotSource } from './weaponPerformance.js'
import { contactResonance } from './reload.js'
import { sourcePan } from './acoustics.js'
import { waterCourt } from './canalDistrict.js'
import { spring } from './oasis.js'
import { channels, channelAt, services, outer } from './valley.js'
import { falls } from './gorge.js'
import { ferryAt, landing } from './coast.js'
import { cadence } from './action.js'
import { STEP_SURFACES, buildFoleyBank } from './audioFoley.js'

const hearths = services.filter((site) => site[3] === 'camp').map(([x, z, , , q]) => [x + Math.sin(q * Math.PI * 0.5) * 3.61, z + Math.cos(q * Math.PI * 0.5) * 3.61])
const INCOMING_SHOT_POOL = [0, 1, 2, 12]
const FOOTSTEP_SET = new Set(STEP_SURFACES)

function toAudioBuffer(ctx, data) {
  if (Array.isArray(data)) {
    const buf = ctx.createBuffer(data.length, data[0].length, ctx.sampleRate)
    for (let ch = 0; ch < data.length; ch++) buf.getChannelData(ch).set(data[ch])
    return buf
  }
  const buf = ctx.createBuffer(1, data.length, ctx.sampleRate)
  buf.getChannelData(0).set(data)
  return buf
}

function report(ctx, room) {
  const rate = ctx.sampleRate
  const out = ctx.createBuffer(2, Math.ceil(rate * (room ? 0.52 : 0.79)), rate)
  // Shared dry transient with independent early reflections in each channel.
  const dry = new Float32Array(out.length)
  let bass = 0,
    low = 0,
    body = 0,
    prev = 0
  const pitch = 0.974 + Math.random() * 0.055
  for (let i = 0; i < out.length; i++) {
    const t = i / rate,
      src = Math.random() * 2 - 1
    bass += (src - bass) * 0.026
    low += (src - low) * 0.123
    body += (src - body) * 0.474
    const punch = Math.sin(6.283 * pitch * (66 * t + 2.4 * (1 - Math.exp(-86 * t))))
    const edge = (src - prev) * 0.38 * Math.exp(-t * 440)
    prev = src
    const snap = body * 0.83 * Math.exp(-t * 118) + edge
    const thump = (bass * 2.43 + punch * 0.76) * Math.exp(-t * 38)
    const grit = (low - bass) * 2.22 * Math.exp(-t * 46)
    dry[i] = Math.tanh((snap + thump + grit) * 1.7) * 0.86
  }
  for (let ch = 0; ch < 2; ch++) {
    let diffuse = 0,
      tail = 0
    const taps = room
      ? [
          [0.013, 0.31],
          [0.024, 0.28],
          [0.049, 0.19],
          [0.072, 0.12],
          [0.111, 0.07],
        ]
      : [
          [0.046, 0.17],
          [0.087, 0.129],
          [0.141, 0.083],
          [0.232, 0.062],
          [0.291, 0.04],
        ]
    const samples = taps.map(([dt, vol]) => [Math.round(rate * (dt + Math.random() * 0.006)), vol])
    const data = out.getChannelData(ch)
    for (let i = 0; i < data.length; i++) {
      const t = i / rate
      diffuse += (Math.random() * 2 - 1 - diffuse) * 0.11
      tail += (diffuse - tail) * 0.054
      let a = dry[i]
      for (const [offset, v] of samples) if (i >= offset) a += v * dry[i - offset]
      const echo = (0.55 * diffuse + 1.15 * tail) * Math.exp(-t * (room ? 10 : 7.6)) * (1 - Math.exp(-47 * t))
      data[i] = 0.79 * Math.tanh(a + echo * (room ? 1.52 : 0.91))
    }
  }
  return out
}

// Trimmed, gated contact sounds from the supplied reference, plus original
// synthesized fabric noise. The packed game loads the same PCM bank offline.
function textile(c) {
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * 0.278), c.sampleRate)
  const data = buf.getChannelData(0)
  let thud = 0,
    warm = 0,
    fine = 0,
    mod = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / data.length
    const n = Math.random() * 2 - 1
    thud += (n - thud) * 0.016
    warm += (n - warm) * 0.116
    fine += (n - fine) * 0.54
    mod += (Math.random() * 2 - 1 - mod) * 0.002
    const rub = Math.sin(Math.PI * t) ** 1.6 * (0.65 + Math.min(0.68, Math.abs(mod) * 9))
    data[i] = rub * ((warm - thud) * 0.51 + (fine - warm) * 0.14 + thud * 0.61)
  }
  return buf
}
export class Mixer {
  async preload() {
    const bank = async (name) => {
      const res = await fetch(globalThis.spillwayAssets?.[name] || 'assets/' + name)
      if (!res.ok) throw Error('无法载入动作音效')
      return new Int16Array(await res.arrayBuffer())
    }
    const [pcm, handling] = await Promise.all([bank('contacts.bin'), bank('handling.bin')])
    this.pcm = pcm
    this.handling = handling
  }
  start(volume) {
    if (this.ctx) {
      this.ctx.resume()
      this.volume(volume)
      return
    }
    const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' }))
    const stride = 3840
    this.contacts = this.pcm
      ? Array.from({ length: this.pcm.length / stride }, (_, i) => {
          const b = c.createBuffer(1, stride, 24000)
          const dst = b.getChannelData(0)
          for (let j = 0; j < stride; j++) dst[j] = this.pcm[i * stride + j] / 32768
          contactResonance(dst, b.sampleRate, i)
          return b
        })
      : []
    // Short, gated one-shots from the supplied footage. Keep their
    // original pitch and mix the existing room response underneath.
    this.shots = new Map()
    if (this.handling) {
      let offset = 0
      const read = (length) => {
        const sample = c.createBuffer(1, length, 32000)
        const dst = sample.getChannelData(0)
        for (let j = 0; j < length; j++) dst[j] = this.handling[offset++] / 32768
        return sample
      }
      for (const id of shotIds) this.shots.set(id, read(9600))
      if ((this.handling.length - offset) % 5760) throw Error('武器动作音轨长度有误')
      while (offset < this.handling.length) this.contacts.push(read(5760))
    }
    this.fabric = textile(c)
    // Build pure-DSP foley bank once per AudioContext.
    const bank = buildFoleyBank(c.sampleRate)
    this.foley = {}
    for (const [key, value] of Object.entries(bank)) {
      if (key === 'ambient') continue
      if (Array.isArray(value) && !(value[0] instanceof Float32Array)) {
        this.foley[key] = value.map((v) => toAudioBuffer(c, v))
      } else if (Array.isArray(value) && ['start', 'win', 'lose'].includes(key)) {
        this.foley[key] = toAudioBuffer(c, value)
      } else if (Array.isArray(value)) {
        this.foley[key] = value.map((v) => toAudioBuffer(c, v))
      } else {
        this.foley[key] = toAudioBuffer(c, value)
      }
    }
    this.lastVariant = new Map()
    this.incomingCursor = 0

    // Mastering chain: subsonic cleanup -> gentle air shelf -> transparent safety limiter.
    this.master = c.createGain()
    const subClean = c.createBiquadFilter()
    subClean.type = 'highpass'
    subClean.frequency.value = 28
    subClean.Q.value = 0.7
    const tameAir = c.createBiquadFilter()
    tameAir.type = 'highshelf'
    tameAir.frequency.value = 6800
    tameAir.gain.value = -2.5
    const limiter = (this.output = c.createDynamicsCompressor())
    limiter.threshold.value = -5
    limiter.knee.value = 6
    limiter.ratio.value = 6
    limiter.attack.value = 0.003
    limiter.release.value = 0.14
    this.master.connect(subClean).connect(tameAir).connect(limiter).connect(c.destination)

    // Sub-buses keep footsteps comfortably below gunshots and prevent harsh build-up.
    this.sfxBus = c.createGain()
    this.sfxBus.gain.value = 1.0
    this.sfxBus.connect(this.master)

    this.stepBus = c.createGain()
    this.stepBus.gain.value = 0.62
    const stepTone = c.createBiquadFilter()
    stepTone.type = 'lowpass'
    stepTone.frequency.value = 5400
    stepTone.Q.value = 0.55
    this.stepBus.connect(stepTone).connect(this.master)

    this.foleyBus = c.createGain()
    this.foleyBus.gain.value = 0.72
    this.foleyBus.connect(this.master)

    this.ambienceBus = c.createGain()
    this.ambienceBus.gain.value = 0.85
    this.ambienceBus.connect(this.master)

    this.volume(volume)
    this.clips = [0, 1].map((inside) => Array.from({ length: 3 }, () => report(c, inside)))

    // Retain mono white noise buffer for backward compatibility with play(..., noise=true).
    const noise = (this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate))
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

    // Seamless stereo pink-weighted ambient noise bed (no loop click, no bright hiss).
    this.ambientNoise = toAudioBuffer(c, bank.ambient)
    const wind = c.createBufferSource()
    wind.buffer = this.ambientNoise
    wind.loop = true
    const air = c.createBiquadFilter()
    air.type = 'lowpass'
    air.frequency.value = 360
    const lfo = c.createOscillator(),
      amount = c.createGain()
    lfo.frequency.value = 0.14
    amount.gain.value = 110
    lfo.connect(amount).connect(air.frequency)
    lfo.start()
    this.ambience = c.createGain()
    this.ambience.gain.value = 0
    wind.connect(air).connect(this.ambience).connect(this.ambienceBus)
    wind.start()

    this.river = c.createGain()
    this.river.gain.value = 0
    const rush = c.createBiquadFilter()
    rush.type = 'bandpass'
    rush.frequency.value = 780
    rush.Q.value = 0.6
    wind.connect(rush).connect(this.river).connect(this.ambienceBus)

    const spray = c.createBiquadFilter()
    spray.type = 'bandpass'
    spray.frequency.value = 2200
    spray.Q.value = 0.85
    this.spray = c.createGain()
    this.spray.gain.value = 0
    this.sprayDirection = c.createStereoPanner()
    wind.connect(spray).connect(this.spray).connect(this.sprayDirection).connect(this.ambienceBus)

    this.surf = c.createGain()
    this.surf.gain.value = 0
    this.surf.connect(this.ambienceBus)
    const swell = c.createBiquadFilter()
    swell.type = 'lowpass'
    swell.frequency.value = 420
    wind.connect(swell).connect(this.surf)

    // Muffled diesel ferry rumble (low-passed so no naked sine harmonics escape).
    const engine = (this.ship = c.createGain())
    engine.gain.value = 0
    const engineLP = c.createBiquadFilter()
    engineLP.type = 'lowpass'
    engineLP.frequency.value = 180
    engineLP.Q.value = 0.7
    engine.connect(engineLP).connect(this.ambienceBus)
    for (const f of [36, 48, 73, 96.4, 121.1]) {
      const tone = c.createOscillator()
      tone.frequency.value = f
      tone.connect(engine)
      tone.start()
    }

    // Filtered tunnel ventilation air rumble instead of buzzing sine organ.
    this.duct = c.createGain()
    this.duct.gain.value = 0
    this.duct.connect(this.ambienceBus)
    const ductAir = c.createBiquadFilter()
    ductAir.type = 'bandpass'
    ductAir.frequency.value = 115
    ductAir.Q.value = 1.4
    wind.connect(ductAir).connect(this.duct)
    const ductSub = c.createOscillator()
    const ductSubGain = c.createGain()
    const ductSubLP = c.createBiquadFilter()
    ductSub.frequency.value = 58
    ductSubLP.type = 'lowpass'
    ductSubLP.frequency.value = 90
    ductSubGain.gain.value = 0.08
    ductSub.connect(ductSubLP).connect(ductSubGain).connect(this.duct)
    ductSub.start()
  }
  pickVariant(name) {
    const entry = this.foley?.[name]
    if (!entry) return null
    if (!Array.isArray(entry)) return entry
    if (entry.length <= 1) return entry[0]
    const prev = this.lastVariant.get(name)
    let idx = Math.floor(Math.random() * entry.length)
    if (idx === prev) idx = (idx + 1 + Math.floor(Math.random() * (entry.length - 1))) % entry.length
    this.lastVariant.set(name, idx)
    return entry[idx]
  }
  playBuffer(buffer, { bus = this.sfxBus, gain = 1, pan = 0, rate = 1, delay = 0, lowpass = 0, bandpass = 0, indoorSend = false } = {}) {
    const c = this.ctx
    if (!c || !buffer) return
    const src = c.createBufferSource()
    src.buffer = buffer
    src.playbackRate.value = Math.max(0.25, Math.min(4, rate))
    const vol = c.createGain()
    vol.gain.value = Math.max(0, gain)
    let head = src
    if (bandpass > 0) {
      const bp = c.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = Math.max(40, Math.min(c.sampleRate * 0.45, bandpass))
      bp.Q.value = 0.85
      head.connect(bp)
      head = bp
    }
    if (lowpass > 0) {
      const lp = c.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = Math.max(80, Math.min(c.sampleRate * 0.45, lowpass))
      lp.Q.value = 0.65
      head.connect(lp)
      head = lp
    }
    const spatial = c.createStereoPanner()
    spatial.pan.value = Math.min(1, Math.max(-1, pan))
    const target = bus || this.master
    head.connect(vol).connect(spatial).connect(target)
    if (indoorSend) {
      const dly = c.createDelay(0.06)
      const tone = c.createBiquadFilter()
      const mix = c.createGain()
      dly.delayTime.value = 0.024
      tone.type = 'lowpass'
      tone.frequency.value = 2100
      mix.gain.value = 0.11
      spatial.connect(dly).connect(tone).connect(mix).connect(target)
    }
    const at = c.currentTime + Math.max(0, delay)
    src.start(at)
  }
  playHorn(hz, endHz, length, power, delay, pan) {
    const c = this.ctx
    if (!c) return
    const t = c.currentTime + delay
    const osc = c.createOscillator()
    const lp = c.createBiquadFilter()
    const env = c.createGain()
    const spatial = c.createStereoPanner()
    lp.type = 'lowpass'
    lp.frequency.value = 520
    lp.Q.value = 0.7
    spatial.pan.value = Math.min(1, Math.max(-1, pan))
    env.gain.setValueAtTime(0.0001, t)
    env.gain.linearRampToValueAtTime(Math.max(0.0002, power), t + 0.08)
    env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.12, length))
    osc.frequency.setValueAtTime(Math.max(20, hz), t)
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endHz), t + length * 0.9)
    osc.connect(lp).connect(env).connect(spatial).connect(this.ambienceBus)
    osc.start(t)
    osc.stop(t + length + 0.03)
  }
  // Distant birds with soft attack, gentle vibrato and air-absorption lowpass.
  birds(now, level) {
    const ctx = this.ctx
    const where = ctx.createStereoPanner()
    where.pan.value = Math.random() * 1.6 - 0.8
    const airLP = ctx.createBiquadFilter()
    airLP.type = 'lowpass'
    airLP.frequency.value = 3000
    airLP.Q.value = 0.6
    airLP.connect(where).connect(this.ambienceBus)
    const base = 1650 + Math.random() * 1150
    const phrase =
      Math.random() < 0.51
        ? [
            [0, 0.145, 1, 1.24, 1.09],
            [0.19, 0.21, 1.26, 1.44, 0.89],
            [0.45, 0.115, 0.94, 1.08, 0.91],
          ]
        : [
            [0, 0.11, 1.12, 1.32, 1.06],
            [0.175, 0.23, 1.16, 0.82, 0.88],
          ]
    for (const [offset, length, a, b, c] of phrase) {
      const voice = ctx.createOscillator(),
        vibrato = ctx.createOscillator(),
        vibDepth = ctx.createGain(),
        env = ctx.createGain(),
        t = now + offset
      voice.frequency.setValueAtTime(base * a, t)
      voice.frequency.exponentialRampToValueAtTime(base * b, t + length * 0.52)
      voice.frequency.exponentialRampToValueAtTime(base * c, t + length)
      vibrato.frequency.value = 18 + Math.random() * 8
      vibDepth.gain.value = 22 + Math.random() * 18
      vibrato.connect(vibDepth).connect(voice.frequency)
      env.gain.setValueAtTime(0.0001, t)
      env.gain.linearRampToValueAtTime(Math.max(0.0002, level), t + 0.028)
      env.gain.exponentialRampToValueAtTime(0.0001, t + length)
      voice.connect(env).connect(airLP)
      voice.start(t)
      vibrato.start(t)
      voice.stop(t + length + 0.01)
      vibrato.stop(t + length + 0.01)
    }
  }
  location(p, cover = 0) {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    if (p && this.lastZoneTime > now - 0.16) return
    this.lastZoneTime = now
    const tunnel = p ? Math.min(1, Math.max(0, -p.y / 5)) : 0
    const air = 1 - 0.62 * Number(cover)
    let river = 0,
      spray = 0,
      pan = 0
    if (p) {
      const dist = Math.hypot(Math.max(0, Math.abs(p.x) - 180), p.z + 63)
      river = Math.max(0, 1 - dist / 34)
      for (const { rows } of channels) {
        const pair = channelAt(rows, p.z)
        if (pair) river = Math.max(river, 0.76 * (1 - Math.max(0, pair[0] - p.x, p.x - pair[1]) / 29))
      }
      river = Math.max(river, 1.68 * (1 - Math.hypot(p.x - falls.x, p.z - falls.z) / 68)) * (1 - tunnel)
      const bath = Math.max(0, 1 - Math.hypot(p.x - 56.55, p.z + 377.84) / 16)
      const jet = p.x < 100 ? waterCourt : spring
      const garden = Math.max(0, 1 - Math.hypot(p.x - jet.x, p.z - jet.z) / 29)
      const plume = Math.max(0, 1 - Math.hypot(p.x - falls.x, p.z - falls.z) / 38)
      const pool = bath > garden ? [56.55, -377.84] : [jet.x, jet.z]
      const near = Math.max(bath, garden)
      river = Math.max(river, bath * 0.49 * (1 - tunnel), garden * 0.83 * (1 - tunnel))
      pan = sourcePan(p, ...(near > plume ? pool : [falls.x, falls.z]))
      spray = Math.max(garden * 0.113, bath * 0.052, plume * 0.155) * (1 - tunnel)
      if (outer(p.x, p.z) && cover < 0.36 && p.z < 470 && now >= this.nextBird) {
        this.birds(now, air * (0.0016 + Math.random() * 0.0026))
        this.nextBird = now + 7.5 + Math.random() * 11
      }
      if (now >= this.nextEmber) {
        for (const [x, z] of hearths) {
          const nearFire = 1 - Math.hypot(p.x - x, p.z - z) / 13.5
          if (nearFire > 0) {
            const at = sourcePan(p, x, z)
            this.playBuffer(this.pickVariant('crackle'), {
              bus: this.ambienceBus,
              gain: 0.24 * nearFire,
              pan: at,
              rate: 0.85 + Math.random() * 0.4,
            })
          }
        }
        this.nextEmber = now + 0.11 + Math.random() * 0.42
      }
    }
    this.spray.gain.setTargetAtTime(spray * air, now, 0.17)
    this.sprayDirection.pan.setTargetAtTime(pan * 0.73, now, 0.091)
    const port = p ? Math.max(0, 1 - Math.hypot(p.x - landing.x, p.z - landing.z) / 112) : 0
    let engine = 0
    if (p && port > 0) {
      const { x, z, speed, remaining } = ferryAt(p.clock)
      const gain = Math.max(0, 1 - Math.hypot(p.x - x, p.z - z) / 146)
      const hornPan = sourcePan(p, x, z)
      engine = gain * (0.012 + 0.022 * speed) * (0.94 + 0.06 * Math.sin(now * 9.7))
      for (const eta of [16, 0]) {
        if (this.previousEta > eta && remaining <= eta && gain > 0.03) {
          for (const hz of [156, 208, 311.6]) {
            this.playHorn(hz, hz * 0.99, eta ? 2.4 : 1.35, gain * 0.08 * (160 / hz), 0.01, hornPan)
            this.playHorn(hz, hz * 0.99, 1.7, gain * 0.026 * (160 / hz), 0.113, hornPan * 0.61)
          }
        }
      }
      this.previousEta = remaining
    } else this.previousEta = undefined
    this.ship.gain.setTargetAtTime(engine, now, 0.18)
    this.surf.gain.setTargetAtTime(port * (0.14 + 0.05 * Math.sin(now * 1.44) + 0.026 * Math.sin(now * 2.26)), now, 0.23)
    this.ambience.gain.setTargetAtTime(p ? 0.085 * air : 0, now, 0.35)
    this.river.gain.setTargetAtTime(0.11 * river * river * air, now, 0.45)
    this.duct.gain.setTargetAtTime(0.032 * tunnel, now, 0.52)
  }
  volume(n) {
    if (this.ctx) this.master.gain.setTargetAtTime(n / 100, this.ctx.currentTime, 0.03)
  }
  play(frequency, end, length, power, delay = 0, pan = 0, noise = false) {
    const c = this.ctx
    if (!c) return
    const dur = Math.max(0.01, length)
    const peak = Math.max(0.0002, power)
    const fStart = Math.max(20, frequency)
    const fEnd = Math.max(20, end)
    const t = c.currentTime + Math.max(0, delay),
      env = c.createGain(),
      spatial = c.createStereoPanner()
    spatial.pan.value = Math.min(1, Math.max(-1, pan))
    env.gain.setValueAtTime(0.0001, t)
    env.gain.linearRampToValueAtTime(peak, t + 0.004)
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    env.connect(spatial).connect(this.foleyBus || this.master)
    const source = noise ? c.createBufferSource() : c.createOscillator()
    let osc = source
    if (noise) {
      source.buffer = this.ambientNoise || this.noise
      osc = c.createBiquadFilter()
      osc.type = 'lowpass'
      osc.Q.value = 0.62
      source.connect(osc)
    }
    osc.frequency.setValueAtTime(fStart, t)
    osc.frequency.exponentialRampToValueAtTime(fEnd, t + dur * 0.85)
    osc.connect(env)
    if (noise) source.start(t, Math.random() * 2)
    else source.start(t)
    source.stop(t + dur + 0.015)
  }
  reset() {
    this.nextBird = (this.ctx?.currentTime || 0) + 2.8
    this.nextEmber = 0
    this.lastZoneTime = -1
    this.nextShot = 0
    this.previousEta = undefined
  }
  fire(indoors, burst, gear, active = false, slot = 0) {
    const c = this.ctx
    if (!c) return
    const src = c.createBufferSource()
    const room = this.clips[Number(indoors)][burst % 3]
    const recording = this.shots.get(shotSource(heldDesign(gear, slot)))
    src.buffer = recording || room
    const at = burst === 1 ? c.currentTime : Math.min(c.currentTime + 0.014, Math.max(this.nextShot || 0, c.currentTime))
    this.nextShot = at + cadence(gear, active, slot)
    src.playbackRate.value = 0.981 + Math.random() * 0.038
    const bus = c.createGain()
    bus.gain.value = recording ? 0.86 : 1
    src.connect(bus)
    if (recording) {
      const tail = c.createBufferSource(),
        level = c.createGain()
      tail.buffer = room
      level.gain.value = indoors ? 0.25 : 0.16
      tail.connect(level).connect(bus)
      tail.start(at)
    }
    const muzzle = slot === 3 ? gear?.['secondary.muzzle'] : slot === 0 ? gear?.muzzle : 0
    const soft = muzzle === 1 || muzzle === 2
    const dest = this.sfxBus || this.master
    if (soft) {
      const filter = c.createBiquadFilter(),
        gain = c.createGain()
      filter.type = 'lowpass'
      filter.frequency.value = muzzle === 1 ? 1750 : 3350
      filter.Q.value = 0.52
      gain.gain.setValueAtTime(muzzle === 1 ? 0.5 : 0.74, at)
      gain.gain.exponentialRampToValueAtTime(0.001, at + (muzzle === 1 ? 0.22 : 0.31))
      bus.connect(filter).connect(gain).connect(dest)
    } else bus.connect(dest)
    src.start(at)
    // Subtle crisp mechanical bolt impulse instead of harsh white-noise blast.
    const bolt = c.createBufferSource()
    bolt.buffer = this.ambientNoise || this.noise
    const boltBP = c.createBiquadFilter()
    boltBP.type = 'bandpass'
    boltBP.frequency.value = 2800 + Math.random() * 600
    boltBP.Q.value = 1.3
    const boltEnv = c.createGain()
    boltEnv.gain.setValueAtTime(0.0001, at + 0.009)
    boltEnv.gain.linearRampToValueAtTime(soft ? 0.025 : 0.065, at + 0.012)
    boltEnv.gain.exponentialRampToValueAtTime(0.0001, at + 0.035)
    bolt.connect(boltBP).connect(boltEnv).connect(dest)
    bolt.start(at + 0.009, Math.random() * 2)
    bolt.stop(at + 0.04)
    // Realistic brass shell casing bounce every third shot.
    if (burst % 3 === 1) {
      this.playBuffer(this.pickVariant('casing'), {
        bus: this.foleyBus,
        gain: soft ? 0.06 : 0.14,
        pan: 0.52,
        delay: Math.max(0, at - c.currentTime) + 0.24,
        rate: 0.96 + Math.random() * 0.08,
      })
    }
  }
  contact(id, gain, pan, inside) {
    const c = this.ctx
    if (!c) return
    const cloth = id === 'cloth'
    const buffer = cloth ? this.fabric : this.contacts[id]
    if (!buffer) return
    const src = c.createBufferSource(),
      vol = c.createGain(),
      spatial = c.createStereoPanner()
    src.buffer = buffer
    src.playbackRate.value = 1 + (Math.random() - 0.5) * (cloth ? 0.42 : 0.038)
    vol.gain.value = gain * (cloth ? 0.24 : 0.86)
    spatial.pan.setValueAtTime(Math.min(1, Math.max(-1, pan)), c.currentTime)
    spatial.pan.linearRampToValueAtTime(Math.min(1, Math.max(-1, pan * 0.43)), c.currentTime + buffer.duration)
    const dest = this.sfxBus || this.master
    src.connect(vol).connect(spatial).connect(dest)
    if (!cloth) {
      const delay = c.createDelay(0.1),
        tone = c.createBiquadFilter(),
        mix = c.createGain()
      delay.delayTime.value = inside ? 0.042 : 0.062
      tone.frequency.value = inside ? 3400 : 1800
      mix.gain.value = inside ? 0.13 : 0.055
      spatial.connect(delay).connect(tone).connect(mix).connect(dest)
    }
    src.start()
  }
  effect(name, pan = 0, gain = 1, options = null) {
    const c = this.ctx
    if (!c) return
    if (FOOTSTEP_SET.has(name) || name === 'land') {
      this.playBuffer(this.pickVariant(name), {
        bus: this.stepBus,
        gain,
        pan,
        rate: 0.94 + Math.random() * 0.12,
        indoorSend: !!options?.inside,
      })
      return
    }
    switch (name) {
      case 'incoming': {
        const id = INCOMING_SHOT_POOL[this.incomingCursor++ % INCOMING_SHOT_POOL.length]
        const rec = this.shots?.get(id) || this.clips?.[0]?.[0]
        const level = Math.min(0.82, Math.max(0.02, gain * 0.85))
        this.playBuffer(rec, {
          bus: this.sfxBus,
          gain: level,
          pan,
          rate: 0.95 + Math.random() * 0.1,
          lowpass: 950 + Math.min(1, gain) * 3400,
        })
        if (this.clips?.[0]?.[0]) {
          this.playBuffer(this.clips[0][this.incomingCursor % this.clips[0].length], {
            bus: this.sfxBus,
            gain: 0.18 * gain,
            pan: pan * 0.72,
            delay: 0.018,
            lowpass: 1800,
          })
        }
        break
      }
      case 'hit':
      case 'kill':
      case 'hurt':
      case 'slash':
      case 'slide':
        this.playBuffer(this.foley[name], {
          bus: this.sfxBus,
          gain,
          pan,
          rate: 0.97 + Math.random() * 0.06,
        })
        break
      case 'open':
        this.playBuffer(this.foley.open, {
          bus: this.foleyBus,
          gain,
          pan,
          rate: 0.96 + Math.random() * 0.08,
        })
        if (this.contacts?.[0]) {
          this.playBuffer(this.contacts[0], {
            bus: this.foleyBus,
            gain: 0.16 * gain,
            pan,
            lowpass: 3200,
          })
        }
        break
      case 'equip':
        this.playBuffer(this.fabric, {
          bus: this.foleyBus,
          gain: 0.18 * gain,
          pan,
          rate: 1.05 + Math.random() * 0.15,
          lowpass: 2800,
        })
        this.playBuffer(this.contacts?.[1] || this.foley.menu, {
          bus: this.foleyBus,
          gain: 0.18 * gain,
          pan,
          delay: 0.055,
          lowpass: 3200,
        })
        break
      case 'rustle':
        this.playBuffer(this.fabric, {
          bus: this.foleyBus,
          gain: 0.22 * gain,
          pan,
          rate: 0.9 + Math.random() * 0.24,
          bandpass: 1400,
        })
        break
      case 'pickup':
      case 'heal':
      case 'tick':
      case 'calibrate':
      case 'ui':
      case 'menu':
        this.playBuffer(this.foley[name], {
          bus: this.foleyBus,
          gain,
          pan,
        })
        break
      case 'win':
      case 'start':
      case 'lose':
        this.playBuffer(this.foley[name], {
          bus: this.foleyBus,
          gain,
          pan: 0,
        })
        break
      default:
        this.playBuffer(this.foley.menu, {
          bus: this.foleyBus,
          gain,
          pan,
        })
    }
  }
}
