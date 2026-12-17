import { inspectionRound } from './receiverArt.js'
import { inspectionRight } from './inspectionPose.js'
import { meleePose } from './meleePose.js'
import { gloveSkin } from './digits.js'
import { settleFore } from './forePose.js'
import { wristSolver } from './handRig.js'
import * as T from 'three'
import { V, PI, mesh, box, bar, group, batch, cyl } from './render.js'

const point = (a) => new V(...a)

// Loft through elliptical sections with a parallel-transport frame. The cross
// section can compress at joints without twisting the seam into the palm.
function sculpt(parent, sections, material, reference, detail = 4, width = 20, warp) {
  const path = new T.CatmullRomCurve3(sections.map(point), false, 'catmullrom', 0.42)
  const profile = new T.CatmullRomCurve3(
    sections.map((p) => new V(p[3], p[4] ?? p[3], 0)),
    false,
    'catmullrom',
    0.38,
  )
  const pos = [],
    uv = [],
    idx = [],
    colors = []
  let u = point(reference),
    length = 0,
    last = path.getPoint(0)
  const count = (sections.length - 1) * detail
  for (let j = 0; j <= count; j++) {
    const t = j / count,
      o = path.getPoint(t),
      dir = path.getTangent(t),
      r = profile.getPoint(t)
    length += last.distanceTo(o)
    last = o
    u.addScaledVector(dir, -dir.dot(u)).normalize()
    const v = new V().crossVectors(dir, u).normalize()
    for (let i = 0; i <= width; i++) {
      const a = (2 * PI * i) / width,
        cs = Math.cos(a),
        sn = Math.sin(a)
      const [b, f, hue] = warp?.(t, a, o) ?? [1, 1, null]
      const p = o
        .clone()
        .addScaledVector(u, cs * r.x * b)
        .addScaledVector(v, sn * r.y * f)
      pos.push(p.x, p.y, p.z)
      uv.push((i / width) * (width < 30 ? 0.9 : 2.2), length / 0.113)
      if (hue) colors.push(...hue)
      if (i && j) {
        const d = j * (width + 1) + i
        idx.push(d - width - 2, d - width - 1, d, d - width - 2, d, d - 1)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  if (colors.length) geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const ns = geo.attributes.normal
  for (let i = 0; i <= count; i++) {
    const j = i * (width + 1),
      n = new V()
        .fromBufferAttribute(ns, j)
        .add(new V().fromBufferAttribute(ns, j + width))
        .normalize()
    ns.setXYZ(j, n.x, n.y, n.z)
    ns.setXYZ(j + width, n.x, n.y, n.z)
  }
  if (Array.isArray(material)) {
    // Two finishes share the same ring of vertices and its interpolated normals.
    const [fabric, tip, section] = material
    const at = section * detail * width * 6
    mesh(parent, geo.clone().setIndex(idx.slice(at)), tip)
    geo.setIndex(idx.slice(0, at))
    return mesh(parent, geo, fabric)
  }
  return mesh(parent, geo, material)
}

function pipe(g, points, r, m, dashed = false) {
  const line = new T.CatmullRomCurve3(points.map(point))
  const n = Math.ceil(line.getLength() / 0.005)
  if (dashed) {
    for (let i = 0; i < n; i++)
      bar(g, line.getPoint(i / n).toArray(), line.getPoint((i + 0.58) / n).toArray(), r, m, 5)
  } else mesh(g, new T.TubeGeometry(line, Math.max(12, n), r, 7), m)
}
// The face sits on the radial side of the support wrist. All parts bake
// into the forearm's existing material batches and follow its solved roll.
function fieldWatch(rig, m) {
  const strap = group(rig, 0, -0.077, 0)
  for (const y of [-0.013, 0, 0.013]) {
    const edge = y !== 0
    const band = cyl(
      strap,
      -0.002,
      y,
      0.002,
      0.049 - y * 0.18,
      edge ? 0.002 : 0.025,
      edge ? m.seam : m.band,
      'y',
      40,
    )
    band.scale.z = 0.94
  }
  const mount = group(strap)
  mount.rotation.y = -0.45
  const face = group(mount, -0.049, 0, 0)
  face.rotation.y = -PI / 2
  face.rotation.z = -0.33
  box(face, 0, 0, 0, 0.054, 0.047, 0.014, m.dark, 0.005)
  for (const side of [-1, 1]) {
    box(face, 0.026 * side, 0, 0, 0.006, 0.035, 0.012, m.slate, 0.002)
    for (const h of [-1, 1]) {
      box(face, 0.026 * side, h * 0.015, 0, 0.008, 0.006, 0.014, m.dark, 0.001)
      cyl(face, 0.022 * side, h * 0.017, 0.007, 0.0014, 0.001, m.steel, 'z', 8)
    }
  }
  cyl(face, 0, 0, 0.007, 0.023, 0.006, m.slate, 'z', 12)
  cyl(face, 0, 0, 0.009, 0.021, 0.004, m.dark, 'z', 36)
  cyl(face, 0, 0, 0.011, 0.018, 0.001, m.inner, 'z', 36)
  for (let j = 0; j < 24; j++) {
    const a = (j * PI) / 12
    const tick = group(face)
    tick.rotation.z = a
    box(tick, 0, 0.015, 0.0118, 0.001, j % 6 === 0 ? 0.004 : 0.002, 0.0006, j % 3 === 0 ? m.enamel : m.slate)
  }
  for (const [angle, length] of [
    [0.98, 0.011],
    [-0.91, 0.014],
  ]) {
    const hand = group(face)
    hand.rotation.z = angle
    box(hand, 0, length / 2, 0.012, 0.0016, length, 0.0006, m.glow)
  }
  cyl(face, 0, 0, 0.0125, 0.002, 0.001, m.chrome, 'z', 12)
}

function forearm(scene, side, m) {
  const rig = group(scene)
  const skin = (t, a, o) => {
    const y = o.y
    const veins = 0.007 * Math.cos(a * 7 + y * 13) + 0.006 * Math.sin(a * 13 + Math.cos(y * 31) * 3)
    const w = 1 + veins + 0.06 * Math.cos(2 * a - y * 4) * Math.sin(t * 3) + 0.022 * Math.sin(a * 3 + 1.3 * t)
    const shade =
      0.5 +
      Math.min(0.51, Math.abs(y + 0.032) * 12) +
      0.046 * Math.cos(a * 5 + 12 * y) -
      0.25 * Math.exp(-Math.pow((y + 0.15) * 53, 2))
    return [w, w, [shade, shade * 0.96, shade * 0.91]]
  }
  sculpt(
    rig,
    [
      [0, -0.38, 0, 0.052, 0.052],
      [0, -0.29, 0, 0.062, 0.058],
      [0.003 * side, -0.217, 0.001, 0.061, 0.054],
      [0.003 * side, -0.16, 0.003, 0.054, 0.049],
      [0.003 * side, -0.105, 0.002, 0.045, 0.039],
      [0.002 * side, -0.067, 0, 0.038, 0.034],
      [0, -0.038, 0, 0.036, 0.032],
      [0, -0.026, 0, 0.033, 0.029],
      [0, -0.021, 0, 0.001, 0.001],
    ],
    m.skin,
    [1, 0, 0],
    5,
    48,
    skin,
  )
  const crease = (t, a, o) => {
    const l = o.y
    const amp = 0.044 + 0.018 * Math.sin(a * 3)
    const n =
      1 +
      amp * Math.sin(9 * a + l * 18 + Math.sin(a * 4 + 2 * l)) +
      0.026 * Math.cos(a * 18 + l * 28) +
      0.025 * Math.cos(a * 3 - l * 116)
    return [n, n]
  }
  // The raised arm can cross the entire frame on a wide screen. Continue
  // the existing fabric around the elbow so its open end stays off screen.
  const sleeve =
    side > 0
      ? [
          [-0.212, -1.16, 0, 0.098],
          [-0.108, -0.805, 0, 0.104],
          [-0.042, -0.646, 0, 0.092],
          [-0.018, -0.574, 0, 0.099],
          [-0.011, -0.555, 0, 0.087],
          [-0.004, -0.535, 0, 0.095],
          [0, -0.483, 0, 0.09],
        ]
      : [
          [0, -1.05, 0, 0.103],
          [0, -0.76, 0, 0.097],
          [0, -0.59, 0, 0.09],
          [0, -0.557, 0, 0.084],
          [0, -0.522, 0, 0.094],
        ]
  sculpt(
    rig,
    [
      ...sleeve,
      [0, -0.38, 0, 0.077],
      [0, -0.317, 0, 0.08],
      [0, -0.282, 0, 0.071],
      [0, -0.25, 0, 0.075],
      [0, -0.233, 0, 0.082],
      [0, -0.213, 0, 0.069],
      [0, -0.201, 0, 0.076],
      [0, -0.181, 0, 0.075],
      [0, -0.169, 0, 0.067],
      [0, -0.164, 0, 0.071],
      [0, -0.152, 0, 0.07],
      [0, -0.144, 0, 0.063],
      [0, -0.148, 0, 0.046],
    ],
    m.canvas,
    [1, 0, 0],
    5,
    60,
    crease,
  )
  sculpt(
    rig,
    [
      [0, -0.164, 0, 0.07],
      [0, -0.16, 0, 0.072],
      [0, -0.157, 0, 0.072],
      [0, -0.154, 0, 0.071],
    ],
    m.seam,
    [1, 0, 0],
    3,
    60,
    crease,
  )
  const patch = group(rig)
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6
    const seam = []
    for (let j = 0; j <= 5; j++) {
      const y = -0.211 + 0.012 * j
      const r = crease(0, a, { y })[0] * (j < 3 ? 0.074 : 0.069)
      seam.push([Math.cos(a) * r, y, -Math.sin(a) * r])
    }
    pipe(patch, seam, 0.0007, m.band)
  }
  // Keep the fastening on the forearm, clear of the heel of the palm.
  const cuff = group(rig, 0, -0.009, 0)
  cuff.scale.set(0.99, 0.97, 0.99)
  sculpt(
    cuff,
    [
      [0, -0.052, 0, 0.034, 0.032],
      [0, -0.05, 0, 0.042, 0.037],
      [0, -0.04, 0, 0.044, 0.038],
      [0, -0.012, 0, 0.045, 0.04],
      [0, -0.003, 0, 0.046, 0.039],
      [0, 0.01, 0, 0.039, 0.034],
      [0, 0.017, 0, 0.027, 0.024],
    ],
    m.cuff,
    [1, 0, 0],
  )
  for (const y of [-0.045, -0.014]) {
    const line = []
    for (let i = 0; i <= 32; i++)
      line.push([0.0449 * Math.cos((i * PI) / 16), y, 0.0392 * Math.sin((i * PI) / 16)])
    pipe(cuff, line, 0.001, m.pad)
  }
  const strap = group(cuff, 0, -0.029, 0.037)
  box(strap, 0, 0, 0, 0.066, 0.033, 0.011, m.black, 0.004)
  box(strap, 0, 0, 0.005, 0.058, 0.026, 0.004, m.glove, 0.002)
  for (let i = 0; i < 8; i++) box(strap, -0.024 + i * 0.004, 0, 0.007, 0.0015, 0.019, 0.001, m.rubber, 0.0004)
  box(strap, 0.017, 0, 0.007, 0.018, 0.019, 0.002, m.glove, 0.001)
  for (let j = 0; j < 3; j++)
    box(strap, 0.011 + 0.005 * j, 0, 0.008, 0.002, 0.011, 0.001, m.pad).rotation.z = -0.35
  for (let i of [-1, 1])
    pipe(
      strap,
      [
        [-0.027, i * 0.012, 0.007],
        [0.027, i * 0.012, 0.007],
      ],
      0.00046,
      m.glove,
      true,
    )
  if (side < 0) fieldWatch(rig, m)
  batch(rig)
  return wristSolver(rig, side)
}

// An authored pose locates the centre of an interaction in camera space.
// Position the skeleton relative to that centre without stretching any bone.
function supportingHand(root, panel) {
  const hand = group(root)
  const { wrist, flex, surface } = gloveSkin(hand, panel)
  return { hand, wrist, flex, surface }
}

// The first-person pair shares the same sculpt, stitching and finger meshes
// as the normal glove. Mirror at the wrist, not at the camera origin.
export function fieldHands(scene, m, panel) {
  const groupRoot = group(scene)
  groupRoot.visible = false
  const pair = [-1, 1].map((side) => {
    const mirror = group(groupRoot)
    mirror.scale.x = -side
    const glove = supportingHand(mirror, panel)
    glove.hand.name = side < 0 ? 'FieldLeft' : 'FieldRight'
    return { ...glove, side, follow: forearm(groupRoot, side, m) }
  })
  const smooth = T.MathUtils.smoothstep
  const melee = meleePose(pair)
  return (p, time, tuck) => {
    const { climbTime: t, contactPoint: point } = p
    const climbing = !!point && t > 0.045 && t < 0.79
    const equipped = p.slot === 1 && !climbing
    groupRoot.visible = climbing || equipped
    melee(p, time, tuck, equipped)
    if (!climbing) return
    for (const { hand, wrist, flex, surface, side, follow } of pair) {
      surface.quaternion.identity()
      surface.position.set(-0.094, -0.008, 0)
      const u = t - 0.026 * side
      const plant = smooth(u, 0.045, 0.233)
      const release = smooth(u, 0.476, 0.745)
      const contact = plant - release
      const bow = Math.sin(PI * plant)
      const pull = smooth(u, 0.225, 0.575)
      const depth = T.MathUtils.clamp(-point.z, 0.36, 0.7)
      const x = T.MathUtils.clamp(point.x, -0.16, 0.16)
      const y = T.MathUtils.clamp(point.y, -depth * 0.51, 0.06)
      hand.position.set(
        -0.305 + contact * (0.107 - side * x) + 0.032 * bow - 0.053 * release,
        -0.49 + contact * (0.455 + y) + 0.078 * bow - 0.087 * pull,
        -0.33 - (depth - 0.33) * contact + 0.05 * release,
      )
      hand.rotation.set(
        PI - 0.18 - 0.51 * (1 - plant) + 0.37 * release,
        1.47 - 0.23 * bow,
        -0.42 + 0.25 * pull,
        'YXZ',
      )
      flex(1.09 - 0.23 * pull + 0.16 * release, 0, 0.74)
      follow(wrist)
    }
  }
}

export function hands(scene, root, m, panel) {
  const left = supportingHand(root, panel)
  const mirror = group(root)
  mirror.scale.x = -1
  const right = supportingHand(mirror, panel)
  right.hand.rotation.set(1.44, 1.03, -0.02, 'YXZ')
  right.flex(0, 0, 0, 0, 'vertical')
  // Seated between the index and thumb pads in the pinched hand.
  const round = group(right.surface, .081, .06, -.033)
  inspectionRound(round, m)
  batch(round)
  round.visible = false
  const firing = inspectionRight(root,right,round)
  const followLeft = forearm(scene, -1, m)
  const followRight = forearm(scene, 1, m)
  const contact = new V()
  const held = new V(-0.08574, -0.01884, 0)
  let fore
  return {
    ...left,
    rightPose: firing.pose,
    flex(open, carry, spread, lock = 0, fit) {
      const free = T.MathUtils.smoothstep(open, 0, 0.7)
      const support = (1 - free) * (1 - carry) * (1 - lock)
      if (fore) {
        fore.weight = support
        if (fit) {
          fit.fore = fore.fore
          fit.weight = support
        }
      }
      left.flex(open, carry, spread, 0, fit ?? fore, lock)
      left.surface.rotation.set(0, (fore?.yaw ?? 0.48) * support, (fore?.roll ?? 0.1) * support, 'YXZ')
      contact.set(-0.092 - 0.019 * support, -0.024 - 0.015 * support, 0)
      if (fore) contact.lerp(fore.heel, fore.weight)
      contact.lerp(held, lock)
      left.surface.position.copy(contact).applyQuaternion(left.surface.quaternion)
    },
    fit(pose) {
      fore = pose?.fore
      if (fore) settleFore(fore, this)
      const y = pose?.y ?? -0.083
      const z = pose?.z ?? 0.067
      const widthOffset = ((pose?.breadth ?? 1) - 1) * 0.022
      firing.fit(right.hand.position.set(-0.001 - widthOffset, y - 0.017, z + 0.002))
      firing.pose(null, 0, 0, 1)
    },
    move(shoulder, lock = 0, wrapFront = false) {
      followLeft(left.wrist, shoulder, (1 - lock) * (1 - (fore?.weight || 0)), wrapFront ? lock : 0)
      right.surface.quaternion.identity()
      right.surface.position.set(-0.082, -0.035, 0)
      followRight(right.wrist, shoulder, 1)
      firing.finish()
    },
  }
}
