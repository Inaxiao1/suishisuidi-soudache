import { meleeArc, meleeGrip } from './meleeMotion.js'
import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import { selected } from './armory.js'
import { exhibition, releaseModel } from './modelArt.js'

const { smoothstep } = MathUtils
// The climbing pair already has articulated fingertips, wrist centres and
// sleeves. Its right glove lives in a mirrored frame. Keep the prop in that
// frame for the whole gesture, including interruptions.
// In the reflected FieldRight parent, a handshake points the knuckles
// down -Z, the palm along +X (camera left after reflection), and the
// little finger down -Y. Cancel the surface offset around the grip here.
const upright = new Quaternion().setFromEuler(new Euler(Math.PI / 2, Math.PI / 2, meleeGrip.roll, 'YXZ'))

// Inward lean, wrist yaw and the two inspection angles about the forearm.
const poses = [
  [0.46, 0.33, 0.86, 1.24],
  [0.43, 0.36, 0.92, 1.27],
  [0.39, 0.31, 0.81, 1.16],
  [0.53, 0.42, 0.94, 1.3],
  [0.45, 0.36, 0.86, 1.24],
  [0.44, 0.29, 0.82, 1.14],
  [0.3, 0.31, 0.8, 1.02],
  [0.45, 0.36, 0.88, 1.25],
]

export function meleePose(pair) {
  const [left, right] = pair
  const arc = new Float64Array(6)
  const centre = new Vector3()
  let display
  return (p, t, tuck, active) => {
    if (display) display.root.visible = active
    if (!active) return
    const item = selected(p, 'melee')
    if (display?.style !== item) {
      if (display) releaseModel(display.root)
      display = exhibition(item, true)
      display.root.rotation.z = meleeGrip.edge
      right.hand.add(display.root)
    }
    const [cant, yaw, show, reverse] = poses[item.index] ?? poses[0]
    const { bob, sprint, phase, swayX, swayY } = p
    const weight = p.inspectWeight || 0
    const age = p.inspectAge || 0
    const turn = p.inspectTurn || 0
    const flip = Math.sin(turn * Math.PI)
    const [cross, reach, rise, roll, retreat, twist] = meleeArc(1 - (p.swing || 0), arc)
    const free = (1 - weight) * (1 - retreat)
    const stride = bob * free
    // Advance by distance, not wall time. Each wrist lags its own shoulder.
    // At full speed the hands alternate across the lower edge of the frame.
    const run = smoothstep(sprint, 0.04, 0.95) * free
    const arm = Math.sin(phase - 0.22) * stride
    const rightUp = Math.sin(phase + 0.19) * stride
    const leftUp = -Math.sin(phase - 0.12) * stride
    const heel = Math.cos(phase * 2 - 0.34) * stride
    const wrist = Math.sin(phase - 0.55) * stride
    const lower = 0.38 * Math.sin(p.switching * Math.PI) + 0.37 * p.heal + 0.45 * tuck
    const breathe = 0.0035 * Math.sin(t * 1.86)
    const lean = weight * (1 - smoothstep(age, 3.4, 4.6))
    const tilt = Math.sin(age * 3.1 + item.index * 0.37)
    const shift = (p.strafe || 0) * free
    const land = (p.land || 0) * free
    const bank = (p.slide || 0) * free
    const drift = 0.0028 * Math.sin(t * 1.51 + 0.39)
    const rest = 1 - weight
    right.hand.position.set(
      -0.207 -
        0.007 * rest +
        drift +
        0.013 * arm +
        swayX +
        0.016 * shift +
        run * (-0.035 + 0.032 * arm) +
        0.36 * cross +
        0.032 * twist +
        weight * (0.082 + 0.013 * turn + 0.017 * flip),
      -0.127 -
        0.006 * rest -
        lower +
        breathe +
        0.009 * heel +
        0.008 * rightUp -
        0.03 * land +
        run * (-0.058 + 0.054 * rightUp) +
        swayY +
        0.131 * rise +
        0.033 * reach +
        0.028 * roll +
        weight * (0.067 - 0.023 * flip + 0.009 * tilt),
      -0.424 -
        0.013 * arm -
        0.141 * reach +
        0.018 * cross +
        run * (0.013 - 0.066 * arm) +
        0.034 * lean -
        0.029 * weight * flip,
    )
    right.hand.rotation.set(
      0.095 +
        0.042 * wrist +
        run * (0.14 + 0.21 * wrist) +
        0.025 * heel -
        0.29 * reach -
        0.1 * cross +
        0.15 * rise -
        lower -
        0.11 * land +
        weight * (0.013 - 0.21 * turn + 0.074 * tilt - 0.09 * flip),
      -yaw -
        run * (0.11 + 0.17 * wrist) -
        0.027 * arm +
        0.1 * rise -
        0.59 * cross -
        0.19 * reach +
        0.09 * shift +
        weight * (yaw - 0.52 - 0.18 * turn - 0.065 * tilt),
      -cant +
        0.025 * heel +
        0.07 * shift -
        0.21 * bank -
        run * (0.22 + 0.17 * wrist) -
        1.19 * roll -
        0.13 * twist +
        weight * (cant - show + (show - reverse) * turn + 0.24 * flip + 0.044 * tilt),
      'YXZ',
    )
    right.hand.quaternion.multiply(upright)
    right.surface.rotation.set(0, 0, -meleeGrip.roll)
    centre.set(-meleeGrip.x, -meleeGrip.y, 0)
    right.surface.position.copy(centre).applyQuaternion(right.surface.quaternion)
    right.flex(0, 0, 0, 0, 'wrap')
    right.follow(right.wrist)
    // Pull the free hand below the returning edge until the wrist recovers.
    left.hand.position.set(
      -0.208 -
        0.012 * arm -
        drift +
        swayX * 0.65 -
        0.018 * shift -
        0.092 * retreat -
        0.038 * roll +
        run * (-0.05 + 0.047 * leftUp),
      -0.156 -
        lower +
        breathe -
        0.012 * arm +
        0.012 * heel -
        0.036 * land +
        swayY * 0.71 -
        0.104 * retreat -
        0.102 * roll -
        0.121 * weight +
        run * (-0.108 + 0.098 * leftUp),
      -0.465 + 0.025 * arm + 0.033 * retreat + 0.035 * bank + run * (0.005 + 0.083 * arm),
    )
    left.hand.rotation.set(
      2.49 + 0.053 * arm + 0.17 * retreat - 0.15 * weight + 0.15 * run * wrist + 0.32 * run,
      0.79 - 0.08 * wrist + 0.22 * retreat - 0.105 * run,
      -0.56 + 0.044 * arm + 0.23 * retreat - 0.26 * run + 0.18 * leftUp * run + 0.08 * shift,
      'YXZ',
    )
    left.surface.quaternion.identity()
    left.surface.position.set(-0.087, -0.015, 0)
    left.flex(0.442 + 0.043 * Math.sin(1.49 * t) - 0.075 * retreat, 0, 0.36, run)
    left.follow(left.wrist)
  }
}
