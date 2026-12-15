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
      const carry = !b.moving || !span ? 0 : beyond / span
      const blend = (u, v, k = t) => u + (v - u) * k
      const state = t < 1 ? a : b
      out.push({
        ...state,
        x: blend(a.x, b.x, t + carry),
        y: blend(a.y, b.y, t + (b.ground === false ? carry : 0)),
        z: blend(a.z, b.z, t + carry),
        yaw: a.yaw + clampAngle(b.yaw - a.yaw) * t,
        pitch: blend(a.pitch ?? 0, b.pitch ?? 0),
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

// Drive footsteps by metres covered, not the number of received snapshots.
// Resolve world travel in the animated avatar's +Z forward reference frame.
export function createGait() {
  let prev,
    time,
    air = 0,
    land = 0,
    gait = 0,
    stride = 0,
    lateral = 0,
    forward = 1
  let search = 0,
    kick = 0,
    healing = 0,
    reload = 0
  return (p, now) => {
    const dt = clamp((now - (time ?? now)) / 1000, 0, 0.18)
    const smooth = (a, b, rate) => a + (b - a) * (1 - Math.exp(-dt * rate))
    const dx = p.x - (prev?.x ?? p.x),
      dz = p.z - (prev?.z ?? p.z)
    const distance = Math.hypot(dx, dz)
    const onGround = p.ground !== false
    if (prev?.ground === false && onGround) land = 1
    const moving = onGround && p.moving && distance > 0.0001 && distance < 2
    const turn = p.yaw + Math.PI
    if (moving) {
      lateral = smooth(lateral, (Math.cos(turn) * dx - Math.sin(turn) * dz) / distance, 22)
      forward = smooth(forward, (Math.sin(turn) * dx + Math.cos(turn) * dz) / distance, 22)
      gait = (gait + distance * (3.85 - 1.38 * p.sprint + 1.52 * p.crouch)) % (2 * Math.PI)
    }
    stride = smooth(stride, moving ? clamp(distance / Math.max(0.002, dt * 2), 0, 1) : 0, 16)
    air = smooth(air, onGround ? 0 : 1, 19)
    land = smooth(land, 0, 10)
    search = smooth(search, p.action === 'search' ? 1 : 0, 12)
    healing = smooth(healing, p.action === 'heal' ? 1 : 0, 8)
    kick = smooth(kick, p.action === 'fire' ? 1 : 0, 24)
    reload = smooth(reload, p.action === 'reload' ? 1 : 0, 9)
    prev = p
    time = now
    return { gait, stride, air, land, lateral, forward, search, healing, kick, reload }
  }
}
