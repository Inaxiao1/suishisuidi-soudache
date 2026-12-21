import { SPRINT_GATE } from './action.js'
import { ramp } from './reload.js'

// A relaxed return to ready can outlast the sprint-to-fire window. A trigger
// press must instead bring the weapon up by the existing simulation gate.
export function advanceCarry(value, dt, p, intent) {
  if (p.slot === 1) return 0
  if (intent.run && !p.traversal) return Math.min(1, value + dt / 0.235)
  const rest = Math.max(0, value - dt / 0.18)
  if (!intent.busy && !intent.firing && !p.fireBuffer) return rest
  return Math.min(rest, Math.max(0, (p.sprint - SPRINT_GATE) / (1 - SPRINT_GATE)))
}

// Work on the assembled weapon before the support hand is solved. The
// receiver stays close to the chest while the muzzle sweeps a wider arc.
export function sprintPose(root, p, family, length, aspect, weight) {
  if (!weight) return
  const sidearm = p.slot === 2
  const heavy = family === 'lmg' || family === 'sniper'
  const compact = family === 'smg'
  // Reuse the measured muzzle position including barrel and attachments.
  // Turn long weapons closer to the line of travel on a narrow display.
  const extra = Math.min(1, Math.max(0, (length - 0.62) * 1.84))
  const narrow = Math.min(1, Math.max(0, (1.78 - aspect) * 0.84))
  const phase = p.phase
  const amplitude = p.bob * (sidearm ? 0.76 : heavy ? 0.83 : 1)
  // Heel strikes are pi apart. The shoulder compresses first, the muzzle
  // follows a little later, and the weight shifts between shoulders once per stride.
  const swing = -Math.cos(phase + 0.58) * amplitude * (1 - 0.38 * ramp(narrow, 0.25, 1))
  const reach = Math.sin(phase + 0.26) * amplitude
  const drop = Math.cos(2 * phase - 0.37) * amplitude
  const nod = Math.cos(2 * phase - 0.79) * amplitude
  const dip = 4 * weight * (1 - weight)
  const x = (sidearm ? 0.009 : 0.024) + 0.063 * swing + 0.081 * narrow + 0.054 * extra
  const y = (sidearm ? -0.127 : compact ? -0.252 : -0.273) - 0.044 * drop - 0.015 * swing
  const z = (sidearm ? -0.408 : -0.398 - 0.057 * extra) - 0.028 * reach - 0.076 * narrow
  const pitch = (sidearm ? 0.265 : 0.336 - 0.105 * extra) - 0.111 * nod - 0.04 * swing
  const yaw = (sidearm ? 0.82 : 0.94 - 0.223 * extra) - 0.25 * swing - 0.46 * narrow
  const roll = (sidearm ? -0.34 : -0.365) + 0.128 * reach - 0.044 * drop
  const pos = root.position, rot = root.rotation
  pos.x += (x + p.swayX - 0.019 * p.strafe - pos.x) * weight
  pos.y += (y + p.swayY + p.land * 0.026 - pos.y) * weight - 0.047 * dip
  pos.z += (z - pos.z) * weight
  rot.x += (pitch + p.swayY - rot.x) * weight - 0.085 * dip
  rot.y += (yaw + p.swayX - 0.042 * p.strafe - rot.y) * weight
  rot.z += (roll - 0.057 * p.strafe - rot.z) * weight
}
