import { meleeArc } from '../meleeMotion.js'
import { SWING_SECONDS } from '../action.js'
import { traversalPose } from '../simulation/traversal.js'
import { TICK_HZ } from '../simulation/timing.js'

const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
const stepMs = 1000 / TICK_HZ
const interpolation = 100
const extrapolation = 85
const clampAngle = (theta) => Math.atan2(Math.sin(theta), Math.cos(theta))

// Start 1.5 snapshots behind. Estimate variation in arrival time against
// simulation time, so a stable high RTT does not add unnecessary delay.
export function createTimeline() {
  let offset,
    previousError,
    variation = 0,
    buffer = interpolation,
    lastTick = -1,
    presented = -Infinity
  const tracks = new Map()
  function clear() {
    tracks.clear()
    lastTick = -1
    offset = undefined
    previousError = undefined
    variation = 0
    buffer = interpolation
    presented = -Infinity
  }
  function push(snapshot, now) {
    const { tick, players } = snapshot
    if (snapshot.finished) return clear()
    if (tick < lastTick) return
    const error = now - tick * stepMs
    if (offset === undefined || tick - lastTick >= TICK_HZ || Math.abs(error - offset) > 500) {
      clear()
      offset = error
    }
    if (tick !== lastTick) {
      offset += clamp((error - offset) * 0.08, -1.5, 1.5)
      if (previousError !== undefined) {
        const deviation = Math.min(150, Math.abs(error - previousError))
        variation += (deviation - variation) * 0.125
        const target = interpolation + clamp((variation - 5) * 1.6, 0, 65)
        buffer += clamp(target - buffer, -1, 5)
      }
      previousError = error
    }
    lastTick = tick
    const seen = new Set()
    for (const p of players) {
      if (p.id === snapshot.actor) continue
      seen.add(p.id)
      let list = tracks.get(p.id)
      if (!list) tracks.set(p.id, (list = []))
      if (list.at(-1)?.tick === tick) list.pop()
      const prev = list.at(-1)
      if (prev && Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) > 2 + 0.17 * (tick - prev.tick))
        list.length = 0
      list.push({ ...p, tick })
      // Retain a small history even if a display has stopped drawing.
      if (list.length > 10) list.shift()
    }
    for (const id of tracks.keys()) if (!seen.has(id)) tracks.delete(id)
  }
  function sample(now) {
    presented = Math.max(presented, (now - (offset ?? 0) - buffer) / stepMs)
    const out = []
    for (const list of tracks.values()) {
      while (list.length > 2 && list[1].tick <= presented) list.shift()
      const a = list[0],
        b = list[1] ?? a
      const span = (b.tick - a.tick) * stepMs
      const elapsed = (presented - a.tick) * stepMs
      const t = span > 0 ? clamp(elapsed / span, 0, 1) : 1
      const beyond = clamp(elapsed - span, 0, extrapolation)
      const carry = !b.moving || !span || b.climbPhase != null ? 0 : beyond / span
      const blend = (u, v, k = t) => u + (v - u) * k
      const state = t < 1 ? a : b
      out.push({
        ...state,
        x: blend(a.x, b.x, t + carry),
        y: blend(a.y, b.y, t + (b.ground === false ? carry : 0)),
        z: blend(a.z, b.z, t + carry),
        yaw: a.yaw + clampAngle(b.yaw - a.yaw) * t,
        pitch: blend(a.pitch ?? 0, b.pitch ?? 0),
        grip: b.grip ?? a.grip,
        climbPhase: blend(a.climbPhase ?? 0, b.climbPhase ?? (a.climbPhase ? 1 : 0)),
        slide: blend(a.slide ?? 0, b.slide ?? 0),
        crouch: blend(a.crouch ?? 0, b.crouch ?? 0),
        sprint: blend(a.sprint ?? 0, b.sprint ?? 0),
        action: elapsed - span >= extrapolation ? 'idle' : state.action,
        moving: state.moving && elapsed - span < extrapolation,
      })
    }
    return out
  }
  return { clear, push, sample, bufferMs: () => buffer }
}

// Metres per two footfalls, shared by the on-screen gait and audible steps.
export function strideLength(speed, crouch) {
  return (1.03 + speed * 0.265) * (1 - 0.22 * crouch)
}

// Drive footsteps by metres covered, not the number of received snapshots.
// Resolve world travel in the animated avatar's +Z forward reference frame.
export function createGait() {
  // Anchors belong to the individual, never to the shared skeleton driver.
  const feet = [{}, {}]
  let prev, time, gait = 0, stride = 0, lateral = 0, forward = 1
  let air = 0, fall = 0, land = 0, descent = 0, slide = 0
  const arc = new Float64Array(6)
  let meleeAge = 1, meleeEvent
  let fired, shotTime = -Infinity
  let search = 0, kick = 0, healing = 0, reload = 0, flinch = 0, attention = 0, handTime = 0
  let turn = 0, pivot = 0, speed = 0, surge = 0, cycle = 1.35
  return (p, now) => {
    const dt = clamp((now - (time ?? now)) / 1000, 0, 0.18)
    const smooth = (a, b, rate) => a + (b - a) * (1 - Math.exp(-dt * rate))
    const dx = p.x - (prev?.x ?? p.x),
      dz = p.z - (prev?.z ?? p.z)
    const distance = Math.hypot(dx, dz)
    const onGround = p.ground !== false
    const climbing = !!(p.climbPhase && p.grip)
    const heading = p.yaw + Math.PI
    const angle = clampAngle(p.yaw - (prev?.yaw ?? p.yaw))
    const elapsed = Math.max(0.002, dt)
    const vy = (p.y - (prev?.y ?? p.y)) / elapsed
    if (!onGround) descent = Math.max(descent, -vy)
    if (prev?.ground === false && onGround) {
      land = descent > 0.5 ? clamp(descent * 0.14, 0.42, 1.5) : 1
      descent = 0
    }
    const sliding = (p.slide ?? 0) > 0.001
    const moving = onGround && !sliding && p.moving && distance > 0.0001 && distance < 2
    const velocity = moving ? Math.min(8, distance / elapsed) : 0
    const change = velocity - speed
    speed = smooth(speed, velocity, 15)
    surge = smooth(surge, clamp(change * 0.24, -1, 1), 13)
    turn = smooth(turn, clamp(angle / elapsed / 4.5, -1, 1), 14)
    pivot = smooth(pivot, onGround && !moving && !sliding ? clamp((Math.abs(angle) / elapsed - 0.4) / 2.5, 0, 1) : 0, 18)
    if (moving) {
      lateral = smooth(lateral, (Math.cos(heading) * dx - Math.sin(heading) * dz) / distance, 22)
      forward = smooth(forward, (Math.sin(heading) * dx + Math.cos(heading) * dz) / distance, 22)
      // One cycle is two steps. The stride grows with speed, then shortens in a crouch.
      cycle = strideLength(velocity, p.crouch)
      gait += distance * 2 * Math.PI / cycle
    } else if (onGround && !sliding && Math.abs(angle) / elapsed > 0.4) {
      gait += Math.abs(angle) * 3.8
    }
    gait %= 2 * Math.PI
    stride = smooth(stride, moving ? clamp(velocity / 1.24, 0, 1) : 0, 17)
    slide = smooth(slide, +sliding, sliding ? 19 : 14)
    air = smooth(air, onGround ? 0 : 1, 19)
    fall = smooth(fall, !onGround && !climbing ? clamp(-vy / 4, 0, 1) : 0, 14)
    land = smooth(land, 0, 10)
    if (p.hurtTick && p.hurtTick !== prev?.hurtTick) flinch = 1
    flinch = smooth(flinch, 0, 13)
    attention = smooth(attention, p.attentive ? 1 : 0, 8)
    search = smooth(search, p.action === 'search' ? 1 : 0, 12)
    healing = smooth(healing, p.action === 'heal' ? 1 : 0, 8)
    if (p.action === 'search' || p.action === 'heal') {
      handTime = prev?.action === p.action ? handTime + dt : 0
    }
    const melee = p.slot === 1
    if (melee && p.action === 'fire' && (p.actionTick !== meleeEvent || prev?.action !== 'fire')) {
      meleeEvent = p.actionTick
      meleeAge = 0
    } else meleeAge = melee ? Math.min(1, meleeAge + dt / SWING_SECONDS) : 1
    const [sweep, extend, raise, roll, retreat, turnBody] = meleeArc(meleeAge, arc)
    let flash = 0
    if (!melee) {
      // Guards only advance actionTick on a shot. Operators also advance
      // it for reloading, switching, healing and searching.
      const event = p.actionTick
      const started = !event && p.action === 'fire' && prev?.action !== 'fire'
      if (started || (event && event !== fired && (p.action === 'fire' ||
          (p.bot && prev && event > (prev.actionTick ?? 0) && p.tick - event < TICK_HZ * 0.2)))) {
        shotTime = now
        fired = event
      }
      const age = now - shotTime
      flash = Math.max(0, 1 - age / 65)
      kick = age < 260 ? Math.exp(-age / 82) * (1 - 0.63 * Math.cos(age * 0.086)) : 0
      if (age < 250) attention = 1
    } else {
      kick = 0
      shotTime = -Infinity
    }
    reload = smooth(reload, p.action === 'reload' ? 1 : 0, 9)
    prev = p
    time = now
    const climb = climbing ? traversalPose(p.climbPhase) : null
    if (climb) {
      climb.height = p.grip.y - p.y
      climb.depth = (p.grip.x - p.x) * Math.sin(heading) + (p.grip.z - p.z) * Math.cos(heading)
    }
    return {
      gait, stride, cycle, feet, dt, now, turn, pivot, surge, speed, slide, fall, air, land,
      lateral, forward, search, healing, handTime, kick, flash, reload, climb, flinch, attention, melee, sweep, extend, raise, roll, retreat, turnBody,
    }
  }
}
