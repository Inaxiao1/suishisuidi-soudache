// Offline illustration tools. A drawing is in page coordinates, left to right,
// positive Y down. All output is a normalized, nonfunctional display surface.
// No animation points, rules, or external reference images are used here.
import * as T from 'three'
import { pigmentNames } from '../../src/galleryArchive.js'
import assert from 'node:assert/strict'

const TAU = 2 * Math.PI
const { Vector2: P } = T
export const ink = Object.freeze({
  black: 'Black',
  rubber: 'Black2',
  dark: 'DarkMetal',
  steel: 'Metal',
  silver: 'LightMetal',
  base: 'MainLight',
  shade: 'MainDark',
  tint: 'Main',
  bark: 'Wood',
  oak: 'DarkWood',
  glass: 'Glass',
  dust: 'Grey',
  olive: 'Green',
})
const fallback = [0, 0]
export function rect(x, y, w, h, r = 0, shear = 0) {
  return [
    [x, y, r],
    [x + w, y, r],
    [x + w + shear, y + h, r],
    [x + shear, y + h, r],
  ]
}
export function ellipse(x, y, rx, ry, n = 16) {
  return Array.from({ length: n }, (_, i) => [
    x + rx * Math.cos((i * TAU) / n),
    y + ry * Math.sin((i * TAU) / n),
    0,
  ])
}
function path(points, r = 0, hole = false) {
  const out = []
  for (let i = 0; i < points.length; i++) {
    const [x, y, round = r] = points[i]
    if (round > 0) {
      const a = points[(i + points.length - 1) % points.length],
        b = points[(i + 1) % points.length]
      const da = Math.hypot(x - a[0], y - a[1]),
        db = Math.hypot(x - b[0], y - b[1])
      const cut = Math.min(round, Math.min(da, db) * 0.478)
      if (cut > 0.12) {
        const segments = round > 26 ? 6 : round > 10 ? 4 : round > 4 ? 3 : 2
        for (let s = 0; s <= segments; s++) {
          const t = s / segments,
            f = ((1 - t) ** 2 * cut) / da,
            g = (t * t * cut) / db
          out.push(new P(x + f * (a[0] - x) + g * (b[0] - x), -y - f * (a[1] - y) - g * (b[1] - y)))
        }
        continue
      }
    }
    out.push(new P(x, -y))
  }
  if (T.ShapeUtils.area(out) > 0 === hole) out.reverse()
  return out
}
// Intersect the two neighbouring inset lines. The limit stops sharp concave
// corners from producing spikes. Rounded corners are sampled in drawing space.
function inset(points, amount) {
  if (!amount) return points
  return points.map((v, i) => {
    const a = points[(i + points.length - 1) % points.length]
    const b = points[(i + 1) % points.length]
    const prev = v.clone().sub(a).normalize(),
      next = b.clone().sub(v).normalize()
    const divisor = Math.max(0.48, 1 + prev.dot(next))
    const along = new P(-prev.y - next.y, prev.x + next.x).multiplyScalar(amount / divisor)
    if (along.length() > amount * 1.6) along.setLength(amount * 1.6)
    return along.add(v)
  })
}
function strips(data, first, second, n, flip = false) {
  const faces = data.indices
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const a = first + i,
      b = first + j,
      c = second + j,
      d = second + i
    if (!flip) faces.push(a, b, c, a, c, d)
    else faces.push(a, c, b, a, d, c)
  }
}
export class Relief {
  constructor(id) {
    this.id = id
    this.stretch = [1, 1, 1]
    this.region = 0
    this.layers = new Map()
    this.mark = [440, -2, 110, 28]
  }
  label(x, y, w, h) {
    this.mark = [x, y, w, h]
  }
  // Secondary art layers follow existing animation groups. The shapes remain
  // complete in the gallery and need no runtime guesses from their outlines.
  paint(region, draw) {
    const prev = this.region
    this.region = region
    try {
      draw()
    } finally {
      this.region = prev
    }
  }
  portrait(draw) {
    this.paint(2, draw)
  }
  ribbon(draw) {
    this.paint(1, draw)
  }
  palette(name) {
    const key = name + '/' + this.region
    if (!this.layers.has(key)) {
      assert.ok(pigmentNames.includes(name), String(name))
      this.layers.set(key, { name, region: this.region, positions: [], indices: [] })
    }
    return this.layers.get(key)
  }
  // A panel is a bevelled extrusion with artist-drawn negative space. Both
  // visible faces and the hole walls have geometry so it can turn freely.
  panel(name, points, depth, b = 1.6, r = 1, holes = [], z = 0) {
    const data = this.palette(name)
    // Small hard-surface corners get a short planar facet. The wrist-side
    // curves and the explicitly drawn openings keep their original radii.
    const hard = this.id !== 1 && !/Wood|Black/.test(name)
    if (hard) {
      if (b > 1.1) b = Math.min(3.4, 0.75 * b)
      if (r > 1.2 && r <= 10) r *= 0.64
    }
    const loops = [path(points, r), ...holes.map((h) => path(h, 0, true))]
    const n = loops.reduce((t, p) => t + p.length, 0)
    const w = depth * 0.5
    b = Math.min(w * 0.84, Math.max(0, b))
    const round = b >= 4
    const planes = !b
      ? [
          [0, -w],
          [0, w],
        ]
      : round
        ? [
            [b, -w],
            [b * 0.29, -w + 0.29 * b],
            [0, -w + b],
            [0, w - b],
            [b * 0.29, w - 0.29 * b],
            [b, w],
          ]
        : [
            [b, -w],
            [0, -w + b],
            [0, w - b],
            [b, w],
          ]
    const start = data.positions.length / 3
    const end = start + (planes.length - 1) * n
    const caps = loops.map((l) => inset(l, b))
    let previous
    for (const [shift, d] of planes) {
      const current = data.positions.length / 3
      const contour = shift === b ? caps : shift ? loops.map((l) => inset(l, shift)) : loops
      let offset = 0
      for (const ring of contour) {
        for (const v of ring) data.positions.push(v.x, v.y, z + d)
        if (previous !== undefined) strips(data, previous + offset, current + offset, ring.length)
        offset += ring.length
      }
      previous = current
    }
    const faces = T.ShapeUtils.triangulateShape(caps[0], caps.slice(1))
    for (const [a, c, d] of faces)
      data.indices.push(end + a, end + c, end + d, start + d, start + c, start + a)
  }
  // Symmetrical surface inlays. Their edge sits inside the host surface.
  relief(name, poly, plane, thick = 1.5, round = 0, bevel = 0.36, holes = [], sides = [-1, 1]) {
    for (const sign of sides)
      this.panel(name, poly, thick, bevel, round, holes, sign * (plane + thick * 0.37))
  }
  box(name, x, y, w, h, depth, r = 2, b = 1.1, z = 0) {
    this.panel(name, rect(x, y, w, h, r), depth, b, 0, [], z)
  }
  inset(name, x, y, w, h, plane, r = 1.5, thick = 1.45, shear = 0, sides) {
    this.relief(name, rect(x, y, w, h, r, shear), plane, thick, 0, Math.min(0.53, thick * 0.24), [], sides)
  }
  // Smooth solids of revolution with a solid end cap and no internal geometry.
  sweep(name, cy, keys, n = 14, ratio = 1, cz = 0, phase = 0) {
    const data = this.palette(name)
    let last
    const base = data.positions.length / 3
    for (const [x, r, y = cy] of keys) {
      const current = data.positions.length / 3
      for (let j = 0; j < n; j++) {
        const a = (TAU * (j + phase)) / n
        data.positions.push(x, -y + r * Math.cos(a), cz + r * ratio * Math.sin(a))
      }
      if (last !== undefined) strips(data, last, current, n)
      last = current
    }
    for (let i = 1; i < n - 1; i++)
      data.indices.push(base, base + i + 1, base + i, last, last + i, last + i + 1)
  }
  bead(name, x, y, length, r, n = 14, b = 1, wide = 1, z = 0) {
    this.sweep(
      name,
      y,
      [
        [x, r - b],
        [x + b, r],
        [x + length - b, r],
        [x + length, r - b],
      ],
      n,
      wide,
      z,
    )
  }
  // Relief medallions have two values with an irregular sheen. Flat painted
  // details are left to the surface shader to avoid tiny free-standing meshes.
  dot(x, y, plane, r = 5, light = 'Metal', sides = [-1, 1]) {
    this.relief('MainDark', ellipse(x, y, r, r, 10), plane, 1.15, 0, 0, [], sides)
    this.relief(light, ellipse(x, y, 0.71 * r, 0.71 * r, 8), plane + 0.84, 1.02, 0, 0.28, [], sides)
    if (r >= 4.8)
      this.relief('MainDark', ellipse(x, y, 0.31 * r, 0.31 * r, 6), plane + 1.64, 0.72, 0, 0, [], sides)
  }
  lines(name, x, y, n, step, w, h, plane, shear = 0, spacingY = 0, relief = 1.22, round = 0) {
    for (let i = 0; i < n; i++)
      this.relief(name, rect(x + i * step, y + i * spacingY, w, h, round, shear), plane, relief, 0, 0)
  }
  // Oblique rows need different thickness at either end. A front elevation
  // and two radius profiles determine this continuous, rounded envelope.
  loft(name, knots, segments = 16, exponent = 0.56) {
    const data = this.palette(name)
    let previous
    const start = data.positions.length / 3
    const power = (v) => Math.sign(v) * Math.pow(Math.abs(v), exponent)
    for (const [x, top, bottom, width, lean = 0] of knots) {
      const mid = (bottom + top) * 0.5
      const current = data.positions.length / 3
      for (let j = 0; j < segments; j++) {
        const a = (TAU * (j + 0.5)) / segments,
          y = power(Math.cos(a)),
          z = power(Math.sin(a))
        data.positions.push(x + lean * y, -mid + y * (bottom - top) * 0.5, z * width)
      }
      if (previous !== undefined) strips(data, previous, current, segments)
      previous = current
    }
    for (let i = 1; i < segments - 1; i++)
      data.indices.push(start, start + i + 1, start + i, previous, previous + i, previous + i + 1)
  }
  // Pack static drawing surfaces by palette, not by motif. Draw count remains
  // bounded when the same design is shown several times in a room.
  export() {
    const pieces = []
    const bounds = new T.Box3()
    for (const data of this.layers.values()) {
      const { name, region } = data
      assert.ok(data.positions.every(Number.isFinite), 'Non-finite artwork ' + this.id)
      assert.ok(data.indices.length < 65536, 'Split dense pigment ' + name + ' ' + data.indices.length)
      const geometry = new T.BufferGeometry()
      geometry.setAttribute('position', new T.Float32BufferAttribute(data.positions, 3))
      geometry.setIndex(data.indices)
      geometry.scale(...this.stretch)
      geometry.computeVertexNormals()
      geometry.computeBoundingBox()
      bounds.union(geometry.boundingBox)
      pieces.push({ geometry, region, pigment: pigmentNames.indexOf(name) })
    }
    // Asymmetric controls must not move the bore off the view axis.
    if (this.id === 0 || this.id === 1) {
      const half = Math.max(-bounds.min.z, bounds.max.z)
      bounds.min.z = -half
      bounds.max.z = half
    }
    const size = bounds.getSize(new T.Vector3())
    const [a, b, s, t] = this.mark || fallback
    const sy = this.stretch[1]
    const stamp = [
      (a - bounds.min.x) / size.x,
      (-b * sy - bounds.min.y) / size.y,
      s / size.x,
      (t * sy) / size.y,
    ]
    const baseline = -bounds.min.y / size.y
    for (const { geometry: g } of pieces) {
      g.translate(-bounds.min.x, -bounds.min.y, -bounds.min.z)
      g.scale(1 / size.x, 1 / size.x, 1 / size.x)
    }
    return { size, meshes: pieces, registration: [baseline, ...stamp].map((x) => Number(x.toFixed(5))) }
  }
}
