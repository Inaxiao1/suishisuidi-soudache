import { Vector3, Quaternion, Euler } from 'three'
import { ramp, track } from './reload.js'

export function applyShoulder(root, shoulder) {
  if (!shoulder) return
  root.position.x += shoulder.x
  root.position.y += shoulder.y
  root.position.z += shoulder.z
  root.rotation.x += shoulder.pitch
  root.rotation.y += shoulder.yaw
  root.rotation.z += shoulder.roll
}

const PI = Math.PI
// Pose channels: time, translation, pitch, yaw and roll in the view rig.
// Both clips start and end with the live movement pose blended in.
const A = [
  [0, 0.141, -0.177, -0.571, 0.068, 0.125, -0.036],
  [0.086, 0.156, -0.211, -0.545, 0.091, 0.159, -0.124],
  [0.155, 0.186, -0.179, -0.514, 0.307, 0.354, -0.462],
  [0.267, 0.251, -0.127, -0.481, 0.611, 0.684, -0.987],
  [0.32, 0.244, -0.13, -0.493, 0.584, 0.697, -0.928],
  [0.42, 0.23, -0.133, -0.499, 0.552, 0.671, -0.892],
  [0.65, 0.226, -0.124, -0.494, 0.534, 0.693, -0.886],
  [0.83, 0.235, -0.146, -0.501, 0.512, 0.673, -0.784],
  [0.979, 0.214, -0.139, -0.52, 0.573, 0.724, -0.967],
  [1.091, 0.212, -0.13, -0.502, 0.559, 0.691, -1.032],
  [1.178, 0.209, -0.142, -0.507, 0.531, 0.691, -1.017],
  [1.238, 0.241, -0.108, -0.486, 0.652, 0.62, -1.104],
  [1.306, 0.214, -0.129, -0.503, 0.566, 0.686, -0.981],
  [1.412, 0.224, -0.115, -0.507, 0.587, 0.69, -1.012],
  [1.62, 0.209, -0.104, -0.528, 0.549, 0.67, -0.958],
  [1.736, 0.215, -0.108, -0.518, 0.561, 0.659, -0.969],
  [1.825, 0.192, -0.151, -0.528, 0.426, 0.526, -0.715],
  [1.943, 0.138, -0.219, -0.543, 0.084, 0.19, -0.167],
  [2.016, 0.134, -0.179, -0.581, 0.084, 0.105, 0.012],
  [2.09, 0.141, -0.177, -0.571, 0.068, 0.125, -0.036],
]
const B = [
  [0, 0.141, -0.177, -0.571, 0.068, 0.125, -0.036],
  [0.052, 0.136, -0.188, -0.563, 0.076, 0.152, -0.037],
  [0.107, 0.151, -0.132, -0.542, 0.41, 0.292, -0.191],
  [0.182, 0.179, -0.067, -0.527, 0.738, 0.483, -0.477],
  [0.32, 0.154, -0.092, -0.552, 0.648, 0.493, -0.421],
  [0.48, 0.16, -0.091, -0.554, 0.655, 0.521, -0.46],
  [0.665, 0.178, -0.097, -0.541, 0.632, 0.563, -0.596],
  [0.84, 0.224, -0.132, -0.491, 0.671, 0.61, -1.046],
  [1.06, 0.217, -0.14, -0.484, 0.645, 0.605, -1.136],
  [1.218, 0.21, -0.128, -0.495, 0.623, 0.63, -1.152],
  [1.284, 0.208, -0.139, -0.499, 0.597, 0.641, -1.121],
  [1.354, 0.242, -0.094, -0.476, 0.718, 0.596, -1.234],
  [1.433, 0.21, -0.124, -0.501, 0.616, 0.636, -1.116],
  [1.501, 0.217, -0.11, -0.49, 0.646, 0.642, -1.144],
  [1.56, 0.216, -0.109, -0.5, 0.631, 0.636, -1.096],
  [1.658, 0.19, -0.094, -0.516, 0.652, 0.581, -0.876],
  [1.756, 0.128, -0.153, -0.555, 0.446, 0.392, -0.336],
  [1.803, 0.109, -0.157, -0.565, 0.358, 0.307, -0.201],
  [1.958, 0.132, -0.201, -0.551, 0.092, 0.104, 0.091],
  [2.095, 0.147, -0.17, -0.573, 0.085, 0.145, -0.054],
  [2.25, 0.141, -0.177, -0.571, 0.068, 0.125, -0.036],
]
// A second mesh stays on screen during the exchange. It never teleports
// between the visible outgoing and incoming positions.
const outA = [
  [0.71, 0, 0, 0, 0.015, 0, 0],
  [0.794, 0, -0.019, 0.001, 0.008, 0, 0],
  [0.922, 0.003, -0.153, 0.034, 0.113, 0.051, 0.037],
]
const inA = [
  [0.384, -0.248, -0.449, 0.074, -0.44, 0.062, -0.552],
  [0.562, -0.09, -0.211, 0.06, -0.286, 0.021, -0.315],
  [0.67, -0.071, -0.065, 0.043, -0.124, 0.043, -0.344],
  [0.749, -0.063, -0.043, 0.035, -0.164, 0.059, -0.335],
  [0.903, -0.103, -0.196, -0.02, -0.202, 0.23, -0.431],
  [1.016, -0.037, -0.133, -0.014, -0.137, 0.14, -0.102],
  [1.109, -0.004, -0.058, -0.004, -0.032, 0.026, -0.014],
  [1.163, 0, -0.045, 0, 0.015, 0, 0],
  [1.228, 0, 0, 0, 0.015, 0, 0],
]
const inB = [
  [0.793, -0.219, -0.51, 0.073, 0.594, -0.15, -0.227],
  [0.959, -0.158, -0.323, 0.038, 0.718, -0.207, -0.25],
  [1.067, -0.075, -0.163, 0.024, 0.391, -0.18, -0.159],
  [1.144, -0.009, -0.061, 0.006, 0.079, -0.065, -0.034],
  [1.214, 0, -0.043, 0, 0.015, 0, 0],
  [1.271, 0, -0.04, 0, 0.015, 0, 0],
  [1.347, 0, 0, 0, 0.015, 0, 0],
]
const hold = (t, a, b, c, d) => ramp(t, a, b) - ramp(t, c, d)
const home = new Vector3(0, -0.075, -0.1)
const grip = new Vector3(0, 0.001, -0.266)
export function createReloadPose(root, prop, support, parent = root) {
  const old = prop.clone()
  const local = new Quaternion(),
    resting = new Quaternion().setFromEuler(new Euler(-0.057, 0.006, -0.055, 'YXZ')),
    loose = new Quaternion().setFromEuler(new Euler(0.43, -0.2, -0.29, 'YXZ')),
    fan = new Quaternion().setFromEuler(new Euler(1.175, 0.76, 0.75, 'ZYX'))
  const at = new Vector3()
  parent.add(old)
  const values = new Float64Array(6),
    target = new Vector3(),
    offset = new Vector3()
  function place(node, keys, t) {
    const [x, y, z, rx, ry, rz] = track(keys, t, values)
    node.position.set(x, y, z).add(home)
    node.rotation.set(rx, ry, rz)
  }
  return function pose(p, weight, inspect, low = 0) {
    const t = (1 - p.reload) * p.reloadTime,
      dry = p.reloadEmpty
    const hand = support.hand
    prop.visible = true
    old.visible = false
    prop.position.copy(home)
    prop.rotation.set(0.015, 0, 0)
    hand.position.copy(grip)
    hand.rotation.set(-0.057, 0.006, -0.055)
    let open = 0,
      carry = 0,
      spread = 0
    const shoulder = p.shoulder
    if (p.reload) {
      const [x, y, z, pitch, yaw, roll] = track(dry ? B : A, t, values)
      const kick = p.jolt || 0,
        side = p.nudge || 0
      root.position.lerp(target.set(x + 0.008 * side, y + 0.015 * kick, z + 0.014 * kick), weight)
      root.rotation.x += (pitch - root.rotation.x + 0.032 * kick) * weight
      root.rotation.y += (yaw - root.rotation.y + 0.014 * side) * weight
      root.rotation.z += (roll - root.rotation.z - 0.026 * side) * weight
    }
    // Apply the torso once, before solving any camera-space wrist targets.
    applyShoulder(root, shoulder)
    root.position.y -= 0.29 * low
    root.rotation.x -= 0.54 * low
    if (p.reload) {
      if (dry) {
        old.visible = t < 0.52
        const u = Math.max(0, t - 0.145)
        old.position
          .copy(home)
          .add(offset.set(0.4 * u * u, -0.59 * u - 4.83 * u * u, 0.075 * u + 1.61 * u * u))
        old.rotation.set(0.015 + u * u * 9, u * u * 7, -u * u * 6)
        prop.visible = t > 0.79
        place(prop, inB, t)
      } else {
        prop.visible = t > 0.384
        place(prop, inA, t)
        old.visible = t < 1.6
        if (old.visible) {
          place(old, outA, t)
          const follow = ramp(t, 0.732, 0.894)
          old.position.lerp(
            offset.set(0.061, -0.043, 0.009).applyQuaternion(prop.quaternion).add(prop.position),
            follow,
          )
          old.rotation.y += (prop.rotation.y - old.rotation.y) * follow
          old.rotation.x += (prop.rotation.x + 0.131 - old.rotation.x) * follow
          old.rotation.z += (prop.rotation.z - 0.084 - old.rotation.z) * follow
          const sink = ramp(t, 1.324, 1.578)
          old.position.y -= 0.552 * sink
          old.position.z += 0.14 * sink
          old.rotation.x += 0.44 * sink
        }
      }
      const leave = ramp(t, 0.008, dry ? 0.16 : 0.194)
      const away = dry ? hold(t, 0.132, 0.423, 0.81, 1.025) : hold(t, 0.063, 0.294, 0.39, 0.573)
      const take = dry ? ramp(t, 0.492, 0.622) : ramp(t, 0.237, 0.305)
      const back = dry ? ramp(t, 1.612, 1.993) : ramp(t, 1.668, 1.99)
      const palm = dry ? hold(t, 1.61, 1.775, 1.796, 1.981) : 0
      const sweep = dry ? 0 : hold(t, 1.318, 1.571, 1.73, 1.979)
      carry = leave * (1 - back)
      target.copy(home).add(offset.set(-0.025, -0.087, 0.012))
      if (take > 0) {
        offset.set(-0.004, -0.12, -0.009).applyQuaternion(prop.quaternion).add(prop.position)
        target.lerp(offset, take)
      }
      if (!dry) target.lerp(offset.set(0.05, -0.704, 0.137), sweep)
      if (dry) {
        const accent = hold(t, 1.392, 1.587, 1.657, 1.815)
        target.lerp(offset.set(-0.034, -0.103, -0.093), accent)
      }
      const down = dry ? hold(t, 0.162, 0.441, 0.62, 0.815) : hold(t, 0.032, 0.286, 0.31, 0.396)
      target.lerp(offset.set(-0.174, -0.577, 0.048), down)
      hand.position.lerp(target, carry)
      const arc = Math.sin(PI * leave) + Math.sin(PI * back)
      hand.position.x -= 0.095 * arc
      hand.position.y -= 0.044 * arc

      const turn = dry ? ramp(t, 0.492, 0.801) : ramp(t, 0.217, 0.382)
      hand.rotation.set(
        -0.057 + (1.384 + turn * prop.rotation.x) * carry - 0.48 * away - 0.904 * palm,
        0.006 + turn * prop.rotation.y * carry - 0.195 * arc + 0.326 * palm,
        -0.055 + turn * prop.rotation.z * carry - 0.157 * arc + 0.65 * palm,
      )
      if (palm > 0) {
        local.copy(root.quaternion).invert()
        at.set(-0.234 + 0.083 * ramp(t, 1.744, 1.94), -0.079 + 0.045 * ramp(t, 1.55, 1.76), -0.564)
        at.sub(root.position).applyQuaternion(local)
        hand.position.lerp(at, palm)
        hand.quaternion.slerp(local.multiply(fan), palm)
      }
      open = Math.max(
        (dry ? 0.74 : 1) * Math.sin(PI * leave),
        Math.sin(PI * back) * (dry ? 0.61 : 0.89),
        palm * 0.74,
      )
      spread = palm
    }
    if (p.reloadBlend < 1) {
      const release = 1 - p.reloadBlend
      hand.position.lerp(grip, release)
      hand.quaternion.slerp(resting, release)
      open *= p.reloadBlend
      spread *= p.reloadBlend
      carry *= p.reloadBlend
    }
    if (prop.userData.exchangeOnly) {
      // Continuous costume silhouettes use the animation only in transit.
      const appear = ramp(t, dry ? 0.15 : 0.54, dry ? 0.25 : 0.69)
      const leave = 1 - ramp(t, dry ? 1.2 : 1.1, dry ? 1.35 : 1.23)
      old.visible = old.visible && appear > 0
      prop.visible = Boolean(p.reload) && prop.visible && leave > 0
      old.scale.setScalar(appear)
      prop.scale.setScalar(leave)
    }
    if (inspect > 0) {
      // Fingers let go first, then the palm moves outside the silhouette.
      // The elbow leads the return. Wrist rotation stays in camera space,
      // even when an interruption reverses the middle of the wrist arc.
      const returning = p.inspectTurn || 0
      const free = ramp(inspect, 0, 0.776 + 0.122 * returning) * (1 - weight)
      const bow = Math.sin(PI * free)
      const sweep = 0.058 + 0.023 * returning
      local.copy(root.quaternion).invert()
      at.set(
        -0.214 + 0.042 * returning - 0.079 * free,
        -0.312 - 0.123 * free,
        -0.492 - 0.054 * returning + free * 0.054,
      )
      at.sub(root.position).applyQuaternion(local)
      hand.position.lerp(at, free)
      offset.set(-sweep * bow, 0.026 * bow, 0.063 * bow).applyQuaternion(local)
      hand.position.add(offset)
      hand.quaternion.slerp(local.multiply(loose), free)
      open = Math.max(open, 0.76 * bow + 0.21 * free)
      spread = Math.max(spread, bow * 0.31)
    }
    support.flex(open, carry, spread)
    support.move(Math.min(1, weight + inspect), shoulder)
  }
}
