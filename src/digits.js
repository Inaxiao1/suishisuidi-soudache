import * as T from 'three'
import { V, mat, mesh, canvasTex, randomSequence, PI } from './render.js'

// A single wrap with a suede back, dark contact patch, bound seams and
// stitching. UVs follow the finger rings, including when the joints flex.
export function glovePanel() {
  const rand = randomSequence(7171)
  const atlas = canvasTex(512, 896, (c, w, h) => {
    c.fillStyle = '#79684e'
    c.fillRect(0, 0, w, h)
    for (let j = 0; j < h; j += 4)
      for (let i = 0; i < w; i += 4) {
        c.fillStyle = rand() > 0.5 ? '#d6c59e48' : '#211e1740'
        c.fillRect(i, j, (i + j) % 8 ? 5 : 2, (i + j) % 8 ? 2 : 5)
      }
    const line = (color, size, dash = []) => {
      c.strokeStyle = color
      c.lineWidth = size
      c.setLineDash(dash)
      c.stroke()
    }
    const seam = () => {
      line('#29271f', 11)
      line('#a28e6a', 5)
      line('#3a352d', 3, [8, 6])
    }
    c.beginPath()
    c.moveTo(-10, 196)
    c.bezierCurveTo(95, 250, 145, 142, 229, 239)
    c.bezierCurveTo(280, 286, 290, 489, 263, 650)
    c.lineTo(248, h + 6)
    c.lineTo(w + 5, h + 6)
    c.lineTo(w + 5, -5)
    c.lineTo(-10, -5)
    c.fillStyle = '#393633'
    c.fill()
    seam()
    for (let k = 0; k < 2; k++) {
      const y = k ? 427 : 652
      c.beginPath()
      c.roundRect(37, y - 79, 181, 138, 39)
      c.fillStyle = '#473e31'
      c.fill()
      line('#a6936e', 4, [7, 5])
      c.beginPath()
      c.roundRect(50, y - 66, 155, 112, 29)
      c.fillStyle = '#282923'
      c.fill()
      for (let r = -1; r <= 1; r++) {
        c.beginPath()
        c.moveTo(75, y + r * 26 - 12)
        c.quadraticCurveTo(127, y + r * 26 - 1, 179, y + r * 26 - 12)
        line('#615e4d', 10)
      }
    }
    for (const x of [5, 489]) {
      c.beginPath()
      c.moveTo(x, 0)
      c.lineTo(x, 933)
      line('#29261f', 7)
      line('#aa9a77', 3, [11, 7])
    }
    for (let y = 7; y < h; y += 12)
      for (let x = 302 + (y % 24 < 12 ? 0 : 5); x < 464; x += 12) {
        c.fillStyle = '#b9b2a235'
        c.fillRect(x, y, 5, 5)
        c.fillStyle = '#0f1012aa'
        c.fillRect(x, y + 5, 5, 3)
      }
    const pix = c.getImageData(0, 0, w, h)
    for (let i = 0; i < pix.data.length; i += 4) {
      const n = (rand() - 0.5) * 23
      for (let j = 0; j < 3; j++) pix.data[i + j] += n
    }
    c.putImageData(pix, 0, 0)
  })
  return mat(0xffffff, 0.025, 0.86, { map: atlas, bumpMap: atlas, bumpScale: 0.00014, vertexColors: true })
}
const rings = 64,
  sides = 28
const gauss = (x, w) => Math.exp(-((x * x) / (w * w)))
// Parallel cross sections normal to a curved centreline. The palmar side
// flattens toward the tip, and cloth gathers beside each joint.
function surface(path, radius) {
  const spline = new T.CatmullRomCurve3(
    path.map(([x, y, z = 0]) => new V(x, y, z).multiplyScalar(0.001)),
    false,
    'catmullrom',
    0.43,
  )
  const pos = [],
    idx = [],
    uv = [],
    col = []
  const u = new V(0, 0, 1)
  for (let row = 0; row <= rings; row++) {
    const t = row / rings,
      center = spline.getPoint(t),
      along = spline.getTangent(t)
    u.addScaledVector(along, -along.dot(u)).normalize()
    const v = new V().crossVectors(along, u)
    const joint = gauss(t - 0.386, 0.072) + 0.76 * gauss(t - 0.682, 0.055)
    const folds =
      0.035 * gauss(t - 0.38, 0.091) * Math.sin(t * 127) + 0.024 * gauss(t - 0.68, 0.085) * Math.cos(146 * t)
    const tip = Math.sqrt(Math.max(0.00025, 1 - Math.max(0, (t - 0.891) / 0.109) ** 2))
    const r = radius * tip * (1.086 - 0.2 * t + 0.096 * joint + folds + 0.058 * gauss(t - 0.83, 0.083))
    for (let i = 0; i <= sides; i++) {
      const angle = (2 * PI * i) / sides,
        s = Math.sin(angle),
        c = Math.cos(angle)
      const seam = gauss(s, 0.14) * 0.052
      const pad = (0.047 + 0.076 * joint) * Math.max(0, s)
      const face = s < 0 ? 0.9 + 0.046 * Math.cos(angle * 2) : 1
      const p = center
        .clone()
        .addScaledVector(u, c * r * (0.957 + seam))
        .addScaledVector(v, s * r * (face + pad + seam))
      pos.push(p.x, p.y, p.z)
      uv.push(i / sides, t)
      const ao = 0.71 + 0.29 * Math.abs(s) - 0.095 * joint + 0.056 * folds
      col.push(ao, ao, ao)
      if (!i || !row) continue
      const k = row * (sides + 1) + i
      idx.push(k - sides - 2, k - sides - 1, k, k - sides - 2, k, k - 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setIndex(idx)
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  const ns = g.attributes.normal
  for (let r = 0; r <= rings; r++) {
    const i = r * (sides + 1)
    const n = new V()
      .fromBufferAttribute(ns, i)
      .add(new V().fromBufferAttribute(ns, i + sides))
      .normalize()
    ns.setXYZ(i, n.x, n.y, n.z)
    ns.setXYZ(i + sides, n.x, n.y, n.z)
  }
  return g
}
export function fingerSet(hand, material) {
  const flexors = []
  for (let i = 0; i < 4; i++) {
    const width = [0.0096, 0.0107, 0.0111, 0.0105][i]
    const length = [0.745, 0.925, 1, 0.92][i],
      splay = (1.5 - i) * 9.2
    const closed = [
      [0, 0],
      [23, -5],
      [50, -4],
      [77, 0],
      [92, 9],
      [96, 24],
      [96, 41 * length],
      [93, 56 * length],
      [90, 63 * length],
    ]
    const curved = [
      [0, 0],
      [23, -6],
      [49, -7],
      [74, -6],
      [91, 1],
      [102, 13],
      [109, 26],
      [112, 39],
      [112, 46],
    ]
    const open = [
      [0, 0],
      [21, -6],
      [45, -12],
      [67, -16],
      [87, -17],
      [105, -16],
      [120, -12],
      [132, -7],
      [138, -3],
    ]
    const paths = [closed, curved, open].map((p, k) =>
      surface(
        p.map(([x, y], n) => [
          x * (1 - (1 - length) * (k ? 0.83 : 0.092)),
          y + (k ? (2 - i) * n * 0.69 : 0),
          (n / 8) ** 1.5 * (k === 2 ? splay : k ? splay * 0.45 : (i - 1.5) * 0.92),
        ]),
        width,
      ),
    )
    const g = paths[0]
    for (const key of ['position', 'normal'])
      g.morphAttributes[key] = [paths[1].attributes[key], paths[2].attributes[key]]
    const f = mesh(hand, g, material, -0.056, -0.049 + (i === 0 ? 0.004 : 0), 0.0315 - i * 0.0221)
    flexors.push(f)
  }
  return (amount, carry, spread) => {
    for (const [i, f] of flexors.entries()) {
      // The little finger trails on opening. A relaxed finger retains a slight curl.
      const u = T.MathUtils.clamp(amount * (0.74 + i * 0.101) + 0.04 * spread, 0, 1)
      f.rotation.z = -u * (0.13 + (3 - i) * 0.047) + carry * 0.019
      f.rotation.y = (i - 1.5) * (0.007 + 0.022 * u)
      f.morphTargetInfluences[0] = 2 * u * (1 - u)
      f.morphTargetInfluences[1] = u * u
    }
  }
}
export function gripFingers(right, material) {
  for (let i = 0; i < 3; i++) {
    const l = [1, 0.956, 0.813][i]
    const shape = surface(
      [
        [0, 0],
        [23, 3],
        [40, 25],
        [44, 49],
        [40, 70],
        [32, 80],
        [20, 83],
        [8 * l, 82],
        [6 - 11 * l, 78],
      ],
      [0.01112, 0.01094, 0.01017][i],
    )
    shape.rotateY(PI / 2)
    shape.rotateZ(PI / 2)
    const f = mesh(right, shape, material, 0.019, -0.006 - i * 0.02065, 0.008 + 0.003 * i)
    f.rotation.z = -0.011 * i
    f.rotation.x = 0.012 - i * 0.009
    f.scale.y = i === 2 ? 0.96 : 1
    f.scale.z = 0.94 + 0.04 * l
  }
}
