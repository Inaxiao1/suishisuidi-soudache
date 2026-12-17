import { heldDesign, shotIds, shotSource } from './weaponPerformance.js'
import { contactResonance } from './reload.js'
import { sourcePan } from './acoustics.js'
import { waterCourt } from './canalDistrict.js'
import { spring } from './oasis.js'
import { channels, channelAt, services, outer } from './valley.js'
import { falls } from './gorge.js'
import { ferryAt, landing } from './coast.js'
import { cadence } from './action.js'

const hearths=services.filter(site=>site[3]==='camp').map(([x,z,,,q])=>[x+Math.sin(q*Math.PI*.5)*3.61,z+Math.cos(q*Math.PI*.5)*3.61])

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
    this.contacts = Array.from({ length: this.pcm.length / stride }, (_, i) => {
      const b = c.createBuffer(1, stride, 24000)
      const dst = b.getChannelData(0)
      for (let j = 0; j < stride; j++) dst[j] = this.pcm[i * stride + j] / 32768
      contactResonance(dst, b.sampleRate, i)
      return b
    })
    // Short, gated one-shots from the supplied footage. Keep their
    // original pitch and mix the existing room response underneath.
    this.shots = new Map()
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
    this.fabric = textile(c)
    this.master = c.createGain()
    const limiter = (this.output = c.createDynamicsCompressor())
    this.master.connect(limiter).connect(c.destination)
    this.volume(volume)
    this.clips = [0, 1].map((inside) => Array.from({ length: 3 }, () => report(c, inside)))
    const noise = (this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate))
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const wind = c.createBufferSource()
    wind.buffer = noise
    wind.loop = true
    const air = c.createBiquadFilter()
    air.type = 'lowpass'
    air.frequency.value = 390
    const lfo = c.createOscillator(),
      amount = c.createGain()
    lfo.frequency.value = 0.165
    amount.gain.value = 125
    lfo.connect(amount).connect(air.frequency)
    lfo.start()
    this.ambience = c.createGain()
    this.ambience.gain.value = 0
    wind.connect(air).connect(this.ambience).connect(this.master)
    wind.start()
    this.river = c.createGain()
    this.river.gain.value = 0
    const rush = c.createBiquadFilter()
    rush.type = 'bandpass'
    rush.frequency.value = 930
    rush.Q.value = 0.54
    wind.connect(rush).connect(this.river).connect(this.master)
    const spray=c.createBiquadFilter()
    spray.type='bandpass'
    spray.frequency.value=2840
    spray.Q.value=.72
    this.spray=c.createGain()
    this.spray.gain.value=0
    this.sprayDirection=c.createStereoPanner()
    wind.connect(spray).connect(this.spray).connect(this.sprayDirection).connect(this.master)
    this.surf=c.createGain()
    this.surf.gain.value=0
    this.surf.connect(this.master)
    const swell=c.createBiquadFilter()
    swell.type='lowpass'
    swell.frequency.value=520
    wind.connect(swell).connect(this.surf)
    const engine = this.ship = c.createGain()
    engine.gain.value=0
    engine.connect(this.master)
    for(const f of [36,48,73,96.4,121.1]) {
      const tone = c.createOscillator()
      tone.frequency.value=f
      tone.connect(engine)
      tone.start()
    }
    this.duct = c.createGain()
    this.duct.gain.value = 0
    this.duct.connect(this.master)
    for (const f of [64, 65.2, 127.9, 192.4]) {
      const motor = c.createOscillator()
      motor.frequency.value = f
      motor.connect(this.duct)
      motor.start()
    }
    for (const hz of [45, 91, 138]) {
      const hum = c.createOscillator(),
        g = c.createGain()
      hum.frequency.value = hz
      g.gain.value = 0.093 / (hz / 45)
      hum.connect(g).connect(this.ambience)
      hum.start()
    }
  }
  // Short phrases at a distance. Each voice has a curved pitch contour and
  // a soft attack. The real-time scheduler runs only while the raid advances.
  birds(now,level) {
    const ctx=this.ctx
    const where=ctx.createStereoPanner()
    where.pan.value=Math.random()*1.74-.87
    where.connect(this.master)
    const base=1580+Math.random()*1330
    const phrase=Math.random()<.51?[[0,.129,1,1.33,1.15],[.167,.192,1.32,1.55,.83],[.418,.097,.91,1.12,.89]]:[[0,.087,1.14,1.42,1.09],[.147,.214,1.18,.73,.87]]
    for(const [offset,length,a,b,c] of phrase){
      const voice=ctx.createOscillator(),env=ctx.createGain(),t=now+offset
      voice.frequency.setValueAtTime(base*a,t)
      voice.frequency.exponentialRampToValueAtTime(base*b,t+length*.51)
      voice.frequency.exponentialRampToValueAtTime(base*c,t+length)
      env.gain.setValueAtTime(.00001,t)
      env.gain.linearRampToValueAtTime(level,t+.019)
      env.gain.exponentialRampToValueAtTime(.00002,t+length)
      voice.connect(env).connect(where)
      voice.start(t)
      voice.stop(t+length+.002)
    }
  }
  location(p, cover=0) {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    if (p && this.lastZoneTime > now - 0.16) return
    this.lastZoneTime = now
    const tunnel = p ? Math.min(1, Math.max(0, -p.y / 5)) : 0
    const air=1-.62*Number(cover)
    let river = 0,spray=0,pan=0
    if (p) {
      const dist = Math.hypot(Math.max(0, Math.abs(p.x) - 180), p.z + 63)
      river = Math.max(0, 1 - dist / 34)
      for (const { rows } of channels) {
        const pair = channelAt(rows, p.z)
        if (pair) river = Math.max(river, 0.76 * (1 - Math.max(0, pair[0] - p.x, p.x - pair[1]) / 29))
      }
      river = Math.max(river, 1.68 * (1 - Math.hypot(p.x - falls.x, p.z - falls.z) / 68)) * (1 - tunnel)
      const bath=Math.max(0,1-Math.hypot(p.x-56.55,p.z+377.84)/16)
      const jet=p.x<100?waterCourt:spring
      const garden=Math.max(0,1-Math.hypot(p.x-jet.x,p.z-jet.z)/29)
      const plume=Math.max(0,1-Math.hypot(p.x-falls.x,p.z-falls.z)/38)
      const pool=bath>garden?[56.55,-377.84]:[jet.x,jet.z]
      const near=Math.max(bath,garden)
      river=Math.max(river,bath*.49*(1-tunnel),garden*.83*(1-tunnel))
      pan=sourcePan(p,...(near>plume?pool:[falls.x,falls.z]))
      spray=Math.max(garden*.113,bath*.052,plume*.155)*(1-tunnel)
      if(outer(p.x,p.z)&&cover<.36&&p.z<470&&now>=this.nextBird){
        this.birds(now,air*(.003+Math.random()*.0058))
        this.nextBird=now+4.1+Math.random()*7.8
      }
      if(now>=this.nextEmber){
        for(const [x,z] of hearths){
          const nearFire=1-Math.hypot(p.x-x,p.z-z)/13.5
          if(nearFire>0){
            const at=sourcePan(p,x,z)
            this.play(3600+Math.random()*2600,840,.035+Math.random()*.07,.077*nearFire,.002,at,true)
            this.play(661,212,.173,.087*nearFire,.026,at,true)
          }
        }
        this.nextEmber=now+.091+Math.random()*.433
      }
    }
    this.spray.gain.setTargetAtTime(spray*air,now,.17)
    this.sprayDirection.pan.setTargetAtTime(pan*.73,now,.091)
    const port=p?Math.max(0,1-Math.hypot(p.x-landing.x,p.z-landing.z)/112):0
    let engine=0
    if(p&&port>0){
      const {x,z,speed,remaining}=ferryAt(p.clock)
      const gain=Math.max(0,1-Math.hypot(p.x-x,p.z-z)/146)
      const pan=sourcePan(p,x,z)
      engine=gain*(.009+.019*speed)*(.92+.08*Math.sin(now*9.7))
      for(const eta of [16,0]) {
        if(this.previousEta>eta&&remaining<=eta&&gain>.03){
          for(const hz of [156,208,311.6,417]) {
            this.play(hz,hz*.99,eta?2.4:1.35,gain*.117*160/hz,.01,pan)
            this.play(hz,hz*.99,1.7,gain*.035*160/hz,.113,pan*.61)
          }
        }
      }
      this.previousEta=remaining
    }else this.previousEta=undefined
    this.ship.gain.setTargetAtTime(engine,now,.18)
    this.surf.gain.setTargetAtTime(port*(.166+.064*Math.sin(now*1.44)+.032*Math.sin(now*2.26)),now,.23)
    this.ambience.gain.setTargetAtTime(p?.105*air:0, now, 0.35)
    this.river.gain.setTargetAtTime(0.14 * river * river * air, now, 0.45)
    this.duct.gain.setTargetAtTime(0.009 * tunnel, now, 0.52)
  }
  volume(n) {
    if (this.ctx) this.master.gain.setTargetAtTime(n / 100, this.ctx.currentTime, 0.03)
  }
  play(frequency, end, length, power, delay = 0, pan = 0, noise = false) {
    const c = this.ctx
    if (!c) return
    const t = c.currentTime + delay,
      env = c.createGain(),
      spatial = c.createStereoPanner()
    spatial.pan.value = Math.min(1, Math.max(-1, pan))
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(power, t + 0.002)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    env.connect(spatial).connect(this.master)
    const source = noise ? c.createBufferSource() : c.createOscillator()
    let osc = source
    if (noise) {
      source.buffer = this.noise
      osc = c.createBiquadFilter()
      osc.type = 'lowpass'
      osc.Q.value = 0.62
      source.connect(osc)
    }
    osc.frequency.setValueAtTime(frequency, t)
    osc.frequency.exponentialRampToValueAtTime(end, t + length * 0.85)
    osc.connect(env)
    if (noise) source.start(t, Math.random() * 2)
    else source.start(t)
    source.stop(t + length + 0.01)
  }
  reset() {
    this.nextBird=(this.ctx?.currentTime||0)+2.1
    this.nextEmber=0
    this.lastZoneTime=-1
    this.nextShot = 0
    this.previousEta=undefined
  }
  fire(indoors, burst,gear,active=false,slot=0) {
    const c = this.ctx
    if (!c) return
    const src = c.createBufferSource()
    const room = this.clips[Number(indoors)][burst % 3]
    const recording = this.shots.get(shotSource(heldDesign(gear, slot)))
    src.buffer = recording || room
    const at =
      burst === 1 ? c.currentTime : Math.min(c.currentTime + 0.014, Math.max(this.nextShot || 0, c.currentTime))
    this.nextShot = at + cadence(gear,active,slot)
    src.playbackRate.value = 0.981 + Math.random() * 0.038
    const bus = c.createGain()
    bus.gain.value = recording ? .82 : 1
    src.connect(bus)
    if (recording) {
      const tail = c.createBufferSource(), level = c.createGain()
      tail.buffer = room
      level.gain.value = indoors ? .25 : .16
      tail.connect(level).connect(bus)
      tail.start(at)
    }
    const muzzle = slot === 3 ? gear?.['secondary.muzzle'] : slot === 0 ? gear?.muzzle : 0
    const soft = muzzle === 1 || muzzle === 2
    if(soft){
      const filter=c.createBiquadFilter(),gain=c.createGain()
      filter.type='lowpass'
      filter.frequency.value=muzzle===1?1750:3350
      filter.Q.value=.52
      gain.gain.setValueAtTime(muzzle===1?.5:.74,at)
      gain.gain.exponentialRampToValueAtTime(.001,at+(muzzle===1?.22:.31))
      bus.connect(filter).connect(gain).connect(this.master)
    }else bus.connect(this.master)
    src.start(at)
    this.play(8200, 1500, 0.052, soft?.064:.17, 0.014, 0.32, true)
    if (burst % 3 === 1) this.play(2460, 1800, 0.091, soft?.01:.026, 0.256, 0.74)
  }
  contact(id, gain, pan, inside) {
    const c = this.ctx
    if (!c) return
    const cloth = id === 'cloth'
    const src = c.createBufferSource(),
      vol = c.createGain(),
      spatial = c.createStereoPanner()
    src.buffer = cloth ? this.fabric : this.contacts[id]
    src.playbackRate.value = 1 + (Math.random() - 0.5) * (cloth ? 0.42 : 0.038)
    vol.gain.value = gain * (cloth ? 0.263 : 0.86)
    spatial.pan.setValueAtTime(pan, c.currentTime)
    spatial.pan.linearRampToValueAtTime(pan * 0.43, c.currentTime + src.buffer.duration)
    src.connect(vol).connect(spatial).connect(this.master)
    if (!cloth) {
      const delay = c.createDelay(0.1),
        tone = c.createBiquadFilter(),
        mix = c.createGain()
      delay.delayTime.value = inside ? 0.042 : 0.062
      tone.frequency.value = inside ? 3700 : 1850
      mix.gain.value = inside ? 0.14 : 0.061
      spatial.connect(delay).connect(tone).connect(mix).connect(this.master)
    }
    src.start()
  }
  effect(name, pan = 0, gain = 1) {
    const n = (a, b, d, v, delay = 0) => this.play(a, b, d, v * gain, delay, pan, true)
    const s = (a, b, d, v, delay = 0) => this.play(a, b, d, v * gain, delay, pan)
    switch (name) {
      case 'incoming':
        n(5100, 310, 0.22, 1.7)
        n(1100, 110, 0.46, 1.15, 0.008)
        s(180, 39, 0.205, 0.87)
        n(3400, 450, 0.52, 0.36, 0.098)
        n(1200, 250, 0.81, 0.21, 0.218)
        n(9500, 850, 0.064, 0.24, 0.081)
        break
      case 'timber': {
        const tune=.88+.24*Math.random()
        n(1660,182,.198,.405)
        s(156*tune,113*tune,.188,.108)
        s(307*tune,263*tune,.128,.061,.012)
        n(2680,491,.137,.143,.038)
        break
      }
      case 'grate': {
        const tune=.943+.114*Math.random()
        n(3790,223,.193,.287)
        s(147,102,.153,.107)
        s(513*tune,468*tune,.26,.043,.008)
        s(1133*tune,1104*tune,.209,.018,.021)
        n(5965,1820,.183,.111,.04)
        break
      }
      case 'gravel': {
        n(857,107,.201,.416)
        n(3771+Math.random()*2177,773,.232,.291,.009)
        for(let i=0;i<4;i++)n(5984,707,.038,.119,.022+i*.022+Math.random()*.019)
        s(99,42,.132,.106)
        break
      }
      case 'turf':
        n(651,98,.215,.482)
        n(2873+Math.random()*1340,810,.314,.231,.014)
        n(5770,1650,.178,.114,.063+Math.random()*.035)
        s(84,32,.134,.104)
        break
      case 'splash':
        n(1640+Math.random()*474, 360, 0.38, 0.78)
        s(396+Math.random()*312,1088,.088,.045,.047+Math.random()*.03)
        n(6800, 850, 0.24, 0.24, 0.081)
        s(152, 74, 0.14, 0.13)
        break
      case 'step':
        n(900 + Math.random() * 450, 125, 0.21, 0.54)
        n(5100, 780, 0.155, 0.135, 0.038)
        s(101, 42, 0.1, 0.14)
        break
      case 'land':
        n(1200, 115, 0.28, 1.03)
        s(119, 36, 0.22, 0.31)
        break
      case 'slide':
        n(2400, 280, 0.72, 0.62)
        break
      case 'slash':
        n(7200, 230, 0.35, 0.52)
        break
      case 'hit':
        s(1300, 360, 0.095, 0.25)
        n(2400, 350, 0.16, 0.55)
        break
      case 'kill':
        s(1460, 660, 0.26, 0.36)
        s(2300, 1600, 0.31, 0.22, 0.06)
        n(7000, 190, 0.26, 0.51)
        break
      case 'hurt':
        n(420, 120, 0.46, 0.98)
        s(135, 40, 0.4, 0.52)
        break
      case 'rustle':
        n(2200, 370, 0.26, 0.23)
        n(6300, 2100, 0.17, 0.086, 0.038)
        break
      case 'equip':
        n(5600, 550, 0.16, 0.38)
        n(3600, 550, 0.095, 0.27, 0.098)
        break
      case 'pickup':
        s(880, 900, 0.14, 0.14)
        s(1400, 1600, 0.16, 0.1, 0.06)
        break
      case 'open':
        n(7100, 310, 0.22, 0.48)
        s(380, 87, 0.25, 0.25)
        n(1100, 290, 0.42, 0.24, 0.14)
        break
      case 'heal':
        n(4700, 940, 0.84, 0.23)
        s(560, 1100, 0.11, 0.085, 0.12)
        break
      case 'tick':
        s(870, 870, 0.11, 0.15)
        break
      case 'win':
      case 'start':
      case 'lose':
        ;(name === 'win' ? [392, 494, 587, 784] : name === 'lose' ? [330, 247, 164] : [294, 440, 587]).forEach(
          (hz, i) => {
            s(hz, hz, 0.75, 0.13, i * 0.14)
            s(hz / 2, hz / 2, 0.93, 0.15, i * 0.14)
          },
        )
        break
      default:
        s(1200, 720, 0.06, 0.1)
    }
  }
}
