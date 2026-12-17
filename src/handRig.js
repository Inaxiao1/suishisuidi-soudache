import { Bone, MathUtils, Matrix4, Quaternion, Skeleton, Vector3 } from 'three'

const { clamp, lerp, smoothstep, DEG2RAD } = MathUtils
const mm = (x, y, z) => new Vector3(x, y, z).multiplyScalar(0.001)

// Wrist space: +X follows the middle metacarpal, +Y faces the palm,
// +Z runs across to the little finger. Mirror once, outside the skeleton.
// Joint centres and phalanx lengths in mm, including the fingertip pad.
export const digits = [
  { name: 'Index', base: [92, 0, -32], lengths: [40, 24, 23], radius: 10.65 },
  { name: 'Middle', base: [96, -2, -10], lengths: [44, 27, 24], radius: 11.05 },
  { name: 'Ring', base: [91, -1, 12], lengths: [41, 25, 23], radius: 10.36 },
  { name: 'Little', base: [82, 2, 32], lengths: [33, 19, 20], radius: 9.25 },
  { name: 'Thumb', base: [23, 8, -22], lengths: [39, 31, 26], radius: 13.1 },
]
// MCP flexion, PIP flexion, distal coupling, lateral spread, axial roll.
// The last row controls the thumb saddle, its opposition, MCP and IP.
const rest = [
  [14, 31, 0.31, 7, 6],
  [20, 36, 0.34, 1, 1],
  [26, 43, 0.35, -3, -4],
  [31, 48, 0.38, -8, -10],
  [44, 34, 86, 25, 24],
]
// Unloaded fingers at the hip curl less than the raised action pose.
const hanging = [
  [10, 22, 0.28, 4, 5],
  [14, 27, 0.31, 1, 1],
  [19, 32, 0.33, -2, -3],
  [25, 38, 0.35, -6, -7],
  [33, 17, 86, 19, 16],
]
const plant = [
  [2, 7, 0.16, 11, 4],
  [1, 5, 0.16, 3, 0],
  [4, 8, 0.2, -4, -3],
  [7, 13, 0.22, -13, -7],
  [59, 15, 59, 10, 8],
]
const wrap = [
  [63, 77, 0.63, 2, 1],
  [67, 79, 0.67, 0, 0],
  [59, 78, 0.66, -1, -1],
  [42, 79, 0.62, -4, -3],
  [42, 60, 88, 39, 36],
]
// The support palm covers the firing hand, with both thumbs forward.
// Keep the fingertips clear of the extended trigger finger.
const support = [
  [56, 39, 0.85, 2, 2],
  [57, 41, 0.86, 0, 0],
  [58, 39, 0.81, -1, -1],
  [59, 39, 0.78, -4, -3],
  [26, 3, 86, 12, 9],
]
const fist = [
  [77, 103, 0.6, 2, 3],
  [82, 105, 0.59, 0, 0],
  [77, 106, 0.58, -1, -2],
  [75, 107, 0.61, -2, -5],
  [43, 46, 88, 40, 39],
]
const vertical = [
  [53, 69, 0.62, 3, 4],
  [59, 74, 0.59, 0, 0],
  [55, 74, 0.63, -1, -1],
  [40, 77, 0.57, -4, -4],
  [45, 66, 81, 25, 22],
]
const cradle = [
  [27, 47, 0.51, 3, 3],
  [32, 50, 0.56, 1, 1],
  [31, 54, 0.55, -2, -2],
  [25, 56, 0.5, -5, -4],
  [41, 58, 75, 25, 17],
]

// A broad contact patch across the palm. Leave room for the object between
// the thumb and the fingers, independently of the running fist pose.
const carried = [
  [39, 47, 0.44, 2.4, 3],
  [38, 54, 0.52, 0.8, 1],
  [35, 56, 0.55, -1, -1],
  [27, 54, 0.52, -2.4, -3],
]
const narrowThumb = [54, 59, 70, 23, 13]
const wideThumb = [52, 79, 55, 18, 10]
// On very wide, shallow feed housings the thumb must brace lower down.
const shallowThumb = [38, 79, 65, 24, 20]
// Reach around the front edge. The thumb runs up the left face and
// the progressively shorter fingers close on the opposite face.
const tallThumb = [48, 0, -10, 12, 7]
const frontWrap = [
  [28, 54, 0.57, 3, 1],
  [38, 60, 0.62, 1, 1],
  [49, 63, 0.63, -1, -1],
  [52, 69, 0.59, -3, -4],
]
// MCP flexion and thumb opposition measured on the four M4 magazine
// profiles. The joint limits and segment lengths are shared by all four.
const sideWrap = [
  [69.6, 70.1, 68.3, 49.6, 104, 9.3],
  [67.6, 69.5, 67.6, 52.4, 103, 8.4],
  [67.3, 69.4, 67.9, 55.5, 106, 11.9],
  [67.9, 69.7, 68.1, 56.8, 103, 3.95],
].map(([index, middle, ring, little, thumb, opposition]) => [
  [index, 61, 0.58, 3, 1],
  [middle, 66, 0.56, 1, 1],
  [ring, 61, 0.57, -2, -1],
  [little, 58, 0.55, 5, 3],
  [thumb, opposition, 55, 16, 22],
])
// Side presentation: saddle pivot (mm), opposition and joint angles
// (degrees), calibrated on each of the four M4 shells.
const upperThumb = [
  [-7.81, 34.9, -35.74, 58.26, 62.36, 156.76, 61, 19.25],
  [-3.07, 27.1, -35.83, 82.1, 59.9, 121.19, 50.27, 35.26],
  [-4.95, 27.28, -36.48, 82.5, 60.82, 120.9, 49.81, 35.67],
  [-8.46, 28.22, -34.17, 82.6, 61.49, 124.54, 47.23, 39.05],
]
// Under the near lip the thumb can fold into the web. The housing
// requires additional clearance only on the last part of the travel.
const bracedThumb = [111, -4, 57, 25, 26]
const edgeThumb = [61, 9, 68, 8, 8]

export function createHandRig() {
  const bones = []
  function add(parent, name, origin) {
    const b = new Bone()
    b.name = name
    b.position.copy(origin)
    if (parent) parent.add(b)
    b.userData.index = bones.length
    bones.push(b)
    return b
  }
  const wrist = add(null, 'Wrist', mm(0, 0, 0))
  const ring = add(wrist, 'RingMetacarpal', mm(17, 0, 7))
  const little = add(wrist, 'LittleMetacarpal', mm(17, 1, 18))
  const chains = digits.map(({ name, base, lengths }, index) => {
    let parent = index === 2 ? ring : index === 3 ? little : wrist
    const links = lengths.map((_, j) => {
      const offset = j ? mm(lengths[j - 1], 0, 0) : mm(...base).sub(parent.position)
      const joint = add(parent, name + (j + 1), offset)
      // Half-angle skin support keeps the glove's outer knuckle round.
      const pad = add(parent, name + 'Pad' + (j + 1), offset)
      parent = joint
      return { joint, pad }
    })
    const tip = mm(lengths[2], 0, 0)
    return { links, tip }
  })
  // The palm side stays in wrist space. The opposing flanks turn with
  // the first metacarpal so the cloth spans the base as the thumb folds.
  const web = {
    joint: add(wrist, 'Thenar', new Vector3()),
    pad: add(wrist, 'ThenarPad', new Vector3()),
    inner: add(chains[4].links[0].joint, 'ThumbFan', new Vector3()),
    outer: add(chains[4].links[0].joint, 'ThumbHeel', new Vector3()),
  }
  wrist.updateMatrixWorld(true)
  const skeleton = new Skeleton(bones)
  function set(link, x, y, z) {
    link.joint.rotation.set(x * DEG2RAD, y * DEG2RAD, z * DEG2RAD, 'YZX')
    link.pad.quaternion.identity().slerp(link.joint.quaternion, 0.5)
  }
  // Closing, opening and supporting are independent of time and of the
  // interpolated wrist transform. No mesh or bone scales during a pose.
  function pose(open, carry = 0, spread = 0, curl = 0, contact = null, grip = 0) {
    const span = grip ? clamp((contact.width - 0.032) / 0.023, 0, 1) : 0
    const shallow = grip && !contact.broad ? smoothstep(contact.width, 0.051, 0.06) : 0
    const fixed = contact === 'support' ? support : contact === 'vertical' ? vertical : contact === 'wrap' ? wrap : null
    const relaxedPose = contact === 'hang' ? hanging : rest
    const close = clamp(curl, 0, 1)
    const loose = clamp(open, 0, 1)
    const fan = clamp(spread, 0, 1)
    const load = clamp(carry, 0, 1)
    const high = upperThumb[contact?.m4Box]
    const lean = high ? (contact.presentation ?? 0) * grip : 0
    const arc = Math.sin(Math.PI * lean)
    const brace = high ? (1 - lean) * grip * (1 - smoothstep(loose, 0, 0.09)) : 0
    // Uncurl the fingers and lift the opposing thumb before the palm
    // passes the handguard lip. Both ends of the motion stay at rest.
    const lift = contact?.fore && !grip
      ? 2.5 * smoothstep(1 - contact.weight, 0, 0.002) * smoothstep(contact.weight, 0.8, 1)
      : 0
    const { joint, pad } = chains[4].links[0]
    // Offset the saddle along an arc to clear the corner. Always reset
    // from the bind pose, including on a cancelled reload or a switch.
    const base = digits[4].base
    const pivot = high ?? base
    joint.position.set(
      lerp(base[0], pivot[0], lean) - 13 * arc - brace,
      lerp(base[1], pivot[1], lean) - (6 - 3 * lean) * arc + 5 * brace,
      lerp(base[2], pivot[2], lean) + 16 * brace,
    ).multiplyScalar(0.001)
    pad.position.copy(joint.position)
    const cup = fixed ? 0.26 : lerp(close + (1 - close) * (0.24 + 0.12 * load) * (1 - loose), 0.08, grip)
    ring.rotation.z = 0.059 * cup
    little.rotation.z = 0.128 * cup
    for (let i = 0; i < chains.length; i++) {
      const { links } = chains[i]
      const thumb = i === 4
      const release = relaxedPose === hanging ? 1 : smoothstep(loose, 0.016 * i, 0.48 + 0.033 * i)
      // A hand reaching back to the guard is never a flat landing palm.
      // Leave more curl in the shorter fingers until contact is restored.
      const flat = smoothstep(loose, 0.49, 1) * (0.7 + 0.3 * fan) *
        (contact?.fore && contact.firing === undefined && !thumb ? 0.47 - 0.1 * i : 1)
      const clench = smoothstep(close, 0.036 * (thumb ? 4 : 3 - i), 1 - (thumb ? 0 : 0.025 * i))
      const channel = (k) => {
        if (fixed) return fixed[i][k]
        const support = lerp(cradle[i][k], wrap[i][k], load * 0.65)
        const relaxed = lerp(relaxedPose[i][k], plant[i][k], flat)
        let base = lerp(lerp(support, relaxed, release), fist[i][k], clench)
        if (contact?.firing) base = lerp(base, vertical[i][k], contact.firing)
        if (contact?.fore) {
          base = lerp(base, contact.fore[i][k], contact.weight)
          if (k === 0) base += thumb ? lift : -lift
        }
        if (!grip) return base
        let target
        if (contact.m4Box != null) target = (sideWrap[contact.m4Box] ?? sideWrap[0])[i][k]
        else if (!thumb) target = (contact.wrapFront ? frontWrap : carried)[i][k]
        else if (contact.wrapFront) target = k === 1 ? contact.opposition : tallThumb[k]
        else if (contact.broad) target = edgeThumb[k]
        else target = lerp(lerp(narrowThumb[k], wideThumb[k], span), shallowThumb[k], shallow)
        const saddle = thumb && (contact.broad || contact.wrapFront)
        const axis = thumb && !saddle ? 1 : 0
        const releaseAngle = saddle ? 13 : thumb ? 9 : -19
        const adjust = k === axis ? contact.offsets[i] + loose * releaseAngle : 0
        if (contact.m4Box != null) {
          const unwind = smoothstep(loose, 0, 0.068)
          if (thumb) {
            if (k === 0) target += 7 * unwind
            if (k === 1) target -= 28 * Math.max(unwind, contact.seated ?? 0)
          } else if (k === 0) target -= 11 * unwind
        }
        if (thumb && brace) {
          const clearance = k === 1 ? 13 * (contact.seated ?? 0) : 0
          target = lerp(target, bracedThumb[k] - clearance, brace)
        }
        if (thumb && lean) {
          target = lerp(target, high[k + 3], lean)
          if (k === 0) target += 26 * arc
          if (k === 1) target += 16 * arc
        }
        return lerp(base, target + adjust, grip)
      }
      if (thumb) {
        set(links[0], channel(2), channel(0), channel(1))
        const reach = smoothstep(lean, 0, 0.77)
        // Restore the palm's bearing surface when returning to the guard.
        const cupThumb = contact?.fore ? (contact.weight ?? 0) : 0
        web.joint.position.set(-0.006 * reach, 0.002 * reach + 0.002 * cupThumb, -0.008 * reach - 0.008 * brace)
        web.pad.position.set(
          -0.023 * reach - 0.006 * brace + 0.023 * cupThumb,
          0.026 * reach + 0.008 * brace + 0.029 * cupThumb,
          -0.021 * reach - 0.017 * brace,
        )
        web.inner.position.set(0, -0.018 * brace, 0)
        web.outer.position.set(0, 0.006 * brace, 0.011 * brace)
        set(links[1], 0, 0, channel(3))
        set(links[2], 0, 0, channel(4))
      } else {
        const pip = channel(1)
        set(links[0], channel(4), channel(3), channel(0))
        set(links[1], 0, 0, pip)
        set(links[2], 0, 0, pip * channel(2))
      }
    }
  }
  return { wrist, ring, little, web, skeleton, chains, pose }
}

// The wrist and cuff are animated in the player's view space. The incoming
// pose is absolute on each frame, including when changing the active hand.
export function wristSolver(rig, side) {
  const forward = new Vector3(),
    palm = new Vector3(),
    outer = new Vector3()
  const dir = new Vector3(),
    lateral = new Vector3(),
    dorsal = new Vector3()
  const basis = new Matrix4()
  rig.name = side < 0 ? 'LeftForearm' : 'RightForearm'
  const elbow = new Vector3(),
    goal = new Vector3(),
    local = new Vector3()
  const correction = new Quaternion(),
    neutral = new Quaternion()
  const distal = new Vector3(1, 0, 0)
  return (anchor, shoulder, solve = 0, grasp = 0) => {
    const surface = anchor.parent
    const hand = surface.parent
    hand.getWorldPosition(goal)
    const dst = side < 0 ? -0.29 : 0.38
    elbow.set(dst + 0.24 * goal.x, -0.46 + goal.y * 0.21, -0.2 + 0.16 * goal.z)
    if (shoulder) {
      elbow.x += 1.42 * shoulder.x + 0.39 * shoulder.yaw
      elbow.y += 0.78 * shoulder.y + side * 0.23 * shoulder.roll
      elbow.z += shoulder.z + side * 0.17 * shoulder.yaw
    }
    if (solve) {
      // In a moving prop's frame, keep the contact fixed. Return the excess
      // swing to the entire hand before solving the elbow. Transform the goal
      // as a point so this is also correct for the reflected right-hand rig.
      hand.worldToLocal(local.copy(elbow)).negate().normalize()
      const initial = surface.quaternion
      const inverse = correction.copy(initial).invert()
      local.applyQuaternion(inverse)
      const angle = Math.acos(clamp(local.x, -1, 1))
      if (angle > 0.55) {
        surface.position.applyQuaternion(inverse)
        correction.setFromUnitVectors(distal, local).slerp(neutral, 1 - solve * (1 - 0.55 / angle))
        surface.quaternion.multiply(correction)
        surface.position.applyQuaternion(surface.quaternion)
      }
    }
    anchor.getWorldPosition(rig.position)
    // Split the motion at the wrist. The palm may flex more than it
    // deviates sideways. Follow its roll with the dorsal side of the cuff.
    forward.setFromMatrixColumn(anchor.matrixWorld, 0).normalize()
    palm.setFromMatrixColumn(anchor.matrixWorld, 1).normalize()
    outer.setFromMatrixColumn(anchor.matrixWorld, 2).normalize()
    dir.subVectors(rig.position, elbow).normalize()
    const distance = Math.max(0.21, dir.dot(forward))
    // Once fingers close around a box, the forearm must carry the
    // rotation. Allow only a small amount of bend at the cuff.
    const flexLimit = lerp(0.77, 0.14, grasp)
    const sideLimit = lerp(0.415, 0.105, grasp)
    const bend = flexLimit * Math.tanh(dir.dot(palm) / (distance * flexLimit))
    const deviation = sideLimit * Math.tanh(dir.dot(outer) / (distance * sideLimit))
    dir.copy(forward).addScaledVector(palm, bend).addScaledVector(outer, deviation).normalize()
    lateral.crossVectors(palm, dir).normalize()
    dorsal.crossVectors(lateral, dir)
    rig.quaternion.setFromRotationMatrix(basis.makeBasis(lateral, dir, dorsal))
  }
}
