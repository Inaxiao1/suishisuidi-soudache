import { Vector3, Quaternion, MathUtils } from 'three'
import { center, chain } from '../pose.js'

const tau = Math.PI * 2
const sideAxis = new Vector3(1, 0, 0)
const { clamp } = MathUtils

function leg(bones, key, side) {
  const thigh = bones[key + 'UpLeg'],
    knee = bones[key + 'Leg'],
    foot = bones[key + 'Foot']
  const rest = center(foot),
    basis = foot.getWorldQuaternion(new Quaternion())
  const pole = new Vector3(side * 0.2, 0, 1)
  const ik = chain(thigh, knee, foot, pole)
  const target = new Vector3(),
    rotation = new Quaternion(),
    parent = new Quaternion()
  return (p, m) => {
    // Shorter contact and more heel lift as cadence approaches a run.
    const u = (m.gait / tau + (side > 0 ? 0.5 : 0)) % 1
    const contact = 0.45 - 0.16 * p.sprint
    const flight = clamp((u - contact) / (1 - contact), 0, 1)
    const lift = Math.sin(flight * Math.PI)
    const travel =
      (u < contact ? 1 - (2 * u) / contact : -Math.cos(flight * Math.PI)) *
      m.stride *
      (0.293 + 0.062 * p.sprint - 0.112 * p.crouch)
    target.copy(rest)
    target.x += m.lateral * travel + side * (0.05 * p.crouch - 0.024 * m.stride)
    target.z += m.forward * travel + side * (0.056 * p.crouch + 0.123 * m.air)
    target.y += lift * m.stride * (0.112 + 0.2 * p.sprint - 0.038 * p.crouch) + (0.11 + side * 0.057) * m.air
    pole.set(side * (0.18 + 0.64 * p.crouch) + 0.29 * m.lateral * m.stride, 0, 1)
    ik.solve(target)
    const heel = lift * (1 - flight) * m.stride * (0.52 + 0.58 * p.sprint) + 0.43 * m.air
    rotation.setFromAxisAngle(sideAxis, heel).multiply(basis)
    foot.quaternion.copy(knee.getWorldQuaternion(parent).invert()).multiply(rotation)
  }
}

// Evaluate the body in a stationary reference frame so joint constraints
// never depend on world-space heading, map offset or interpolation history.
export function createFieldPose(operator, patrol = false) {
  const {
    pivot,
    rig: { bones, home, arms, rotate, dressFor },
    prop,
  } = operator
  pivot.position.set(0, 0, 0)
  pivot.rotation.set(0, 0, 0)
  pivot.updateMatrixWorld(true)
  const legs = [leg(bones, 'Right', -1), leg(bones, 'Left', 1)]
  const hips = bones.Hips,
    origin = center(hips),
    delta = new Vector3()
  const settings = { levels: [0], hasAid: false, hasPlate: false }
  return (p, m, t, near) => {
    const { stride, gait, air, land, search, healing, kick, reload } = m
    const breath = Math.sin(t * 1.91),
      sway = Math.sin(gait) * stride
    const bounce = stride * (0.047 + 0.034 * p.sprint + 0.023 * Math.cos(gait * 2))
    const pitch = clamp(p.pitch, -1.15, 1.15)
    const drop =
      0.502 * p.crouch + bounce * (1 - 0.53 * p.crouch) + 0.091 * land + 0.064 * air + 0.032 * search
    const shift = 0.022 * sway
    const lean = 0.088 * stride + 0.12 * p.sprint + 0.267 * p.crouch + 0.18 * search + 0.072 * healing
    const push = -0.124 * p.crouch - 0.03 * land
    hips.position.copy(home)
    delta.set(shift, -drop, push).add(origin)
    hips.position.copy(hips.parent.worldToLocal(delta))
    rotate(5, 0, -0.14 * sway, 0.037 * sway)
    for (const pose of legs) pose(p, m)
    rotate(2, 0.57 * lean - 0.12 * pitch, 0.091 * sway, -0.036 * sway)
    rotate(1, 0.34 * lean - 0.11 * pitch - 0.008 * breath, 0.067 * sway, -0.052 * m.lateral * stride)
    rotate(0, 0.09 * lean - 0.074 * pitch + 0.009 * breath, 0.046 * sway, 0)
    rotate(4, -0.27 * lean - 0.22 * pitch + 0.11 * search, -0.025 * sway, 0.028 * sway)
    rotate(
      3,
      -0.59 * lean - 0.43 * pitch + 0.023 * breath + 0.205 * search + 0.12 * healing,
      -0.036 * sway,
      0.005 * breath,
    )
    // The two hands follow the same display prop through the existing
    // operator solver. An empty slot falls back to relaxed hand animation.
    prop.visible = p.slot !== 1 && (patrol || (p.appearance?.weapon ?? 1) > 0)
    prop.position.set(
      -0.015 + shift + 0.014 * sway,
      (patrol ? 1.26 : 1.182) -
        drop +
        0.005 * breath +
        0.084 * pitch +
        0.029 * reload -
        0.05 * search -
        0.063 * healing +
        0.019 * kick,
      (patrol ? 0.325 : 0.283) + push + 0.27 * lean + 0.01 * stride - 0.023 * kick,
    )
    prop.rotation.set(
      -0.09 + 0.036 * sway + 0.051 * search,
      -Math.PI / 2 - 0.145 + 0.043 * sway - 0.13 * kick,
      -0.46 -
        0.14 * p.sprint -
        0.235 * search +
        0.132 * pitch +
        0.285 * reload +
        0.055 * kick +
        0.018 * breath,
      'ZYX',
    )
    if (near) dressFor(settings)
    for (const pose of arms) pose(0.24 + 0.1 * breath + 0.25 * search, t)
  }
}
