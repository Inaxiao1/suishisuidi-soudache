import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { clearGuard } from './forePose.js'
import { motionTime } from './weaponPerformance.js'
import { ramp, track } from './reload.js'

// Timed in seconds from the wrist leaving its rest. Camera space is in
// metres. Positive pitch raises the muzzle, negative roll exposes the well.
// The user footage shows the eye looking down the receiver, not a turntable.
const ar = [
  [0, 0.141, -0.177, -0.536, 0.068, 0.125, -0.036],
  [0.12, 0.136, -0.168, -0.52, 0.202, 0.347, 0.102],
  [0.34, 0.133, -0.088, -0.453, 0.511, 0.961, 0.574],
  [0.52, 0.151, -0.091, -0.462, 0.525, 0.95, 0.552],
  [0.81, 0.206, -0.102, -0.424, 0.804, 0.413, -0.206],
  [1.06, 0.219, -0.108, -0.396, 0.859, 0.357, -0.434],
  [1.31, 0.212, -0.115, -0.402, 0.846, 0.373, -0.415],
  [1.57, 0.198, -0.106, -0.427, 0.829, 0.425, -0.29],
  [1.97, 0.131, -0.099, -0.467, 0.494, 0.935, 0.521],
  [2.23, 0.126, -0.064, -0.44, 0.533, 1.017, 0.586],
  [2.32, 0.137, -0.086, -0.463, 0.494, 0.938, 0.542],
  [2.65, 0.082, -0.122, -0.475, 0.469, 0.428, 0.32],
  [2.97, 0.015, -0.135, -0.418, 0.419, 0.32, 0.91],
  [3.18, 0.04, -0.134, -0.435, 0.438, 0.35, 0.74],
  [3.54, 0.105, -0.145, -0.389, 0.475, 0.378, 1.06],
  [3.91, 0.126, -0.139, -0.397, 0.484, 0.39, 1.1],
  [4.16, 0.123, -0.149, -0.42, 0.45, 0.34, 0.84],
  [4.4, 0.153, -0.186, -0.478, 0.191, 0.172, 0.05],
  [4.6, 0.141, -0.177, -0.536, 0.068, 0.125, -0.036],
]
const m4 = [
  [0, 0.141, -0.177, -0.536, 0.068, 0.125, -0.036],
  [0.12, 0.136, -0.168, -0.52, 0.202, 0.347, -0.142],
  [0.34, 0.138, -0.092, -0.453, 0.571, 0.796, -0.71],
  [0.52, 0.153, -0.094, -0.452, 0.682, 0.697, -1.063],
  [0.81, 0.203, -0.096, -0.432, 0.807, 0.39, -0.912],
  [1.06, 0.219, -0.103, -0.416, 0.826, 0.357, -0.73],
  [1.31, 0.212, -0.105, -0.414, 0.81, 0.373, -0.706],
  [1.57, 0.198, -0.093, -0.427, 0.795, 0.425, -0.843],
  [1.97, 0.161, -0.089, -0.457, 0.827, 0.5, -0.59],
  [2.23, 0.17, -0.061, -0.44, 0.87, 0.485, -0.633],
  [2.32, 0.159, -0.08, -0.461, 0.814, 0.511, -0.58],
  ...ar.slice(11),
]
const ak = [
  [0, 0.141, -0.177, -0.536, 0.068, 0.125, -0.036],
  [0.14, 0.126, -0.167, -0.52, 0.202, 0.357, 0.102],
  [0.38, 0.113, -0.088, -0.453, 0.5, 0.951, 0.588],
  [0.53, 0.123, -0.091, -0.462, 0.515, 0.94, 0.552],
  [0.82, 0.203, -0.108, -0.417, 0.814, 0.447, -0.286],
  [1.1, 0.226, -0.115, -0.408, 0.832, 0.41, -0.454],
  [1.6, 0.212, -0.13, -0.42, 0.812, 0.39, -0.415],
  [2.06, 0.188, -0.126, -0.438, 0.777, 0.485, -0.29],
  [2.45, 0.141, -0.1, -0.46, 0.495, 0.922, 0.51],
  [2.77, 0.114, -0.073, -0.446, 0.535, 0.954, 0.578],
  [2.94, 0.127, -0.098, -0.461, 0.5, 0.938, 0.542],
  [3.31, -0.016, -0.136, -0.424, 0.364, 0.382, 0.874],
  [3.63, -0.03, -0.141, -0.431, 0.371, 0.339, 1.23],
  [4.02, -0.024, -0.133, -0.443, 0.382, 0.291, 1.02],
  [4.42, -0.041, -0.172, -0.47, 0.282, 0.277, 1.16],
  [4.74, -0.033, -0.119, -0.421, 0.407, 0.331, 1.19],
  [5.45, -0.052, -0.108, -0.422, 0.412, 0.337, 1.12],
  [6.18, -0.042, -0.13, -0.438, 0.377, 0.305, 1.15],
  [6.72, -0.052, -0.138, -0.426, 0.368, 0.35, 1.22],
  [7.07, -0.03, -0.125, -0.414, 0.394, 0.39, 1.33],
  [7.45, -0.018, -0.135, -0.433, 0.425, 0.354, 1.15],
  [7.67, 0.013, -0.141, -0.458, 0.4, 0.6, 0.78],
  [8.02, 0.124, -0.093, -0.442, 0.485, 0.914, 0.56],
  [8.17, 0.137, -0.113, -0.451, 0.51, 0.976, 0.6],
  [8.36, 0.122, -0.095, -0.436, 0.477, 0.948, 0.55],
  [8.58, 0.117, -0.113, -0.462, 0.375, 0.741, 0.43],
  [8.76, 0.142, -0.16, -0.49, 0.236, 0.24, -0.28],
  [9, 0.141, -0.177, -0.536, 0.068, 0.125, -0.036],
]
const compact = [
  [0, 0.141, -0.177, -0.536, 0.068, 0.125, -0.036],
  [0.48, 0.085, -0.122, -0.423, 0.633, 0.432, 0.98],
  [1.13, 0.073, -0.1, -0.382, 0.589, 0.546, 1.18],
  [1.88, 0.053, -0.144, -0.393, 0.544, 0.592, 1.26],
  [2.25, 0.062, -0.185, -0.442, 0.314, 0.51, 0.76],
  [2.61, 0.14, -0.123, -0.439, 0.76, 0.432, -0.763],
  [3.15, 0.138, -0.118, -0.438, 0.739, 0.35, -1.04],
  [3.93, 0.116, -0.131, -0.414, 0.667, 0.377, -1.17],
  [4.27, 0.127, -0.162, -0.433, 0.471, 0.33, -0.641],
  [4.6, 0.141, -0.177, -0.536, 0.068, 0.125, -0.036],
]
const pistol = [
  [0, 0.141, -0.141, -0.525, 0.068, 0.125, -0.036],
  [0.37, 0.118, -0.148, -0.412, 0.387, 0.476, -0.419],
  [0.82, 0.105, -0.076, -0.354, 0.647, 0.642, -0.65],
  [1.48, 0.106, -0.071, -0.341, 0.698, 0.6, -0.71],
  [1.81, 0.11, -0.11, -0.367, 0.494, 0.661, -0.642],
  [2.1, 0.083, -0.083, -0.384, 0.594, 0.678, -0.581],
  [2.53, 0.044, -0.091, -0.33, 0.42, 0.439, 0.82],
  [3.29, 0.063, -0.11, -0.345, 0.462, 0.575, 0.945],
  [3.57, 0.066, -0.138, -0.366, 0.364, 0.616, 0.748],
  [3.84, 0.056, -0.073, -0.397, 0.563, 0.458, 0.53],
  [4.32, 0.06, -0.16, -0.492, 0.27, 0.202, 0.169],
  [4.6, 0.141, -0.141, -0.525, 0.068, 0.125, -0.036],
]
const bolt = [
  [0, 0.141, -0.177, -0.536, 0.068, 0.125, -0.036],
  [0.45, 0.127, -0.163, -0.454, 0.41, 0.469, 0.613],
  [1.53, 0.14, -0.094, -0.451, 0.462, 0.551, 0.834],
  [2.14, 0.116, -0.096, -0.433, 0.446, 0.508, 0.9],
  [2.49, 0.129, -0.14, -0.454, 0.387, 0.587, -0.186],
  [2.98, 0.095, -0.097, -0.465, 0.497, 0.72, -0.665],
  [3.88, 0.108, -0.122, -0.478, 0.46, 0.697, -0.591],
  [4.26, 0.126, -0.167, -0.505, 0.327, 0.51, -0.376],
  [4.6, 0.141, -0.177, -0.536, 0.068, 0.125, -0.036],
]
const pump = [
  [0, 0.141, -0.177, -0.536, 0.068, 0.125, -0.036],
  [0.48, 0.133, -0.13, -0.415, 0.57, 0.41, 1.14],
  [1.05, 0.08, -0.096, -0.42, 0.42, 0.485, 1.48],
  [1.28, 0.062, -0.089, -0.435, 0.491, 0.475, 1.44],
  [2.02, 0.081, -0.148, -0.43, 0.382, 0.342, 0.73],
  [2.43, 0.144, -0.173, -0.419, 0.349, 0.478, -0.392],
  [2.83, 0.164, -0.124, -0.413, 0.576, 0.53, -1.81],
  [3.66, 0.175, -0.101, -0.423, 0.527, 0.527, -1.96],
  [4.04, 0.155, -0.151, -0.421, 0.508, 0.473, -1.8],
  [4.3, 0.148, -0.162, -0.463, 0.402, 0.41, -0.6],
  [4.6, 0.141, -0.177, -0.536, 0.068, 0.125, -0.036],
]
// On the AUG and P90 the magazine is behind the support hand.
// The opening turn exposes the rear housing rather than dropping a
// conventional box in front of the trigger.
const rear = [
  [0, 0.141, -0.177, -0.536, 0.068, 0.125, -0.036],
  [0.34, 0.111, -0.118, -0.466, 0.504, 0.568, 0.738],
  [1.08, 0.056, -0.09, -0.473, 0.563, 0.611, 1.06],
  [1.89, 0.084, -0.106, -0.478, 0.532, 0.513, 0.92],
  [2.23, 0.099, -0.165, -0.462, 0.372, 0.424, 0.418],
  [2.61, 0.123, -0.138, -0.505, 0.718, 0.415, -0.579],
  [3.21, 0.101, -0.083, -0.51, 0.792, 0.293, -1.76],
  [3.96, 0.099, -0.107, -0.515, 0.713, 0.335, -1.64],
  [4.32, 0.136, -0.147, -0.478, 0.284, 0.275, -0.869],
  [4.6, 0.141, -0.177, -0.536, 0.068, 0.125, -0.036],
]
const marksman = [
  [0, 0.141, -0.177, -0.536, 0.068, 0.125, -0.036],
  [0.42, 0.064, -0.11, -0.456, 0.392, 0.684, -0.56],
  [1.18, 0.043, -0.079, -0.425, 0.337, 0.758, -0.79],
  [1.91, 0.069, -0.101, -0.459, 0.421, 0.735, -0.92],
  [2.46, 0.102, -0.167, -0.483, 0.452, 0.566, 0.014],
  [2.84, 0.078, -0.11, -0.486, 0.638, 0.484, 0.82],
  [3.78, 0.091, -0.122, -0.464, 0.535, 0.485, 1.04],
  [4.21, 0.134, -0.198, -0.465, 0.328, 0.344, 0.377],
  [4.6, 0.141, -0.177, -0.536, 0.068, 0.125, -0.036],
]
const belt = [
  [0, 0.141, -0.177, -0.536, 0.068, 0.125, -0.036],
  [0.33, 0.102, -0.183, -0.473, 0.226, 0.268, 0.322],
  [0.98, 0.111, -0.145, -0.445, 0.267, 0.248, 0.421],
  [1.38, 0.133, -0.168, -0.46, 0.372, 0.292, 0.238],
  [1.86, 0.082, -0.124, -0.453, 0.426, 0.46, -0.645],
  [2.53, 0.073, -0.077, -0.494, 0.51, 0.596, -1.024],
  [2.81, 0.094, -0.097, -0.511, 0.572, 0.638, -0.946],
  [3.31, 0.105, -0.09, -0.525, 0.546, 0.59, -1.02],
  [3.87, 0.133, -0.135, -0.462, 0.41, 0.482, -0.444],
  [4.17, 0.125, -0.163, -0.463, 0.266, 0.227, 0.16],
  [4.6, 0.141, -0.177, -0.536, 0.068, 0.125, -0.036],
]
const poses = { ar, ak, compact, pistol, bolt, pump, rear, marksman, belt }

export function createInspection(camera, fallback, cartridge) {
  const values = new Float64Array(6)
  const target = new Vector3()
  return (root, p, weight) => {
    const keys = p.inspectKind === 'ar' && cartridge?.userData.m4Box != null ? m4 : poses[p.inspectKind]
    if (!keys) return fallback(root, weight, p.inspectTurn || 0, p.inspectAge)
    const [x, y, z, rx, ry, rz] = track(keys, motionTime(p.inspectKind, p.inspectAge), values)
    const aspect = camera?.aspect || 16 / 9
    const breadth = Math.min(1, aspect / 1.62)
    const close = p.inspectKind === 'ak' || p.inspectKind === 'ar'
    const right = p.inspectKind === 'ak' ? hold(p.inspectAge, 2.94, 3.55, 7.57, 8.03) : 0
    target.set(
      (x + (close ? 0.019 : 0) - 0.086 * right) * breadth,
      y + (close ? 0.01 : 0),
      z + (close ? 0.047 : 0) + 0.084 * right - 0.18 * (1 - breadth),
    )
    root.position.lerp(target, weight)
    root.rotation.x += (rx - 0.041 * right - root.rotation.x) * weight
    root.rotation.y += ((ry + 0.22 * right) * breadth - root.rotation.y) * weight
    root.rotation.z += (rz - root.rotation.z) * weight
  }
}
const hold = (t, a, b, c, d) => ramp(t, a, b) - ramp(t, c, d)
const magPistol = [
  [0.47, -0.054, -0.245, -0.396, 0.51, 0.44, -0.57],
  [0.82, -0.126, -0.171, -0.359, 0.428, -0.13, -0.82],
  [1.11, -0.139, -0.128, -0.339, 0.459, -0.24, -0.87],
  [1.49, -0.13, -0.136, -0.348, 0.571, -0.211, -0.81],
  [1.72, -0.089, -0.215, -0.394, 0.441, 0.34, -0.617],
]
// The palm transports the magazine upright. With a longer inspection
// we linger in the same relaxed pose before retracing the arc.
const magazine = [
  [0.39, -0.079, -0.163, -0.496, 0.425, 0.925, 0.503],
  [0.59, -0.159, -0.161, -0.461, 0.239, 0.694, 0.42],
  [0.735, -0.151, -0.122, -0.4, -0.201, 0.445, 0.372],
  [0.91, -0.128, -0.087, -0.376, -0.648, 0.399, 0.274],
  [1.096, -0.112, -0.082, -0.335, -0.806, 0.263, 0.213],
  [1.32, -0.114, -0.083, -0.34, -0.774, 0.228, 0.208],
  [1.49, -0.131, -0.102, -0.372, -0.485, 0.236, 0.26],
  [1.66, -0.148, -0.149, -0.439, 0.166, 0.602, 0.427],
  [1.946, -0.085, -0.158, -0.511, 0.468, 0.91, 0.542],
]

// The palm carries a single rigid box. Present the feed lips, lower the
// heel slightly, then bring the box upright before approaching the well.
// Times here are inspection seconds. Reload clips retime the same motion.
const carryBox = [
  [0.29, -0.18, -0.56, -0.486, 0.41, 0.48, -0.025],
  [0.49, -0.183, -0.206, -0.458, 0.81, 0.61, 0.054],
  [0.65, -0.154, -0.076, -0.378, 1.095, 0.61, 0.14],
  [0.77, -0.153, -0.082, -0.382, 1.063, 0.621, 0.166],
  [0.881, -0.13, -0.119, -0.344, 0.5, -0.157, 0.155],
  [1.047, -0.092, -0.054, -0.267, 0.039, -0.795, 0.085],
  [1.31, -0.093, -0.056, -0.269, 0.064, -0.817, 0.074],
  [1.424, -0.098, -0.061, -0.279, 0.095, -0.789, 0.065],
  [1.62, -0.125, -0.121, -0.364, 0.439, -0.22, -0.165],
  [1.78, -0.114, -0.124, -0.361, 0.833, 0.55, -0.43],
  [2.11, -0.079, -0.089, -0.35, 0.83, 0.526, -0.577],
]

export function magazineMotion(root, prop, support, contact, camera) {
  const local = new Quaternion(),
    rotation = new Quaternion(),
    angles = new Euler(0, 0, 0, 'YXZ')
  const valuesCenter = new Vector3(),
    target = new Vector3(),
    center = new Vector3(),
    values = new Float64Array(6)
  const hand = support.hand
  if (contact) center.copy(contact.edge).addScaledVector(contact.along, 0.04).setX(0)

  function present(age, away, clip = carryBox) {
    if (!away) return
    const breadth = Math.min(1, (camera?.aspect || 16 / 9) / 1.62)
    local.copy(root.quaternion).invert()
    const [x, y, z, a, b, c] = track(clip, age, values)
    target.set(x * breadth, y, z - 0.12 * (1 - breadth)).sub(root.position).applyQuaternion(local)
    rotation.setFromEuler(angles.set(a, b, c)).premultiply(local)
    target.sub(valuesCenter.copy(center).applyQuaternion(rotation))
    prop.position.lerp(target, away)
    prop.quaternion.slerp(rotation, away)
  }

  const socket = prop.position.clone()
  function grasp(lock, presentation = 0) {
    if (contact.m4Box != null) {
      // The display path passes the socket twice. Only the last few
      // centimetres of housing clearance depend on its distance.
      contact.presentation = presentation
      contact.seated = 1 - ramp(prop.position.distanceTo(socket), 0.016, 0.061)
    }
    const bow = Math.sin(Math.PI * lock)
    target.copy(contact.edge).applyQuaternion(prop.quaternion).add(prop.position)
    hand.position.lerp(target, lock)
    hand.position.x -= 0.087 * bow
    hand.position.y -= 0.036 * bow
    hand.quaternion.slerp(rotation.copy(prop.quaternion).multiply(contact.rotation), lock)
    if (prop.userData.grip) {
      clearGuard(hand, prop.userData, lock)
      // Align the knuckles before closing the last distance to the face.
      if (contact.wrapFront) {
        hand.position.z -= (contact.m4Box != null ? 0.12 : 0.114) * bow * lock
        hand.position.x += (contact.m4Box != null ? 0.036 : 0.091) * ramp(lock, 0.41, 0.88) * bow
        hand.position.y -= 0.042 * bow * lock
        if (prop.userData.cant) hand.position.x -= 0.003 * (lock / (lock + 0.012)) * (1 - lock)
      }
      hand.position.y -= (0.004 + Math.max(0, 0.125 + contact.edge.y)) * bow
    }
    return 0.81 * bow
  }

  // Inspecting withdraws and returns the same magazine without exchanging ammunition.
  function examine(p, weight) {
    const kind = p.inspectKind,
      t = motionTime(kind, p.inspectAge)
    const isAK = kind === 'ak'
    const pistol = kind === 'pistol'
    const box = contact?.m4Box != null
    const exchange = pistol || ((isAK || kind === 'ar') && contact && !prop.userData.exchangeOnly)
    const breadth = Math.min(1, (camera?.aspect || 16 / 9) / 1.62)
    const reach = isAK
      ? hold(t, 0.04, 0.36, 2.91, 3.23) + hold(t, 7.76, 8, 8.39, 8.66)
      : pistol
        ? hold(t, 0.115, 0.4, 2.07, 2.37)
        : hold(t, 0.04, 0.34, 2.34, 2.63)
    // On cancellation fold the thumb back before releasing the wrist.
    const lock = exchange ? reach * (box ? ramp(weight, 0, 0.45) : weight) : 0
    let open = 0
    if (lock) {
      const away =
        weight *
        (pistol
          ? hold(t, 0.41, 0.77, 1.54, 1.99)
          : box ? hold(t, 0.395, 0.636, 1.74, 2.1)
          : hold(t, 0.39, 0.8, isAK ? 2.16 : 1.53, isAK ? 2.77 : 2.23))
      const pull =
        weight *
        (pistol
          ? hold(t, 0.37, 0.61, 1.79, 2.03)
          : hold(t, 0.36, 0.55, isAK ? 2.55 : 2.02, isAK ? 2.78 : 2.23))
      if (pistol) prop.visible = pull > 0.13
      prop.position.y -= pull * 0.153
      prop.position.z -= (isAK ? 0.038 : 0.003) * pull
      const age = isAK ? t - 0.6 * ramp(t, 0.89, 2.16) : t
      present(age, away, box ? carryBox : pistol ? magPistol : magazine)
      const presentation = box ? hold(t, 0.71, 1.01, 1.44, 1.73) * ramp(weight, 0.48, 1) : 0
      open = grasp(lock, presentation)
    }
    if (pistol && !lock) {
      // The support palm cups the slide after seating the magazine.
      const check = weight * hold(t, 2.51, 2.92, 3.57, 4.03)
      const bend = Math.sin(Math.PI * check)
      hand.position.lerp(target.set(-0.005, -0.008, 0.009), check)
      hand.position.x -= 0.06 * bend
      hand.quaternion.slerp(rotation.setFromEuler(angles.set(0.15, 0.06, -0.09)), check)
      open = 0.69 * bend + 0.06 * check
    }
    if (kind === 'pump') {
      const loose = weight * hold(t, 1.04, 1.42, 2.35, 2.76)
      hand.position.x -= loose * 0.112
      hand.position.y -= loose * 0.074
      hand.position.z += loose * 0.145
      open = 0.81 * loose
    }
    // Only loose poses counter-rotate. A fitted palm already follows
    // the guard. Applying another roll as the magazine lock hits zero
    // produces a one-frame wrist snap at the end of the AK inspection.
    if (!prop.userData.grip && !lock && kind !== 'pistol') {
      const roll = Math.min(0, root.rotation.z)
      const turn = ramp(-roll, 0.07, 0.52)
      const peel = Math.sin(Math.PI * turn)
      hand.rotation.z -= turn * roll
      hand.position.y -= 0.014 * peel
      hand.position.x -= 0.012 * peel
      open = Math.max(open, 0.25 * peel)
    }
    if (lock) support.flex(open, lock, open * 0.18, lock, contact)
    else support.flex(open, 0, open * 0.18)
    support.rightPose?.(kind, t, weight, breadth, p.ammo > 0)
    support.move(p.shoulder, lock, contact?.wrapFront)
  }
  return { grasp, examine }
}

// Mirror the arm once, outside the skeleton. The camera-space inspection
// hand approaches the same receiver point before and after the close-up.
const palm = [
  [3.74, 0.074, -0.098, -0.468, 1.09, 0.74, 0.51],
  [4.34, 0.142, -0.212, -0.451, 1.26, 0.86, 0.182],
  [4.64, 0.204, -0.186, -0.411, 1.175, 0.934, 0.081],
  [5.03, 0.206, -0.077, -0.354, 1.53, 0.871, 0.553],
  [5.49, 0.213, -0.076, -0.352, 1.48, 0.816, 0.531],
  [5.97, 0.208, -0.073, -0.354, 1.21, 0.93, 0.461],
  [6.39, 0.176, -0.071, -0.367, 1.16, 1.02, 0.575],
  [6.67, 0.184, -0.14, -0.421, 1.54, 1.142, 0.183],
  [7.02, 0.084, -0.096, -0.476, 1.24, 0.873, 0.423],
]
const pinch = [
  [50, 74, 0.62, 5, 5],
  [44, 63, 0.58, 0, 1],
  [53, 73, 0.63, -3, -3],
  [41, 79, 0.62, -8, -5],
  [42, 60, 88, 39, 36],
]
export function inspectionRight(root, right, round) {
  const neutral = right.hand.quaternion.clone(),
    home = new Vector3()
  const orientation = new Quaternion(),
    target = new Vector3(),
    local = new Quaternion(),
    q = new Quaternion(),
    angles = new Euler(0, 0, 0, 'YXZ')
  const values = new Float64Array(6)
  const fan = [
    [40, 64, 0.62, 5, 5],
    [22, 32, 0.42, 1, 1],
    [26, 32, 0.43, -5, -6],
    [26, 39, 0.57, -10, -8],
    [40.7, 51, 88, 30.5, 26.5],
  ]
  const fit = { weight: 0, fore: pinch.map((j) => j.slice()) }
  const up = new Vector3(0, 1, 0),
    axis = new Vector3()
  const inverse = new Matrix4()
  let turn = 0
  let active = false
  return {
    fit(position) {
      home.copy(position)
      active = true
    },
    finish() {
      if (!round.visible) return
      const angle = 0.04 + turn * 1.41
      axis.set(-Math.sin(angle), -Math.cos(angle), -0.13)
      axis.transformDirection(inverse.copy(right.surface.matrixWorld).invert())
      round.quaternion.setFromUnitVectors(up, axis)
    },
    pose(kind, t, weight, breadth, loaded) {
      const ak = kind === 'ak'
      const timed =
        kind === 'action'
          ? 1
          : ak
            ? hold(t, 3.22, 3.54, 7.35, 7.75)
            : kind === 'ar'
              ? hold(t, 2.59, 2.93, 3.45, 4.11)
              : kind === 'pistol'
                ? 0
                : kind === 'belt'
                  ? hold(t, 0.08, 0.35, 1.05, 1.43)
                  : kind === 'rear' || kind === 'compact'
                    ? hold(t, 0.18, 0.42, 1.63, 1.96)
                    : kind === 'bolt'
                      ? hold(t, 0.24, 0.57, 1.36, 1.86)
                      : 0
      const lift = weight * timed
      if (!active && !lift) return
      active = lift > 0
      const hand = right.hand
      hand.position.copy(home)
      hand.quaternion.copy(neutral)
      round.visible = false
      if (!lift) {
        right.flex(0, 0, 0, 0, 'vertical')
        return
      }
      const show = ak ? hold(t, 3.84, 4.61, 6.65, 7.17) : 0
      const curve = Math.sin(Math.PI * lift)
      target.set(ak ? -0.064 : -0.057, 0.021, ak ? -0.027 : -0.05)
      if (kind === 'bolt') target.set(-0.072, 0.01, 0.038)
      if (kind === 'action') target.set(-0.061, 0.015, 0.022 + 0.058 * t)
      if (kind === 'belt') target.set(-0.047, 0.082, -0.086)
      q.setFromEuler(angles.set(1.53, 1.16, -0.97))
      if (show) {
        const [x, y, z, a, b, c] = track(palm, t, values)
        local.copy(root.quaternion).invert()
        const point = hand.position
          .set((x - 0.102) * breadth, y + 0.059, z + 0.126 - 0.11 * (1 - breadth))
          .sub(root.position)
          .applyQuaternion(local)
        point.x *= -1
        target.lerp(point, show)
        local.multiply(orientation.setFromEuler(angles.set(a, b + 0.68, c + 0.32)))
        local.y *= -1
        local.z *= -1
        q.slerp(local, show)
      }
      hand.position.copy(home).lerp(target, lift)
      hand.position.x -= curve * 0.104
      hand.position.z += curve * 0.044
      hand.quaternion.slerp(q, lift)
      fit.weight = ak && loaded ? weight * hold(t, 3.55, 3.98, 7.12, 7.41) : 0
      // 04:11.6–04:12.8. The free fingers extend separately while the
      // thumb and index stay opposed. Compensate for the mirrored parent
      // only after the wrist solver has applied its final correction.
      const splay = hold(t, 5.49, 5.77, 6.57, 6.91)
      for (let i = 0; i < 5; i++) {
        const u = i === 2 || i === 3 ? hold(t, 5.53 + i * 0.025, 5.83 + i * 0.025, 6.56, 6.83) : splay
        for (let j = 0; j < 5; j++) fit.fore[i][j] = pinch[i][j] + (fan[i][j] - pinch[i][j]) * u
      }
      turn = ramp(t, 5.53, 6.43)
      round.position.set(0.0805 + 0.011 * splay, 0.0595 + 0.0015 * splay, -0.025 - 0.005 * splay)
      fit.firing = 1 - ramp(lift, 0, 0.43)
      right.flex(curve * 0.7, 0, 0.25, 0, fit)
      round.visible = fit.weight > 0.97 && show > 0.01 && loaded
    },
  }
}
