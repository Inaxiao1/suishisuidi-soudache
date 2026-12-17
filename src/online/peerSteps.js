import { Vector3, Quaternion, MathUtils } from 'three'
import { center, chain } from '../pose.js'
import { floorAt } from '../simulation/geometry.js'

const { clamp, smoothstep } = MathUtils
const tau = Math.PI * 2
const up = new Vector3(0, 1, 0)
const sideAxis = new Vector3(1, 0, 0)

// A foot remains on its world-space contact throughout stance. During swing
// the toe rolls off and the ankle travels forward to the next heel strike.
export function leg(bones, key, side, scale, solids) {
  const thigh = bones[key + 'UpLeg'], knee = bones[key + 'Leg'], foot = bones[key + 'Foot']
  const rest = center(foot), basis = foot.getWorldQuaternion(new Quaternion())
  const pole = new Vector3(side * 0.2, 0, 1)
  const ik = chain(thigh, knee, foot, pole)
  const target = new Vector3(), rotation = new Quaternion(), parent = new Quaternion()
  const roll = new Quaternion(), sample = {}
  return (p, m, near) => {
    const anchor = m.feet[side > 0 ? 1 : 0]
    const u = (m.gait / tau + (side > 0 ? 0.5 : 0)) % 1
    const run = clamp((m.speed - 1.65) / 4.65, 0, 1)
    const contact = 0.5 - 0.23 * run
    const flight = clamp((u - contact) / (1 - contact), 0, 1)
    const lift = Math.sin(flight * Math.PI)
    const extension = m.cycle * contact * 0.5 / scale
    const travel = (u < contact ? 1 - 2 * u / contact : -Math.cos(flight * Math.PI)) * m.stride * extension
    const step = Math.max(m.stride, m.pivot * 0.68)
    const lateral = Math.abs(m.lateral) * m.stride
    const heading = p.yaw + Math.PI
    const c = Math.cos(heading), s = Math.sin(heading)
    const stance = u < contact && step > 0.23 && p.ground !== false && m.slide < 0.1
    const reset = anchor.now == null || m.now - anchor.now > 140 || m.now < anchor.now
    target.copy(rest)
    target.x += m.lateral * travel * 0.8 + side * (0.05 * p.crouch - 0.061 * m.stride + lateral * 0.047)
    target.z += m.forward * travel + side * (0.055 * p.crouch + 0.1 * lateral + 0.17 * m.pivot * m.turn)
    let twist = -0.19 * m.turn
    if (stance && !reset && anchor.planted) {
      const dx = (anchor.x - p.x) / scale, dz = (anchor.z - p.z) / scale
      const x = c * dx - s * dz, z = s * dx + c * dz
      const error = Math.hypot(x - target.x, z - target.z)
      // Give way smoothly on a reversal or a network correction.
      const weight = (1 - smoothstep(error, 0.1, 0.34)) * smoothstep(step, 0.23, 0.65)
      target.x += (x - target.x) * weight
      target.z += (z - target.z) * weight
      const angle = anchor.heading - heading
      twist += weight * (clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -0.42, 0.42) - twist)
    }
    // Keep the legs on their own side when crossing over during a strafe.
    target.x = side * Math.max(0.043, side * target.x)
    anchor.x = p.x + (c * target.x + s * target.z) * scale
    anchor.z = p.z + (c * target.z - s * target.x) * scale
    anchor.heading = heading + twist
    anchor.planted = stance
    anchor.now = m.now
    let level = 0
    if (solids && near && p.ground !== false && m.slide < 0.1) {
      sample.x = anchor.x
      sample.z = anchor.z
      sample.y = p.y + 0.2
      const delta = floorAt(sample, solids) - p.y
      if (Math.abs(delta) < 0.245) level = delta / scale
    }
    anchor.level = reset ? level : level + (anchor.level - level) * Math.exp(-25 * m.dt)
    target.y += anchor.level + lift * step * (0.124 + 0.155 * run - 0.044 * p.crouch)
    target.z += side * (0.176 - 0.096 * m.fall) * m.air
    target.y += (0.135 + side * 0.064) * m.air * (1 - m.fall * 0.62)
    if (m.climb) {
      target.y += (side > 0 ? 0.17 : 0.09) * m.climb.knee
      target.z += (side > 0 ? 0.29 : -0.16) * m.climb.knee
    }
    if (m.slide) {
      target.z += m.slide * (side > 0 ? 0.61 : 0.13)
      target.x += m.slide * side * 0.07
    }
    anchor.localX = target.x
    anchor.localZ = target.z
    anchor.lift = lift * step
    pole.set(side * (0.18 + 0.64 * p.crouch + 0.18 * lateral) + 0.32 * m.lateral * m.stride, 0, 1)
    ik.solve(target)
    const heel = lift * (0.64 - 0.79 * flight + 0.48 * run) * m.stride +
      0.41 * m.air - m.slide * (side > 0 ? 0.55 : 0.23)
    rotation.setFromAxisAngle(up, twist).multiply(roll.setFromAxisAngle(sideAxis, heel)).multiply(basis)
    foot.quaternion.copy(knee.getWorldQuaternion(parent).invert()).multiply(rotation)
  }
}
