import test from 'node:test'
import assert from 'node:assert/strict'
import {
  STEP_SURFACES,
  biquad,
  buildFoleyBank,
  makeAmbientNoise,
  makeCalibrateBuffer,
  makeCasingBuffer,
  makeCrackleBuffer,
  makeGrateBuffer,
  makeGravelBuffer,
  makeHealBuffer,
  makeHitBuffer,
  makeHurtBuffer,
  makeKillBuffer,
  makeLandBuffer,
  makeMenuTickBuffer,
  makeOpenBuffer,
  makePickupBuffer,
  makeSlashBuffer,
  makeSlideBuffer,
  makeSplashBuffer,
  makeStepBuffer,
  makeStingerBuffer,
  makeTickBuffer,
  makeTimberBuffer,
  makeTurfBuffer,
  makeUiClickBuffer,
} from '../src/audioFoley.js'
import { Mixer } from '../src/audio.js'

const SR = 48000

function stats(buf) {
  let peak = 0, sum2 = 0
  for (let i = 0; i < buf.length; i++) {
    const v = buf[i]
    assert.ok(Number.isFinite(v), `non-finite sample at ${i}`)
    const a = Math.abs(v)
    if (a > peak) peak = a
    sum2 += v * v
  }
  return { peak, rms: Math.sqrt(sum2 / buf.length), energy: sum2 }
}

function l1Diff(a, b) {
  const n = Math.min(a.length, b.length)
  let sum = 0
  for (let i = 0; i < n; i++) sum += Math.abs(a[i] - b[i])
  return sum / n
}

function createMockAudioContext() {
  const nodes = { compressors: [], sources: [], filters: [], oscillators: [] }
  function param(value = 0) {
    return {
      value,
      events: [],
      setValueAtTime(v, t) {
        assert.ok(Number.isFinite(v) && Number.isFinite(t))
        this.value = v
        this.events.push(['set', v, t])
      },
      linearRampToValueAtTime(v, t) {
        assert.ok(Number.isFinite(v) && Number.isFinite(t))
        this.value = v
        this.events.push(['lin', v, t])
      },
      exponentialRampToValueAtTime(v, t) {
        assert.ok(v > 0 && Number.isFinite(v) && Number.isFinite(t), `invalid exp ramp value=${v} t=${t}`)
        this.value = v
        this.events.push(['exp', v, t])
      },
      setTargetAtTime(v, t, tau) {
        assert.ok(Number.isFinite(v) && Number.isFinite(t) && tau > 0)
        this.value = v
        this.events.push(['target', v, t, tau])
      },
    }
  }
  function baseNode(extra = {}) {
    return {
      ...extra,
      connect(dest) {
        return dest
      },
      disconnect() {},
    }
  }
  class MockAudioContext {
    constructor() {
      this.sampleRate = SR
      this.currentTime = 0
      this.destination = baseNode()
    }
    resume() {}
    createBuffer(channels, length, sampleRate) {
      const chs = Array.from({ length: channels }, () => new Float32Array(length))
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: (i) => chs[i],
      }
    }
    createGain() {
      return baseNode({ gain: param(1) })
    }
    createStereoPanner() {
      return baseNode({ pan: param(0) })
    }
    createDelay() {
      return baseNode({ delayTime: param(0) })
    }
    createBiquadFilter() {
      const n = baseNode({ type: 'lowpass', frequency: param(350), Q: param(1), gain: param(0) })
      nodes.filters.push(n)
      return n
    }
    createDynamicsCompressor() {
      const n = baseNode({
        threshold: param(-24),
        knee: param(30),
        ratio: param(12),
        attack: param(0.003),
        release: param(0.25),
      })
      nodes.compressors.push(n)
      return n
    }
    createBufferSource() {
      const n = baseNode({
        buffer: null,
        loop: false,
        playbackRate: param(1),
        start() {},
        stop() {},
      })
      nodes.sources.push(n)
      return n
    }
    createOscillator() {
      const n = baseNode({
        frequency: param(440),
        start() {},
        stop() {},
      })
      nodes.oscillators.push(n)
      return n
    }
  }
  return { MockAudioContext, nodes }
}

test('所有 DSP 缓冲有限、无削波，脚步声短促且不含刺耳高频白噪', () => {
  const singles = [
    ['hit', makeHitBuffer(SR)],
    ['kill', makeKillBuffer(SR)],
    ['hurt', makeHurtBuffer(SR)],
    ['slash', makeSlashBuffer(SR)],
    ['slide', makeSlideBuffer(SR)],
    ['open', makeOpenBuffer(SR)],
    ['pickup', makePickupBuffer(SR)],
    ['heal', makeHealBuffer(SR)],
    ['tick', makeTickBuffer(SR)],
    ['calibrate', makeCalibrateBuffer(SR)],
    ['ui', makeUiClickBuffer(SR)],
    ['menu', makeMenuTickBuffer(SR)],
    ['casing', makeCasingBuffer(SR, 0)],
    ['crackle', makeCrackleBuffer(SR, 0)],
  ]
  for (const [name, buf] of singles) {
    const { peak, rms } = stats(buf)
    assert.ok(peak > 0.05 && peak <= 0.95, `${name} peak out of range: ${peak}`)
    assert.ok(rms > 0.005 && rms < 0.45, `${name} rms out of range: ${rms}`)
  }

  for (const kind of ['start', 'win', 'lose']) {
    const [l, r] = makeStingerBuffer(SR, kind)
    assert.equal(l.length, r.length)
    assert.ok(l1Diff(l, r) > 0.001, `${kind} stinger should have subtle stereo width`)
    for (const ch of [l, r]) {
      const { peak, rms } = stats(ch)
      assert.ok(peak > 0.1 && peak <= 0.95, `${kind} peak: ${peak}`)
      assert.ok(rms > 0.01 && rms < 0.3, `${kind} rms: ${rms}`)
    }
  }

  const surfaceBuilders = {
    step: makeStepBuffer,
    gravel: makeGravelBuffer,
    turf: makeTurfBuffer,
    timber: makeTimberBuffer,
    grate: makeGrateBuffer,
    splash: makeSplashBuffer,
    land: makeLandBuffer,
  }
  for (const [name, fn] of Object.entries(surfaceBuilders)) {
    const variants = [0, 1, 2, 3, 4].map((v) => fn(SR, v))
    const dur = variants[0].length / SR
    if (name === 'step') assert.ok(dur <= 0.11, `step too long: ${dur}`)
    else assert.ok(dur <= 0.22, `${name} too long: ${dur}`)
    for (let i = 0; i < variants.length; i++) {
      const b = variants[i]
      const { peak, energy } = stats(b)
      assert.ok(peak > 0.15 && peak <= 0.65, `${name}[${i}] peak: ${peak}`)
      const high = biquad(b, SR, 'highpass', 4500, 0.707)
      const highEnergy = stats(high).energy
      const hfRatio = highEnergy / Math.max(1e-9, energy)
      assert.ok(hfRatio < 0.12, `${name}[${i}] high-frequency hiss too strong: ${(hfRatio * 100).toFixed(2)}%`)
      if (i > 0) assert.ok(l1Diff(variants[0], b) > 0.002, `${name} variants should differ`)
    }
  }

  const [ambL, ambR] = makeAmbientNoise(SR, 7)
  assert.equal(ambL.length, SR * 7)
  assert.ok(l1Diff(ambL, ambR) > 0.005, 'ambient noise channels should be decorrelated')
  // Check loop seam continuity relative to typical sample step
  let meanStep = 0
  for (let i = 1; i < 4000; i++) meanStep += Math.abs(ambL[i] - ambL[i - 1])
  meanStep /= 3999
  const seamJump = Math.abs(ambL[0] - ambL[ambL.length - 1])
  assert.ok(seamJump < meanStep * 12, `ambient loop seam jump too large: ${seamJump} vs ${meanStep}`)

  const bank = buildFoleyBank(SR)
  for (const s of STEP_SURFACES) assert.equal(bank[s].length, 5)
  assert.equal(bank.land.length, 5)
})

test('Mixer 配置透明安全限幅器，无素材和有素材下全部音效安全播放且脚步不连续重复', () => {
  const prevAudio = globalThis.AudioContext
  const { MockAudioContext, nodes } = createMockAudioContext()
  globalThis.AudioContext = MockAudioContext
  try {
    const effects = [
      'step', 'gravel', 'turf', 'timber', 'grate', 'splash', 'land',
      'incoming', 'hit', 'kill', 'hurt', 'slash', 'slide',
      'open', 'pickup', 'equip', 'rustle', 'heal', 'tick',
      'calibrate', 'ui', 'menu', 'start', 'win', 'lose', 'unknown-fallback',
    ]

    // 1. Without pcm/handling loaded
    const mixer = new Mixer()
    mixer.start(80)
    assert.equal(nodes.compressors.length, 1)
    const lim = nodes.compressors[0]
    assert.ok(lim.threshold.value >= -10, `limiter threshold too aggressive: ${lim.threshold.value}`)
    assert.ok(lim.ratio.value <= 8, `limiter ratio too aggressive: ${lim.ratio.value}`)
    assert.ok(mixer.stepBus.gain.value < mixer.sfxBus.gain.value)

    for (const name of effects) {
      mixer.effect(name, 0.2, 0.8, { inside: name === 'step' })
    }
    const picked = new Set()
    let prev = null
    for (let i = 0; i < 40; i++) {
      const buf = mixer.pickVariant('step')
      assert.notEqual(buf, prev, 'consecutive step variants must not repeat')
      prev = buf
      picked.add(buf)
    }
    assert.ok(picked.size >= 4, 'step variants should cycle through pool')
    mixer.fire(false, 1, {}, false, 0)
    mixer.fire(true, 4, { muzzle: 1 }, false, 0)
    mixer.reset()
    mixer.location({ x: 372, y: 0, z: 508, yaw: 0, clock: 1200 }, 0)
    mixer.location({ x: 0, y: -6, z: 0, yaw: 0, clock: 600 }, 1)

    // 2. With mock shots and contacts loaded
    mixer.shots.set(0, mixer.ctx.createBuffer(1, 9600, 32000))
    mixer.shots.set(1, mixer.ctx.createBuffer(1, 9600, 32000))
    mixer.contacts = [mixer.ctx.createBuffer(1, 3840, 24000), mixer.ctx.createBuffer(1, 3840, 24000)]
    for (const name of ['incoming', 'open', 'equip', 'rustle']) {
      mixer.effect(name, -0.3, 0.7)
    }
    mixer.contact(0, 0.7, 0.1, true)
    mixer.contact('cloth', 0.4, -0.1, false)
  } finally {
    globalThis.AudioContext = prevAudio
  }
})
