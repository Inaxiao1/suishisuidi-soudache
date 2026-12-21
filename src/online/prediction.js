import { advanceMovement, jump } from '../simulation/locomotion.js'
import { clampArenaPosition } from '../content/arena.js'
import { STEP } from '../simulation/timing.js'

// Only re-run movement. Animations, sounds, inventory and interaction commands
// must never run twice just because another snapshot arrived.
const physics = [
  'x',
  'y',
  'z',
  'vx',
  'vy',
  'vz',
  'height',
  'ground',
  'traversal',
  'crouch',
  'sprint',
  'stamina',
  'glide',
  'roll',
  'strafe',
  'slide',
  'aim',
  'aimPhase',
  'aimClock',
  'focus',
  'focusMax',
  'focusLeft',
  'focusLocked',
]
const historyLimit = 18
export function createPrediction(p, solids, slideDir) {
  let tick = 0,
    confirmed = 0,
    history = [],
    impulses = []
  const correction = { x: 0, z: 0 }
  function record(input) {
    history.push({
      tick: ++tick,
      yaw: p.yaw,
      input: { ...input, slideDir: { x: slideDir.x, z: slideDir.z } },
    })
    if (history.length > historyLimit) history.shift()
  }
  function impulse(seq, key) {
    if (seq) impulses.push({ seq, key, yaw: p.yaw, tick: tick + 1, dir: { x: slideDir.x, z: slideDir.z } })
  }
  function accept({ self, ack, tick: serverTick }, reset = false) {
    if (!reset && serverTick < confirmed) return
    const originalX = p.x + correction.x,
      originalZ = p.z + correction.z
    const largeGap = Math.abs(tick - serverTick) > historyLimit
    if (reset || largeGap) {
      tick = serverTick
      history = []
      impulses = []
    }
    confirmed = serverTick
    tick = Math.max(serverTick, tick)
    history = history.filter((frame) => frame.tick > serverTick)
    impulses = impulses.filter((action) => action.seq > ack)
    const state = { ...p }
    for (const k of physics) if (self[k] !== undefined) state[k] = self[k]
    const direction = { ...self.slideDir }
    let index = 0
    function applyUntil(step) {
      while (index < impulses.length && impulses[index].tick <= step) {
        const event = impulses[index++]
        if (event.key === 'jump') {
          state.yaw = event.yaw
          jump(state, solids)
        } else if (event.key === 'slide' && !state.slide && state.ground) {
          state.slide = 0.71
          state.stamina -= 17
          Object.assign(direction, event.dir)
        }
      }
    }
    for (const frame of history) {
      applyUntil(frame.tick)
      state.yaw = frame.yaw
      const px = state.x, pz = state.z, py = state.y
      advanceMovement(state, solids, STEP, { ...frame.input, slideDir: direction })
      if (p.arenaBounds) clampArenaPosition(p.arenaBounds, state, px, pz, py)
    }
    applyUntil(Infinity)
    for (const k of physics) p[k] = state[k]
    slideDir.x = direction.x
    slideDir.z = direction.z
    if (reset) {
      p.yaw = self.yaw
      p.pitch = self.pitch
    }
    const dx = originalX - p.x,
      dz = originalZ - p.z
    const smooth = !reset && !largeGap && Math.hypot(dx, dz) < 0.55
    correction.x = smooth ? dx : 0
    correction.z = smooth ? dz : 0
  }
  function camera(dt) {
    const damp = Math.exp(-dt * 22)
    correction.x *= damp
    correction.z *= damp
    return correction
  }
  return {
    record,
    impulse,
    accept,
    camera,
    get ahead() {
      return tick - confirmed
    },
  }
}
