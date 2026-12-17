import { Euler, Matrix4, Vector3, MathUtils } from 'three'
import { track } from './reload.js'

// First-person character posing. Horizontal landmarks are in the illustrator's
// 1000-unit picture. The vertical offsets belong to the glove rig, measured
// downwards in its local coordinates. Never apply them to the wardrobe actor.
const landmarks = [
  [343, 83],
  [341, 66],
  [332, 82],
  [504, 108, 1.18],
  [374, 90],
  [305, 91, 1.07],
  [444, 99, 1.07],
  [628, 73, 1.06],
  [268, 66, 1.1],
  [309, 75, 1.1],
  [285, 83],
  [299, 88],
  [293, 87],
  [232, 84],
  [249, 73, 1.06],
  [216, 65],
  [286, 63],
  [236, 84],
  [282, 87],
  [238, 40],
  [304, 88],
  [308, 87],
  [298, 86],
  [293, 86],
]

// Shared clips can have different rear grip centres in the illustration.
const rearSeats = {
  41: [484, 98, 1.12],
  43: [484, 98, 1.12],
  59: [484, 98, 1.12],
  60: [484, 98, 1.12],
  70: [355, 71, 1.07],
}
export function portraitPose(frame) {
  const point = rearSeats[frame?.style?.id] ?? landmarks[frame?.rig?.id ?? frame?.style?.id]
  if (!point || !frame.mark) return null
  const [u, v, breadth = 1] = point
  return {
    z: frame.x - u * 0.001 * frame.width + 0.006,
    y: -v * 0.001 * frame.stretch,
    breadth: Math.min(1.22, breadth * (1 + 0.45 * (frame.stretch - 1))),
  }
}

// Fit the two holds and the pivot once, using the visible triangles. Each
// screen edge is a plane. Intersect the limiting planes in each dimension,
// then reserve enough depth for the tighter of the two constraints.
// The original gameplay camera and the animation clock are untouched.
export function inspectFrame(model, angle, aspect, fov) {
  const view = new Matrix4().makeRotationFromEuler(angle)
  model.updateWorldMatrix(true, true)
  view.multiply(model.matrixWorld.clone().invert())
  const world = new Matrix4(),
    p = new Vector3()
  const y = Math.tan(MathUtils.degToRad(fov * 0.5)) * 0.855
  // A wider monitor has extra space either side of the hands. Bound the
  // horizontal fit so its center does not drift left on panoramic displays.
  const x = y * Math.min(aspect, 2.32) * 0.925
  let front = -Infinity,
    up = -Infinity,
    down = -Infinity,
    left = -Infinity,
    right = -Infinity
  model.traverseVisible((node) => {
    const a = node.isMesh && node.geometry.attributes.position
    if (!a) return
    world.multiplyMatrices(view, node.matrixWorld)
    for (let i = 0; i < a.count; i++) {
      p.fromBufferAttribute(a, i).applyMatrix4(world)
      front = Math.max(front, p.z)
      up = Math.max(up, p.z + p.y / y)
      down = Math.max(down, p.z - p.y / y)
      right = Math.max(right, p.z + p.x / x)
      left = Math.max(left, p.z - p.x / x)
    }
  })
  const d = Math.max(0.425, front + 0.187, (left + right) * 0.5, (up + down) * 0.5)
  return new Vector3((left - right) * x * 0.5, (down - up) * y * 0.5, -d)
}

// Wrist accents relative to the three fitted frames. A short counter-motion
// leads each change in direction. Long asymmetrical holds let the pose settle
// while the body continues breathing independently of the clip.
// seconds, x, y, depth, pitch, yaw, roll
const wrist = [
  [0, 0, 0, 0, 0, 0, 0],
  [0.088, -0.023, -0.056, 0.041, -0.072, -0.08, 0.109],
  [0.238, 0.027, -0.063, 0.022, -0.052, -0.093, 0.166],
  [0.373, 0.039, 0.011, -0.012, 0.029, -0.021, -0.075],
  [0.574, 0.022, -0.012, -0.005, -0.017, 0.015, 0.016],
  [0.966, 0.029, 0.002, 0.003, 0.008, -0.006, -0.026],
  [1.61, -0.006, -0.016, 0.012, -0.019, 0.043, -0.054],
  [2.075, 0.002, -0.004, 0.003, -0.002, 0.024, -0.017],
  [2.276, 0.018, 0.012, -0.015, 0.022, -0.014, -0.097],
  [2.449, 0.011, -0.059, -0.011, -0.027, -0.014, -0.046],
  [2.557, -0.022, -0.054, -0.024, -0.048, 0.008, 0.096],
  [2.697, -0.012, 0.011, -0.013, 0.021, 0.022, 0.067],
  [2.928, 0.004, -0.011, -0.006, -0.011, -0.003, -0.014],
  [3.388, -0.011, 0.003, 0.007, 0.009, 0.019, 0.021],
  [3.97, -0.021, -0.012, 0.011, -0.016, -0.015, 0.045],
  [4.213, -0.006, 0.004, -0.008, 0.015, -0.024, 0.082],
  [4.356, -0.031, -0.084, -0.028, -0.092, -0.081, 0.219],
  [4.486, -0.021, -0.086, 0.018, -0.161, -0.042, -0.149],
  [4.6, 0, 0, 0, 0, 0, 0],
]
export function inspectClip(model, camera) {
  let aspect, fov, poses, narrow
  const start = new Euler(0, 0, 0, 'YXZ')
  const pivot = start.clone()
  const end = start.clone()
  const next = new Vector3()
  const detail = new Float64Array(6)
  const lerp = MathUtils.lerp
  // Quadratic arc through all three landmarks, with a continuous tangent.
  function arc(a, b, c, u) {
    return lerp(a, c, u) + 4 * u * (1 - u) * (b - 0.5 * (a + c))
  }
  return (root, weight, turn, age = 0) => {
    const a = camera?.aspect || 16 / 9,
      f = camera?.fov || 57
    if (a !== aspect || f !== fov) {
      aspect = a
      fov = f
      // Lay the prop across the wide diagonal, then steepen the three
      // poses together as space narrows. Keep the original projection.
      narrow = 1 - MathUtils.smoothstep(a, 0.48, 1.73)
      const wide = MathUtils.smoothstep(a, 1.75, 2.8)
      start.set(0.398 + 0.778 * narrow - 0.122 * wide, 1.26 - 0.151 * narrow, -0.46 - 0.153 * narrow)
      pivot.set(0.25 + 0.755 * narrow - 0.07 * wide, 0.965 - 0.292 * narrow, 0.446 - 0.164 * narrow)
      end.set(0.451 + 0.637 * narrow - 0.12 * wide, 1.035 - 0.159 * narrow, 2.13 - 0.37 * narrow)
      poses = [start, pivot, end].map((r) => inspectFrame(model, r, aspect, fov))
      // Keep room for the elbow dip and the moving silhouette between
      // poses. All framing offsets are cached, independent of frame rate.
      for (const pose of poses) pose.z -= 0.022 + 0.044 * narrow + 0.035 * wide
      poses[1].y += 0.049 * (1 - narrow)
      poses[1].z -= 0.035 + 0.106 * narrow
    }
    const [first, mid, last] = poses
    const [x, y, z, pitch, yaw, roll] = track(wrist, age, detail)
    const lateral = 1 - 0.62 * narrow
    next.set(
      arc(first.x, mid.x, last.x, turn) + x * lateral,
      arc(first.y, mid.y, last.y, turn) + y,
      arc(first.z, mid.z, last.z, turn) + z,
    )
    root.position.lerp(next, weight)
    root.rotation.x = lerp(root.rotation.x, arc(start.x, pivot.x, end.x, turn) + pitch, weight)
    root.rotation.y = lerp(root.rotation.y, arc(start.y, pivot.y, end.y, turn) + yaw * lateral, weight)
    root.rotation.z = lerp(root.rotation.z, arc(start.z, pivot.z, end.z, turn) + roll, weight)
  }
}
