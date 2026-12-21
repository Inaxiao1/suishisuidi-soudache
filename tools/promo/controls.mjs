// Director controls layered on the capture plumbing in lib.mjs.
import { look, sleep } from './lib.mjs'
// Synthetic mouse buttons on the canvas: the same listeners a real click hits.
export const mouseDown = (page, button = 0) =>
  page.evaluate(
    (b) => document.querySelector('#world').dispatchEvent(new MouseEvent('mousedown', { button: b, bubbles: true, cancelable: true })),
    button,
  )
export const mouseUp = (page, button = 0) =>
  page.evaluate((b) => window.dispatchEvent(new MouseEvent('mouseup', { button: b, bubbles: true, cancelable: true })), button)
export async function hold(page, button, ms) {
  await mouseDown(page, button)
  await sleep(ms)
  await mouseUp(page, button)
}

// Closed-loop aim: read the last snapshot, turn towards the target, repeat.
export async function aimAt(page, match, target, { tolerance = 0.015, maxMs = 900, gain = 0.7 } = {}) {
  const start = Date.now()
  while (Date.now() - start < maxMs) {
    const me = match.seen.latest?.self
    if (!me) {
      await sleep(40)
      continue
    }
    const dx = target.x - me.x
    const dz = target.z - me.z
    const dy = target.y - (me.y + me.height)
    // The simulation faces (-sin yaw, -cos yaw); mirror both axes when
    // turning towards a point.
    const yawTo = Math.atan2(-dx, -dz)
    const pitchTo = Math.atan2(dy, Math.hypot(dx, dz))
    const dYaw = Math.atan2(Math.sin(yawTo - me.yaw), Math.cos(yawTo - me.yaw))
    const dPitch = pitchTo - me.pitch
    if (Math.abs(dYaw) < tolerance && Math.abs(dPitch) < tolerance) return true
    const scale = 0.0021 * (1 - me.aim * 0.35)
    await look(page, (-dYaw / scale) * gain, (-dPitch / scale) * gain)
    await sleep(33)
  }
  return false
}
export const turnTo = async (page, match, yaw, pitch = 0.06, options = {}) =>
  aimAt(page, match, { x: -1e6 * Math.sin(yaw), y: 0, z: -1e6 * Math.cos(yaw) }, options)
export const state = (match) => match.seen.latest
