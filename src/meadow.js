import * as T from 'three'
import { randomSequence } from './render.js'
import { inPort } from './coast.js'
import { inDrive } from './approaches.js'
import { isApproach } from './passes.js'
import { elevation, channels, channelAt, onBranchDeck, roadDistance, sites, services, inside } from './valley.js'

// One clump contains curved stems, darker roots and sun-bleached seed heads.
// Wind is evaluated in world space, so adjacent patches sway in phase.
function clump(rand, kind) {
  const positions = [],
    colors = [],
    indices = []
  const bloom = kind === 2,
    grass = kind === 0
  const triangle = (p, q, r, a, b, c) => {
    const i = positions.length / 3
    positions.push(...p, ...q, ...r)
    colors.push(...a, ...b, ...c)
    indices.push(i, i + 1, i + 2)
  }
  const stems = bloom ? 44 : grass ? 68 : 39
  let compactCount, minimalCount
  for (let i = 0; i < stems; i++) {
    if (i === Math.ceil(stems / 8)) minimalCount = indices.length
    if (i === Math.ceil(stems / 3)) compactCount = indices.length
    const a = rand() * Math.PI * 2,
      s = Math.sin(a),
      c = Math.cos(a),
      radius = Math.sqrt(rand()) * (grass ? 0.56 : 0.4)
    const x = s * radius,
      z = c * radius,
      h = 0.37 + rand() * 0.67
    const k = 0.11 + rand() * (grass ? 0.37 : 0.29),
      w = (grass ? 0.009 : 0.019) * (0.61 + rand()),
      twist = rand() * 1.85
    const tip = [x + s * k, h, z + c * k]
    const left = [x + w * c, 0, z - w * s],
      right = [x - w * c, 0, z + w * s]
    const side = (t) => [
      x + s * k * 0.31 + t * w * Math.cos(a + twist),
      h * 0.58,
      z + c * k * 0.31 - t * w * Math.sin(a + twist),
    ]
    const L = side(1),
      R = side(-1)
    const tint = rand()
    const start = [0.056, 0.072, 0.017],
      mid = grass
        ? [0.24 + 0.19 * tint, 0.265 + 0.16 * tint, 0.094 + 0.08 * tint]
        : [0.085 + 0.09 * tint, 0.226 + 0.14 * tint, 0.074]
    const end = grass ? [0.47 + tint * 0.28, 0.48 + tint * 0.16, 0.21 + tint * 0.15] : [0.26, 0.43, 0.17]
    triangle(left, right, R, start, start, mid)
    triangle(left, R, L, start, mid, mid)
    triangle(L, R, tip, mid, mid, end)
    if (bloom) {
      for (let j = 0; j < 6; j++) {
        const q = (j * Math.PI) / 3 + twist,
          r = 0.031 + 0.037 * rand()
        const edge = (t) => [
          tip[0] + r * Math.cos(q + t),
          h + r * (0.27 + 0.38 * Math.sin(q)),
          tip[2] + r * Math.sin(q + t),
        ]
        const pink = [0.76, 0.165 + 0.24 * tint, 0.22 + 0.16 * tint]
        const mid = [tip[0] + 0.63 * r * Math.cos(q), h + r * 0.083, tip[2] + 0.63 * r * Math.sin(q)]
        const l = edge(-0.384),
          m = edge(0),
          u = edge(0.384)
        m[1] += 0.114 * r
        triangle(tip, l, mid, [0.83, 0.51, 0.073], pink, [0.78, 0.115, 0.29])
        triangle(mid, l, m, pink, pink, pink)
        triangle(tip, mid, u, [0.83, 0.51, 0.073], [0.78, 0.115, 0.29], pink)
        triangle(mid, m, u, pink, pink, pink)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.userData.compactCount = compactCount
  g.userData.minimalCount = minimalCount
  g.computeVertexNormals()
  return g
}
export function meadow(root, flow, tufts = []) {
  const rand = randomSequence(54382),
    rig = new T.Object3D(),
    cells = new Map()
  const patches = [0, 1, 2].map((t) => clump(rand, t))
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true, emissive: 0x252819 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.wind = flow
    shader.vertexShader =
      'uniform float wind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 field=(instanceMatrix*vec4(position,1.)).xyz;
      transformed.x+=position.y*position.y*(.057*sin(dot(field.xz,vec2(.37,.18))+wind*2.18)+.016*sin(wind*5.4+field.z*2.));
    `,
      )
  }
  function sow(x, z, kind, h, w) {
    if ((Math.abs(x + 254.275) < 0.95 + w && z > -56.28 && z < -25.94) || inDrive(x, z)) return
    for (const { rows } of channels) {
      const bank = channelAt(rows, z)
      if (bank && x > bank[0] + 0.27 && x < bank[1] - 0.27) return
    }
    const angle = rand() * 6.28
    if (onBranchDeck(x, z, w + 0.25)) return
    const bin = [Math.floor(x / 25), Math.floor(z / 25), kind].join('/')
    if (!cells.has(bin)) cells.set(bin, { x, z, kind, matrices: [] })
    rig.position.set(x, elevation(x, z) - Math.min(0.13, h * 0.15), z)
    rig.rotation.y = angle
    rig.scale.set(w, h, w)
    rig.updateMatrix()
    const m = rig.matrix.elements
    const dx = (elevation(x + 0.58, z) - elevation(x - 0.58, z)) / 1.16
    const dz = (elevation(x, z + 0.58) - elevation(x, z - 0.58)) / 1.16
    m[1] = m[0] * dx + m[2] * dz
    m[9] = m[8] * dx + m[10] * dz
    cells.get(bin).matrices.push(rig.matrix.clone())
  }
  for (const { rows, cuts = [], piers } of channels) {
    if (piers) continue
    const branch = !!cuts.length
    for (let i = 0; i < (branch ? 350 : 105); i++) {
      const z = rows[0][0] + rand() * (rows.at(-1)[0] - rows[0][0])
      const s = rand() > 0.5 ? 1 : -1
      if (cuts.some(([a, b]) => z > a - 2 && z < b + 2) || (!branch && z > -186)) continue
      const bank = channelAt(rows, z)[s > 0 ? 1 : 0]
      for (let j = 0; j < 22; j++) {
        const d = rand() * 13
        const x = bank + s * d,
          t = z + (rand() - 0.5) * 5
        if ((x < -248 && t > -70 && t < -15) || roadDistance(x, t) < 5.9 || (d < 1.6 && rand() > 0.24)) continue
        const kind = d < 1.1 ? 1 : d > 3 && j === 0 && i % 4 === 0 ? 2 : 0
        const h = (kind === 1 ? 0.93 : kind === 2 ? 1.19 : 0.59) * (0.42 + rand())
        sow(x, t, kind, h, 0.77 + rand() * 0.93)
      }
    }
  }
  for (const [x, z] of [
    [-217, -22],
    [-219, -29],
    [-220, -8],
    [-217, -4],
    [-210.82, 18],
    [-214.8, -60],
    [-251, 13],
    [-220.22, -36],
    [-207, -26],
  ]) {
    for (let i = 0; i < 12; i++)
      sow(
        x + rand() * 2 - 1,
        z + rand() * 2 - 1,
        i % 3 === 0 ? 2 : 1,
        0.61 + rand() * 0.689,
        0.62 + rand() * 0.81,
      )
  }
  // Broken shoulders leave alternating bare soil and tufts on the outer roads.
  for (let j = 0; j < 5300; j++) {
    const x = rand() * 1082 - 541,
      z = rand() * 1082 - 541
    if ((Math.abs(x) < 192 && Math.abs(z) < 175) || !inside(x, z) || inPort(x, z) || isApproach(x, z)) continue
    const r = roadDistance(x, z)
    if (
      r < 6 ||
      r > 16 ||
      sites.some(([a, b]) => Math.abs(a - x) < 61 && Math.abs(b - z) < 57) ||
      services.some(([a, b]) => Math.hypot(a - x, b - z) < 14)
    )
      continue
    if (
      channels.some(({ rows }) => {
        const pair = channelAt(rows, z)
        return pair && x > pair[0] - 2 && x < pair[1] + 2
      })
    )
      continue
    for (let i = 0; i < 9; i++)
      sow(x + 3 * rand() - 1.5, z + 4 * rand() - 2, 0, 0.22 + rand() * 0.56, 0.7 + rand())
  }
  for (const slot of tufts) sow(...slot)
  const list = []
  for (const { x, z, kind, matrices } of cells.values()) {
    const patch = new T.InstancedMesh(patches[kind], material, matrices.length)
    matrices.forEach((m, i) => {
      patch.setMatrixAt(i, m)
      const v = 0.64 + rand() * 0.42
      patch.setColorAt(i, new T.Color(v, v * (0.9 + rand() * 0.21), v * (0.92 + rand() * 0.28)))
    })
    patch.receiveShadow = true
    patch.layers.set(1)
    root.add(patch)
    list.push({ x, z, patch })
  }
  let previousQuality,
    prevX = Infinity,
    prevZ = Infinity
  return (p, compact, minimal) => {
    const quality = minimal ? 'minimalCount' : compact ? 'compactCount' : 'full'
    if (quality !== previousQuality) {
      for (const g of patches) g.setDrawRange(0, g.userData[quality] ?? Infinity)
      previousQuality = quality
    } else if (Math.abs(prevX - p.x) + Math.abs(prevZ - p.z) < 4) return
    prevX = p.x
    prevZ = p.z
    for (const { x, z, patch } of list) patch.visible = (x - p.x) ** 2 + (z - p.z) ** 2 < (minimal ? 38 : 69) ** 2
  }
}
