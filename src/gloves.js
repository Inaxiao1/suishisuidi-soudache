import { fingerSet, gripFingers, glovePanel } from './digits.js'
import * as T from 'three'
import { V, PI, mesh, box, bar, group, batch } from './render.js'

const Y = new V(0, 1, 0)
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
      [0, -0.022, 0, 0.036, 0.03],
      [0, 0.006, 0, 0.031, 0.026],
      [0, 0.025, 0, 0.017, 0.017],
      [0, 0.027, 0, 0.001, 0.001],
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
      : [[0, -0.59, 0, 0.09]]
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
  // Woven wrist fastening and independent molded guards.
  sculpt(
    rig,
    [
      [0, -0.052, 0, 0.034, 0.032],
      [0, -0.05, 0, 0.042, 0.037],
      [0, -0.04, 0, 0.044, 0.038],
      [0, -0.012, 0, 0.045, 0.04],
      [0, -0.003, 0, 0.046, 0.039],
      [0, 0.01, 0, 0.039, 0.034],
      [0, 0.017, 0, 0.027, 0.024],
    ],
    m.band,
    [1, 0, 0],
  )
  for (const y of [-0.045, -0.014]) {
    const line = []
    for (let i = 0; i <= 32; i++)
      line.push([0.0449 * Math.cos((i * PI) / 16), y, 0.0392 * Math.sin((i * PI) / 16)])
    pipe(rig, line, 0.001, m.seam)
  }
  const strap = group(rig, 0, -0.029, 0.037)
  box(strap, 0, 0, 0, 0.066, 0.033, 0.011, m.black, 0.004)
  box(strap, 0, 0, 0.005, 0.058, 0.026, 0.004, m.band, 0.002)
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
  batch(rig)
  const dir = new V(),
    q = new T.Quaternion()
  const elbow = new V(side * 0.255, -0.367, -0.235)
  return (anchor, moving, shoulder) => {
    anchor.getWorldPosition(rig.position)
    // Elbow stays shoulder-side while the hand travels between contact points.
    const dst = side < 0 ? -0.29 : 0.38
    elbow.set(dst + 0.24 * rig.position.x, -0.419 + rig.position.y * 0.21, -0.21 + 0.16 * rig.position.z)
    if (shoulder) {
      if (side > 0) {
        // The forearm follows the far side of the close inspection arc.
        // Swing the cuff outward and behind the silhouette as the wrist rolls.
        const reach = shoulder.reach
        const forward = Math.max(0, 0.08 - anchor.position.z) * reach
        const steep = T.MathUtils.smoothstep(anchor.parent.rotation.x, 0.57, 1.15)
        elbow.x += 0.13 * reach - (0.204 + 0.18 * steep) * shoulder.tuck
        elbow.y += 0.238 * reach + 0.18 * forward - 0.054 * shoulder.tuck
        elbow.z -= 0.2 * reach + 0.85 * forward
      }
      elbow.x += 1.42 * shoulder.x + 0.39 * shoulder.yaw
      elbow.y += 0.78 * shoulder.y + side * 0.23 * shoulder.roll
      elbow.z += shoulder.z + side * 0.17 * shoulder.yaw
    }
    dir.subVectors(rig.position, elbow)
    const length = dir.length()
    rig.quaternion.setFromUnitVectors(Y, dir.normalize())
    rig.quaternion.multiply(q.setFromAxisAngle(Y, side * (0.45 + 0.22 * moving)))
    rig.scale.y = T.MathUtils.clamp(length / 0.55, 0.84, 1.12)
  }
}

function supportingHand(root, m, panel) {
  // Hand-local origin is at the center of its grip. Pinky through index
  // are separately articulated so the hand can open while changing contact.
  const hand = group(root),
    palm = group(hand)
  const wrist = group(hand, -0.076, -0.053, 0.056)
  sculpt(
    palm,
    [
      [-0.082, -0.061, 0.069, 0.018, 0.014],
      [-0.073, -0.05, 0.05, 0.035, 0.031],
      [-0.062, -0.038, 0.019, 0.047, 0.036],
      [-0.06, -0.027, -0.008, 0.048, 0.031],
      [-0.054, -0.022, -0.034, 0.039, 0.026],
      [-0.049, -0.021, -0.055, 0.022, 0.018],
      [-0.048, -0.021, -0.063, 0.002, 0.002],
    ],
    m.glove,
    [1, 0, 0],
  )
  sculpt(
    palm,
    [
      [-0.073, -0.066, 0.043, 0.006, 0.005],
      [-0.061, -0.058, 0.026, 0.029, 0.02],
      [-0.044, -0.055, -0.001, 0.024, 0.045],
      [-0.029, -0.053, -0.006, 0.017, 0.049],
      [-0.024, -0.051, -0.01, 0.006, 0.04],
    ],
    m.seam,
    [0, 1, 0],
  )
  const pad = group(palm, -0.089, -0.025, -0.003)
  pad.rotation.set(0.1, -0.13, 0.29)
  pad.scale.set(0.92, 0.927, 0.997)
  pad.position.x = -0.095
  box(pad, 0, 0, 0, 0.018, 0.061, 0.085, m.band, 0.008)
  box(pad, -0.008, 0, 0, 0.012, 0.054, 0.081, m.glove, 0.006)
  for (let i = 0; i < 4; i++) {
    const z = -0.029 + 0.019 * i
    box(pad, -0.014, -0.003, z, 0.009, 0.033, 0.016, m.seam, 0.004)
    box(pad, -0.018, -0.003, z, 0.006, 0.028, 0.014, m.rubber, 0.002)
    for (let j = -1; j <= 1; j++)
      box(pad, -0.021, -0.003 + j * 0.005, z, 0.0015, 0.0019, 0.009, m.glove, 0.0006).rotation.x = 0.15
  }
  for (let k of [-1, 1]) {
    pipe(
      pad,
      [
        [-0.012, k * 0.022, -0.033],
        [-0.014, k * 0.024, 0],
        [-0.012, k * 0.022, 0.033],
      ],
      0.00053,
      m.stitch,
      true,
    )
    pipe(
      pad,
      [
        [-0.007, k * 0.027, -0.038],
        [-0.009, k * 0.028, 0],
        [-0.007, k * 0.027, 0.038],
      ],
      0.0014,
      m.rubber,
    )
  }
  batch(palm)
  const bend = fingerSet(hand, panel)
  const thumb = group(hand, -0.061, -0.014, 0.018)
  const ridge = (t, a) => {
    const pinches =
      (Math.exp(-((t - 0.61) ** 2) / 0.012) * Math.sin(t * 111) +
        Math.exp(-((t - 0.32) ** 2) / 0.004) * Math.cos(t * 132)) *
      0.033
    return [1 + pinches, 1 + pinches * 0.73]
  }
  sculpt(
    thumb,
    [
      [0, -0.015, 0.012, 0.012, 0.013],
      [0.003, 0.005, 0.002, 0.021, 0.022],
      [0.004, 0.017, -0.011, 0.019, 0.0185],
      [0.005, 0.03, -0.031, 0.0177, 0.0164],
      [0.009, 0.042, -0.05, 0.0156, 0.0154],
      [0.012, 0.047, -0.059, 0.0155, 0.015],
      [0.014, 0.05, -0.067, 0.0141, 0.0142],
      [0.019, 0.053, -0.079, 0.0131, 0.0136],
      [0.024, 0.055, -0.088, 0.012, 0.012],
      [0.03, 0.054, -0.096, 0.009, 0.008],
      [0.032, 0.052, -0.099, 0.005, 0.005],
      [0.033, 0.052, -0.101, 0.0003, 0.0003],
    ],
    [m.pad, m.seam, 6],
    [1, 0, 0],
    5,
    26,
    ridge,
  )
  for (const k of [-1, 1]) {
    const q = [
      [0.004 + k * 0.017, 0.009, -0.001],
      [0.004 + k * 0.017, 0.029, -0.014],
      [0.006 + k * 0.015, 0.04, -0.031],
      [0.01 + k * 0.014, 0.049, -0.049],
      [0.014 + k * 0.013, 0.057, -0.068],
      [0.02 + k * 0.012, 0.06, -0.081],
      [0.026 + k * 0.009, 0.061, -0.092],
    ]
    pipe(thumb, q, 0.00092, m.band)
    pipe(
      thumb,
      q.map(([x, y, z]) => [x, y + 0.00092, z]),
      0.00044,
      m.stitch,
      true,
    )
  }
  for (let j = 0; j < 4; j++)
    pipe(
      thumb,
      [
        [0.001 + j * 0.001, 0.056 + j * 0.002, -0.046 - j * 0.004],
        [0.011 + j * 0.001, 0.058 + j * 0.002, -0.042 - j * 0.004],
        [0.019 + j * 0.001, 0.053 + j * 0.002, -0.044 - j * 0.004],
      ],
      0.00094,
      m.glove,
    )
  batch(thumb)
  function flex(amount, carry, spread) {
    thumb.rotation.set(
      -amount * 0.172 + 0.065 * carry,
      amount * 0.37 + 0.051 * carry,
      0.082 * amount + 0.031 * carry - 0.03 * spread,
    )
    thumb.scale.z = 1 - 0.185 * spread
    thumb.rotation.y -= 0.45 * spread
    bend(amount, carry, spread)
  }
  return { hand, wrist, flex }
}

export function hands(scene, root, m) {
  const panel = glovePanel()
  const left = supportingHand(root, m, panel)
  const right = group(root, 0.03, -0.083, 0.067)
  const wrist = group(root, 0.078, -0.117, 0.12)
  sculpt(
    right,
    [
      [0.052, -0.044, 0.059, 0.017],
      [0.044, -0.029, 0.045, 0.037, 0.029],
      [0.024, -0.014, 0.023, 0.036, 0.043],
      [0.011, 0.003, 0, 0.031, 0.048],
      [0.006, 0.005, -0.024, 0.024, 0.039],
      [0, 0.003, -0.046, 0.005, 0.008],
    ],
    m.glove,
    [1, 0, 0],
  )
  gripFingers(right, panel)
  sculpt(
    right,
    [
      [0, 0.013, 0.017, 0.013],
      [0.018, 0.019, -0.014, 0.012],
      [0.011, 0.023, -0.039, 0.011],
      [-0.014, 0.025, -0.054, 0.009],
      [-0.026, 0.023, -0.054, 0.002],
    ],
    m.seam,
    [0, 1, 0],
  )
  sculpt(
    right,
    [
      [0.005, 0.025, 0.045, 0.016],
      [-0.012, 0.033, 0.035, 0.021],
      [-0.048, 0.034, 0.024, 0.017],
      [-0.062, 0.04, 0.009, 0.0142],
      [-0.067, 0.041, -0.005, 0.0137],
      [-0.067, 0.041, -0.016, 0.0122],
      [-0.062, 0.04, -0.028, 0.008],
      [-0.06, 0.04, -0.03, 0.001],
    ],
    [m.pad, m.seam, 3],
    [0, 1, 0],
  )
  sculpt(
    right,
    [
      [0.026, -0.031, 0.058, 0.019],
      [0.009, -0.015, 0.052, 0.031, 0.032],
      [-0.018, 0.003, 0.045, 0.032, 0.024],
      [-0.045, 0.02, 0.033, 0.024, 0.022],
      [-0.054, 0.027, 0.017, 0.017, 0.015],
      [-0.059, 0.033, 0.007, 0.012],
      [-0.062, 0.036, 0.002, 0.002],
    ],
    m.glove,
    [0, 1, 0],
  )
  pipe(
    right,
    [
      [-0.019, 0.025, 0.048],
      [-0.055, 0.032, 0.038],
      [-0.071, 0.034, 0.012],
      [-0.079, 0.036, -0.008],
    ],
    0.001,
    m.seam,
  )
  pipe(
    right,
    [
      [-0.025, 0.029, 0.049],
      [-0.056, 0.035, 0.04],
      [-0.074, 0.037, 0.014],
      [-0.081, 0.038, -0.009],
    ],
    0.00065,
    m.stitch,
    true,
  )
  box(right, 0.049, 0.004, 0.001, 0.015, 0.073, 0.065, m.seam, 0.007).rotation.x = 0.29
  for (let j = 0; j < 4; j++) {
    box(right, 0.057, -0.023 + j * 0.016, -0.002, 0.011, 0.013, 0.04, m.rubber, 0.004)
    box(right, 0.063, -0.023 + j * 0.016, -0.002, 0.003, 0.006, 0.029, m.glove, 0.001)
  }
  batch(right)
  const followLeft = forearm(scene, -1, m),
    followRight = forearm(scene, 1, m)
  return {
    ...left,
    fit(pose) {
      // Absolute offsets on both transforms avoid accumulating drift when
      // browsing a long sequence of drafts, including archived silhouettes.
      const y = pose?.y ?? -0.083
      const z = pose?.z ?? 0.067
      right.position.set(0.03, y, z)
      right.scale.x = pose?.breadth ?? 1
      wrist.position.set(0.078, y - 0.034, z + 0.053)
    },
    move(motion, shoulder) {
      followLeft(left.wrist, motion, shoulder)
      followRight(wrist, motion, shoulder)
    },
  }
}
