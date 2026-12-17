import * as T from 'three'

const {
  Vector3: V,
  Quaternion: Q,
  MathUtils: { smoothstep, clamp },
} = T
// Stage-local units. Only the display mesh is scaled. The arm, cuff and hand
// stay at character scale and share a single reference frame for both poses.
export const displayScale = 0.78
const vec = ([x, y, z]) => new V(x * 0.001, y * 0.001, z * 0.001)
export const wristPoint = (side) => vec(side > 0 ? [-81, -48, -163] : [-17, -90, 124])
const names = ['Index', 'Middle', 'Ring', 'Little', 'Thumb']
const guideZ = new V(0, 0, 1),
  guideY = new V(0, 1, 0)
const bell = (x, s) => Math.exp(-((x / s) ** 2))

// Loft the glove along a row of cross-sections, keeping width aligned with
// the hand rather than letting the frame twist at each change of curvature.
// The dorsal surface has raised fabric panels and transverse flexion folds.
function gloveGeometry(left) {
  const points = [],
    indices = [],
    uv = [],
    colors = [],
    joints = [],
    weights = [],
    bones = []
  const bone = (name, parent, offset) => {
    const b = new T.Bone()
    b.name = (left ? 'Left' : 'Right') + name
    b.position.copy(offset)
    parent?.add(b)
    bones.push(b)
    return b
  }
  const root = bone('Glove', null, new V())
  const axes = []
  function panel(path, guide, digit = -1, out = 1) {
    const line = new T.CatmullRomCurve3(path.map(vec), false, 'catmullrom', 0.42)
    const width = new T.CatmullRomCurve3(
      path.map((p) => new V(p[3], p[4] ?? p[3], 0)),
      false,
      'catmullrom',
      0.42,
    )
    const n = digit < 0 ? 68 : 72,
      k = 48
    const start = points.length / 3
    const jointsAt = [0, 0.405, 0.722]
    const b = bones.length
    if (digit >= 0) {
      let parent = root,
        last = new V()
      for (const [j, t] of jointsAt.entries()) {
        const p = line.getPointAt(t)
        parent = bone(names[digit] + (j + 1), parent, p.clone().sub(last))
        const axis = guide.clone().multiplyScalar(-out)
        axes.push({ joint: parent, axis, j, digit })
        last = p
      }
    }
    for (let i = 0; i <= n; i++) {
      const f = i / n,
        t = line.getUtoTmapping(f),
        o = line.getPoint(t),
        dir = line.getTangent(t)
      const u = guide.clone().addScaledVector(dir, -guide.dot(dir)).normalize()
      const v = new V().crossVectors(dir, u)
      const r = width.getPoint(t)
      const a = digit < 0 ? 0 : f < 0.405 ? 0 : f < 0.722 ? 1 : 2
      const mix = digit < 0 ? 0 : smoothstep(f, jointsAt[a], jointsAt[a] + 0.103)
      const fold = bell(f - 0.405, 0.066) + bell(f - 0.722, 0.05)
      const shape = digit < 0 ? 1 : 1 + fold * (0.037 + 0.02 * Math.sin(f * 154))
      for (let s = 0; s <= k; s++) {
        const phi = (s / k) * 2 * Math.PI,
          dx = Math.cos(phi),
          dy = Math.sin(phi),
          outer = dy * out
        const top = smoothstep(outer, 0.37, 0.67)
        const pad =
          digit < 0
            ? 0
            : top *
              (smoothstep(f, 0.19, 0.235) * (1 - smoothstep(f, 0.342, 0.37)) +
                smoothstep(f, 0.486, 0.515) * (1 - smoothstep(f, 0.622, 0.66)))
        const ridges = pad * (0.76 + 0.24 * Math.cos(f * 134))
        const edge = Math.abs(outer - 0.3827) < 0.04 && f > 0.13 && f < 0.91
        const band =
          digit < 0
            ? smoothstep(f, 0.426, 0.48) * (1 - smoothstep(f, 0.69, 0.785)) * smoothstep(outer, 0.39, 0.65)
            : 0
        const stitch =
          digit < 0 &&
          outer > 0.38 &&
          f > 0.41 &&
          f < 0.78 &&
          ((edge && i % 3 !== 0) || ((i === 29 || i === 52) && s % 3 !== 1))
        const strips = band * smoothstep(Math.cos(12 * phi), -0.3, 0.55)
        const roll = digit < 0 ? 0.032 * Math.sin(f * 100 + dx * 5) * top * bell(f - 0.32, 0.08) : 0
        const scale = shape * (1 + 0.085 * ridges + (edge ? 0.023 : 0))
        const inset = roll + band * 0.086 + strips * (0.092 + 0.025 * Math.sin(f * 95))
        const nail = digit >= 0 ? top * smoothstep(f, 0.78, 0.813) * (1 - smoothstep(f, 0.929, 0.966)) : 0
        const pos = o
          .clone()
          .addScaledVector(u, dx * 0.001 * r.x * scale)
          .addScaledVector(v, dy * 0.001 * r.y * (scale + inset + 0.049 * nail))
        points.push(pos.x, pos.y, pos.z)
        // The same four atlas panels cover a free hand and a grip. The
        // thumb's dorsal seam lies on the opposite side of its curve.
        const across = out > 0 ? s / k : 1 - s / k
        const uAtlas = digit < 0 ? 1.006 + 1.988 * across : (digit === 4 ? 3 : 0) + 0.005 + across * 0.99
        uv.push(uAtlas / 4, f)
        let light = (0.78 + 0.22 * smoothstep(outer, -0.77, 0.5)) * (1 - 0.10 * pad - 0.08 * ridges)
        if (digit < 0) {
          light *= 0.96 + 0.034 * Math.sin(22 * phi + f * 19)
          light *= 1 - 0.065 * band - 0.08 * strips
          if (stitch) light = 1.15
        } else {
          light *= 1 - 0.12 * fold * (1 + Math.sin(f * 154)) * 0.5
          light *= 1 - 0.18 * nail
          if (edge && Math.cos(f * 162) > 0.15) light = 1.12
          if (pad > 0.76 && Math.sin(f * 134) > 0.65) light = 0.95
        }
        colors.push(light, light, light)
        if (digit < 0) {
          joints.push(0, 0, 0, 0)
          weights.push(1, 0, 0, 0)
        } else {
          joints.push(a ? b + a - 1 : 0, b + a, 0, 0)
          weights.push(1 - mix, mix, 0, 0)
        }
        const p = start + i * (k + 1) + s,
          q = p + k + 1
        if (i < n && s < k) indices.push(p, p + 1, q, q, p + 1, q + 1)
      }
    }
  }
  if (left) {
    panel(
      [
        [-97, -39, -157, 5, 6],
        [-81, -44, -163, 24, 23],
        [-57, -42, -174, 33, 23],
        [-41, -44, -185, 39, 20],
        [-24, -45, -192, 43, 17],
        [-6, -43, -195, 42, 15],
        [6, -41.1, -196, 40, 13],
        [14, -39, -196, 36, 11],
        [20, -36, -197, 26, 7],
        [23, -35, -197, 0.1, 0.1],
      ],
      guideZ,
    )
    for (let i = 0; i < 4; i++) {
      const z = [-226, -205, -184.5, -165][i],
        r = [9.85, 10.1, 9.5, 8.8][i]
      const short = [0.28, 0, 0.53, 1.12][i],
        splay = [-4.9, -0.55, 1.5, 3.6][i]
      panel(
        [
          [-7, -43, z, 5],
          [4, -39.7, z, r],
          [18, -34.7, z, r * 1.02],
          [30, -24.7, z, r],
          [39.45, -13, z + splay * 0.25, r * 0.965],
          [45.52 - i * 0.115, 1, z + splay * 0.41, r * 0.968],
          [44.75 - i * 0.06, 14.8 - short * 5, z + splay * 0.64, r * 0.966],
          [41.35 + short * 2.6, 24.5 - 7 * short, z + splay * 0.8, r * 0.91],
          [34.4 + short * 9.35, 32 - 11.4 * short, z + splay, r * 0.87],
          [27.8 + short * 13, 35.8 - 13 * short, z + splay, r * 0.68],
          [21.7 + short * 15.1, 37.9 - 13.8 * short, z + splay, 0.12],
        ],
        guideZ,
        i,
      )
    }
    panel(
      [
        [-57, -46, -177, 11, 12],
        [-54, -36, -186, 20.5, 18],
        [-52, -26, -193, 19.4, 17],
        [-50.5, -14, -199, 16, 14.6],
        [-49, -2, -203, 13.6, 13.2],
        [-48, 10, -209, 12.1, 11.8],
        [-46.5, 20.7, -217, 10.6, 10.9],
        [-40, 27.6, -226, 9.35, 9.55],
        [-35, 31, -232, 8.15, 8.4],
        [-31, 32.4, -236, 4.4, 4.4],
        [-29, 33, -238, 0.1],
      ],
      guideZ,
      4,
      -1,
    )
  } else {
    panel(
      [
        [-41, -99, 138, 7, 8],
        [-19, -87, 124, 26, 23],
        [12, -76, 104, 33, 19],
        [28, -78, 89, 38, 16.7],
        [33, -78, 72, 39, 15.4],
        [32, -76, 52, 38, 14.5],
        [32, -75, 38, 33, 12],
        [30, -74, 31, 24, 8],
        [27, -73, 27, 0.1, 0.1],
      ],
      guideY,
    )
    panel(
      [
        [33, -50, 62, 6],
        [36, -47, 48, 10.2],
        [35, -40, 32, 10.4],
        [36, -35, 13, 10],
        [36.7, -29, -5, 9.9],
        [36.4, -26, -21, 9.2],
        [39.3, -25, -34, 8.5],
        [39, -24, -40, 5],
        [38, -24, -44, 0.1],
      ],
      guideY,
      0,
    )
    for (let i = 0; i < 3; i++) {
      const h = -66.5 - i * 19.4,
        z = 21 + i * 6.69,
        r = 9.75 - i * 0.52
      panel(
        [
          [32, h, z + 38, 6],
          [28, h, z + 21, r],
          [26.5, h, z + 10, r],
          [21.5, h, z + 2, r],
          [12, h, z - 1, r],
          [-5, h, z - 1, r],
          [-17, h, z + 0.3, r * 0.93],
          [-24.6, h, z + 7, r * 0.92],
          [-25, h, z + 17, r * 0.8],
          [-25, h, z + 24, 0.1],
        ],
        guideY,
        i + 1,
      )
    }
    panel(
      [
        [3, -72, 106, 12, 10],
        [-9, -65, 97, 20, 17],
        [-21, -56, 87, 18, 15.6],
        [-29, -50, 75, 14.8, 13.4],
        [-31.7, -47.5, 62, 12.8, 12.1],
        [-32, -46, 49, 12, 11.55],
        [-31.7, -44, 36, 10.15, 10.5],
        [-31, -42.5, 25, 9.3, 9.5],
        [-30.5, -42, 18, 7.05, 7.2],
        [-30, -42, 14, 2.95, 3.0],
        [-30, -42, 12, 0.1],
      ],
      guideY,
      4,
      -1,
    )
  }
  const g = new T.BufferGeometry()
  g.setIndex(indices)
  for (const [key, buffer, n] of [
    ['position', points, 3],
    ['uv', uv, 2],
    ['color', colors, 3],
    ['skinWeight', weights, 4],
  ]) {
    g.setAttribute(key, new T.Float32BufferAttribute(buffer, n))
  }
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4))
  g.computeVertexNormals()
  return { g, root, bones, axes }
}

// Local palm rotation follows the solved wrist, without twisting the sleeve.
// The glove root is on the character hierarchy. It isn't a child of the prop.
export function attachGlove(hand, side, fabric) {
  const { g, root, bones, axes } = gloveGeometry(side > 0)
  const m = fabric.clone()
  m.vertexColors = true
  const glove = new T.SkinnedMesh(g, m)
  glove.name = side > 0 ? 'LeftGloveMesh' : 'RightGloveMesh'
  glove.frustumCulled = false
  glove.castShadow = glove.receiveShadow = true
  glove.add(root)
  glove.updateMatrixWorld(true)
  glove.bind(new T.Skeleton(bones))
  const socket = new T.Bone()
  socket.name = side > 0 ? 'LeftPalm' : 'RightPalm'
  hand.add(socket)
  // Imported armatures can use a centimetre-scale parent transform.
  socket.scale.set(1, 1, 1).divide(hand.getWorldScale(new V()))
  socket.add(glove)
  glove.position.copy(wristPoint(side)).negate()
  const rot = new Q()
  return (prop, relax) => {
    socket.quaternion.copy(hand.getWorldQuaternion(rot).invert()).multiply(prop.getWorldQuaternion(rot))
    const motion = clamp(relax, 0, 1)
    for (const { joint, axis, j, digit } of axes) {
      const angle = [0.004, 0.011, 0.02][j] * [0.43, 0.25, 0.7, 1, 0.48][digit]
      joint.quaternion.setFromAxisAngle(axis, angle * motion)
    }
  }
}
