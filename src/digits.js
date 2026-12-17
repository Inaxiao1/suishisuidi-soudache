import * as T from 'three'
import { createHandRig, digits } from './handRig.js'
import { PI } from './render.js'

const { smoothstep } = T.MathUtils
const bell = (x, w) => Math.exp(-((x / w) ** 2))
const index = (b) => b.userData.index
const rounded = (x, power) => Math.sign(x) * Math.abs(x) ** power
let gloveGeometry

// All four instances share a bind mesh. The two forearms and the two free
// hands have independent skeletons, including independent thumb opposition.
export function handSurface(rig) {
  if (gloveGeometry) return gloveGeometry
  const pos = [],
    uv = [],
    faces = [],
    colors = [],
    weights = [],
    indices = []
  const seams = []
  function vertex(x, y, z, u, v, shade, a, b = a, w = 0, other = a, blend = 0) {
    pos.push(0.001 * x, 0.001 * y, 0.001 * z)
    uv.push(u, v)
    colors.push(shade, shade, shade)
    indices.push(index(a), index(b), index(other), 0)
    weights.push(1 - w, w * (1 - blend), w * blend, 0)
  }
  function loft(rows, sides, section) {
    for (let row = 0; row <= rows; row++) {
      const start = pos.length / 3
      seams.push([start, start + sides])
      for (let side = 0; side <= sides; side++) {
        const j = start + side
        const angle = (2 * PI * side) / sides
        section(row / rows, side / sides, Math.cos(angle), Math.sin(angle))
        if (row && side) faces.push(j - sides - 2, j - sides - 1, j, j - sides - 2, j, j - 1)
      }
    }
  }

  // The two margins of the hand sit forward of the centre of the palm.
  // Let the hypothenar pad follow both outer metacarpals as it cups.
  loft(62, 72, (t, u, c, s) => {
    const flare = smoothstep(t, 0.04, 0.61)
    const edge = smoothstep(t, 0.81, 1)
    const end = Math.sqrt(Math.max(0.0001, 1 - edge ** 4))
    const z = rounded(c, 0.77) * (32 + 11.5 * flare) * end
    const x = -9 + t * (114 - (0.0065 * z * z + 0.16 * z) * flare)
    const ridge = (1 - smoothstep(t, 0.61, 0.78)) * smoothstep(t, 0.44, 0.51)
    const roll = bell(t - 0.31, 0.093) * Math.sin(123 * t + 1.6 * c) * 0.92
    const mound = bell(z + 24, 15) * bell(t - 0.41, 0.28) * 8 + bell(z - 24, 18) * 6 * bell(t - 0.53, 0.34)
    const pad =
      (2.7 + 1.1 * Math.cos(0.29 * z)) * ridge + 1.85 * bell(t - 0.806, 0.08) * (1 - Math.cos(0.284 * z))
    const depth = 23.7 - 9.1 * flare + 1.3 * bell(t - 0.72, 0.12)
    const y = 1 - 3 * flare + 0.0034 * z * z - rounded(s, 0.75) * (depth + (s > 0 ? pad : mound) + roll) * end
    // Sculpt the thumb web from the palm itself. The two margins have
    // disjoint weights and taper to the wrist before the index knuckle.
    const radial = smoothstep(-z, 12, 36) * smoothstep(x, -9, 19) * (1 - smoothstep(x, 22, 67))
    const crest = smoothstep(y, -21, 5) * (1 - smoothstep(y, 5, 29))
    const cup = smoothstep(x, 15, 84)
    const mix = smoothstep(z, 10, 33)
    const shade = 0.72 + 0.28 * Math.abs(s) - 0.15 * edge - 0.13 * bell(t - 0.12, 0.11)
    vertex(
      x,
      y,
      z,
      (1.006 + 1.988 * u) / 4,
      t,
      shade,
      rig.wrist,
      radial ? rig.web.joint : rig.ring,
      radial + cup * smoothstep(z, -6, 18),
      radial ? rig.web.pad : rig.little,
      radial ? crest : mix,
    )
  })

  for (let i = 0; i < digits.length; i++) {
    const {
      base: [x, y, z],
      lengths,
      radius,
    } = digits[i]
    const { links } = rig.chains[i]
    const thumb = i === 4
    const centres = [0, lengths[0], lengths[0] + lengths[1]]
    const length = centres[2] + lengths[2]
    const start = thumb ? -8 : -12
    loft(76, 28, (t, u, c, s) => {
      const d = start + (length - start) * t
      const j = d < centres[1] / 2 ? 0 : d < (centres[1] + centres[2]) / 2 ? 1 : 2
      const { joint, pad } = links[j]
      const f = d - centres[j]
      const fold = bell(f, 5.6)
      const wrinkle = (thumb && j === 2 ? 0.024 : 0.04) * Math.sin(1.31 * f + 0.6 * c) * fold
      // Keep the first metacarpal continuous with the padded thumb web.
      // Taper before the IP joint so the fingertip still seats independently.
      const root = bell(d - 8, 22)
      const web = thumb ? bell(d - 24, 24) * (1 - smoothstep(d, 36, 61)) : 0
      // Narrow the thumb from just before the IP joint to the nail. Keep
      // the pad on the palm side instead of swelling the whole section.
      const remaining = length - d
      const nail = thumb ? 1 - smoothstep(remaining, 11, 40) : 0
      const section = T.MathUtils.lerp(radius, digits[0].radius * 1.07, nail)
      const tip = Math.sqrt(Math.max(0.000025, 1 - Math.max(0, 1 - remaining / section) ** 2))
      const padDepth = bell(remaining - 14, 6) * 0.067 * (1 - 0.34 * nail)
      const r = section * tip * (0.998 - 0.136 * t + 0.087 * fold + wrinkle + padDepth)
      const width = (0.963 + 0.035 * bell(s, 0.15) + (thumb ? 0.42 : 0) * root) * r
      const depth =
        (s > 0 ? 1.07 + 0.081 * fold - 0.09 * nail : 0.91 + 0.218 * nail) +
        (thumb ? 0.375 : 0.05) * root +
        0.27 * web * Math.max(0, s)
      const shade = 0.7 + 0.3 * Math.abs(s) - 0.095 * fold - 0.13 * root
      const falloff = smoothstep(Math.abs(f), 0, j === 0 ? 13 : 9.2)
      vertex(
        x + d,
        y - rounded(s, 0.91) * r * depth,
        z + rounded(c, 0.93) * width,
        ((thumb ? 3 : 0) + 0.005 + u * 0.99) / 4,
        t,
        shade,
        pad,
        f < 0 ? joint.parent : joint,
        falloff,
      )
      // Split only the first metacarpal's share between its two flanks.
      // Keep the knuckle support, distal joints and nail at their original size.
      if (thumb && d > 0 && d < centres[1]) {
        const base = smoothstep(d, 2, 26)
        const w = base * falloff * smoothstep(c, -1, 0.1)
        const k = weights.length - 4
        weights[k + 1] -= w
        indices[k + 2] = index(rig.web.inner)
        indices[k + 3] = index(rig.web.outer)
        weights[k + 2] = w * smoothstep(s, -1, 1)
        weights[k + 3] = w - weights[k + 2]
      }
    })
  }
  const geo = new T.BufferGeometry()
  geo.setIndex(faces)
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(indices, 4))
  geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
  geo.computeVertexNormals()
  const n = geo.attributes.normal,
    v = new T.Vector3(),
    w = new T.Vector3()
  for (const [a, b] of seams) {
    v.fromBufferAttribute(n, a).add(w.fromBufferAttribute(n, b)).normalize()
    n.setXYZ(a, v.x, v.y, v.z)
    n.setXYZ(b, v.x, v.y, v.z)
  }
  gloveGeometry = geo
  return geo
}

export function gloveSkin(parent, panel) {
  const rig = createHandRig()
  const surface = new T.SkinnedMesh(handSurface(rig), panel)
  surface.name = 'Glove'
  surface.castShadow = surface.receiveShadow = true
  surface.frustumCulled = false
  surface.add(rig.wrist)
  surface.bind(rig.skeleton)
  parent.add(surface)
  return { wrist: rig.wrist, flex: rig.pose, surface }
}
