// Independent fabric and trim for the local character. All dimensions are in
// bind space and all geometry follows the existing wardrobe's animated anchors.
import * as T from 'three'
import { V, PI, group, box, cyl, bar, mesh, batch, canvasTex, project, mat, plane } from './render.js'

export function clothDyes() {
  return {
    capDye: { value: new T.Vector4(0, 0, 0, 0) },
    coatDye: { value: new T.Vector4(0, 0, 0, 0) },
    rigDye: { value: new T.Vector4(0, 0, 0, 0) },
  }
}

// Muted base cloth, lighter panels and a contrasting reflective yarn.
const swatches = [
  null,
  [0x42484a, 0x6b716e, 0xb6c2bd],
  [0x3b473b, 0x696e54, 0x86ac67],
  [0x273945, 0x4f6879, 0x6290ba],
  [0x373642, 0x62586c, 0xa593c1],
  [0x4a4437, 0x887254, 0xcaaa65],
  [0x272d32, 0x565558, 0xb7604f],
]

function crest(id, color) {
  const map = canvasTex(256, 256, (c) => {
    c.fillStyle = '#111c24'
    c.fillRect(0, 0, 256, 256)
    c.translate(128, 128)
    c.strokeStyle = color
    c.fillStyle = color
    c.lineWidth = 6
    c.setLineDash([8, 5])
    c.strokeRect(-118, -118, 236, 236)
    c.setLineDash([])
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.font = 'bold 151px Arial'
    c.textAlign = 'center'
    c.fillText('0' + id, 0, 42)
    c.fillRect(-82, 63, 164, 9)
    c.fillStyle = 'rgba(0,0,0,.18)'
    for (let j = -128; j < 128; j += 4) c.fillRect(-128, j, 256, 1)
  })
  return mat(0xffffff, 0.03, 0.7, { map })
}

function palette(id, m) {
  const [base, field, signal] = swatches[id]
  const dye = (src, tint) => {
    const fabric = src.clone()
    fabric.color.setHex(tint)
    return fabric
  }
  const cloth = dye(m.bag, base)
  const panel = dye(m.web, field)
  const trim = dye(m.stripe, signal)
  const enamel = mat(signal, 0.32, 0.36, { emissive: signal, emissiveIntensity: 0.11 })
  return {
    ...m,
    id: Math.ceil(id / 2),
    cloth,
    panel,
    trim,
    enamel,
    patch: crest(id, '#' + trim.color.getHexString()),
    fabrics: new Map([
      [m.bag, cloth],
      [m.web, panel],
      [m.stripe, trim],
      [m.cover, mat(field, 0.35, 0.47)],
    ]),
  }
}

// Sweep a narrow chamfered band over a mesh contour. Accent lines re-use
// the exact same curve so the seams stay parallel along a compound bend.
function ribbon(g, points, across) {
  const curve = new T.CatmullRomCurve3(points.map(([x, y, z]) => new V(x, y, z)))
  const axis = new V(...across)
  const length = curve.getLength()
  return (material, half, depth, u0 = 0, u1 = 1, offset = 0, lift = 0) => {
    const n = Math.max(2, Math.round(((u1 - u0) * length) / 0.007))
    const bevel = Math.min(depth * 0.45, half * 0.45, 0.002)
    const profile = [
      [-half, 0],
      [-half, depth - bevel],
      [-half + bevel, depth],
      [half - bevel, depth],
      [half, depth - bevel],
      [half, 0],
    ]
    const verts = [],
      indices = [],
      stride = profile.length
    for (let i = 0; i <= n; i++) {
      const t = u0 + ((u1 - u0) * i) / n
      const p = curve.getPointAt(t)
      const tangent = curve.getTangentAt(t)
      const normal = new V().crossVectors(tangent, axis).normalize()
      const v = new V().crossVectors(normal, tangent).normalize()
      for (let j = 0; j < stride; j++) {
        const [x, y] = profile[j]
        const pt = p
          .clone()
          .addScaledVector(v, x + offset)
          .addScaledVector(normal, y + lift)
        verts.push(pt.x, pt.y, pt.z)
        if (i < n) {
          const a = i * stride + j,
            b = i * stride + ((j + 1) % stride)
          indices.push(a, a + stride, b, b, a + stride, b + stride)
        }
      }
    }
    for (let j = 1; j < stride - 1; j++) {
      const end = n * stride
      indices.push(0, j, j + 1, end, end + j + 1, end + j)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((verts.length / 3) * 2), 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    project(geo, material.userData.tile || 0.24)
    mesh(g, geo, material)
  }
}

function emblem(g, x, y, z, size, m, angle = 0) {
  const pad = group(g, x, y, z)
  pad.rotation.y = angle
  box(pad, 0, 0, 0, size + 0.005, size + 0.005, 0.006, m.edge, 0.002)
  plane(pad, 0, 0, 0.0032, size, size, m.patch)
}

function helmet(g, m) {
  const { id, panel, enamel, cloth, edge } = m
  const half = [0, 0.012, 0.014, 0.017][id]
  for (const s of [-1, 1]) {
    const band = ribbon(
      g,
      [
        [0.017 * s, 1.619, 0.11],
        [0.047 * s, 1.616, 0.101],
        [0.077 * s, 1.608, 0.085],
        [0.099 * s, 1.605, 0.061],
        [0.112 * s, 1.604, 0.033],
      ],
      [0, s, 0],
    )
    band(edge, half + 0.002, 0.006)
    band(cloth, half, 0.0045, 0.025, 0.986, 0, 0.0058)
    for (let i = 0; i < id; i++) {
      const end = 0.94 - 0.117 * i
      band(panel, half - 0.001, 0.002, end - 0.088, end, 0, 0.0101)
    }
    band(enamel, 0.0022, 0.0014, 0.095, 0.91 - 0.117 * id, s * (half - 0.004), 0.0102)
    if (id !== 1) band(panel, 0.0012, 0.0011, 0.09, 0.63, -0.006 * s, 0.0104)
    for (let i = 0; i < 12; i++) {
      const t = 0.105 + 0.034 * i
      band(panel, 0.00046, 0.00053, t, t + 0.02, s * (half - 0.009), 0.0102)
    }
    const ear = group(g, 0.126 * s, 1.537, -0.006)
    ear.rotation.set(-0.09, 0.058 * s, 0.088 * s)
    cyl(ear, -0.002 * s, 0, 0, 0.022, 0.006, edge, 'x', 24)
    cyl(ear, 0.001 * s, 0, 0, 0.019, 0.004, enamel, 'x', [0, 6, 28, 8][id])
    cyl(ear, 0.003 * s, 0, 0, 0.015, 0.004, cloth, 'x', 24)
    for (let k = 0; k < id; k++) {
      const z = 0.006 * (k - (id - 1) / 2)
      box(ear, 0.005 * s, 0, z, 0.002, 0.014, 0.003, panel).rotation.x = -0.3
    }
  }
  emblem(g, 0, 1.632, 0.135, 0.03, m)
  box(g, 0, 1.601, -0.154, 0.047, 0.007, 0.004, enamel, 0.0015)
}

function vest(g, m) {
  const { id, cloth, panel, trim, edge } = m
  for (const s of [-1, 1]) {
    const tape = ribbon(
      g,
      [
        [0.055 * s, 1.262, 0.136],
        [0.065 * s, 1.308, 0.116],
        [0.087 * s, 1.339, 0.089],
        [0.104 * s, 1.373, 0.043],
        [0.11 * s, 1.398, -0.005],
        [0.11 * s, 1.406, -0.053],
        [0.104 * s, 1.389, -0.099],
        [0.093 * s, 1.353, -0.129],
        [0.091 * s, 1.317, -0.141],
      ],
      [-1, 0, 0],
    )
    const w = [0, 0.021, 0.024, 0.027][id]
    tape(edge, w - 0.001, 0.023, 0.018, 0.987, 0, -0.0205)
    tape(edge, w + 0.002, 0.01)
    tape(cloth, w, 0.006, 0.01, 0.985, 0, 0.009)
    tape(trim, 0.0025, 0.0019, 0.032, 0.87, -s * (w - 0.004), 0.0148)
    for (let k = 0; k < id + 1; k++) {
      const t = 0.06 + k * 0.073
      tape(k ? panel : trim, w - 0.002, 0.005, t, t + 0.041, 0, 0.0146)
      for (const sign of [-1, 1])
        tape(cloth, 0.001, 0.00085, t + 0.003, t + 0.038, sign * (w - 0.008), 0.0195)
    }
    for (let i = 0; i < 3; i++) {
      const t = 0.37 + i * 0.09
      tape(panel, w, 0.005, t, t + 0.08, 0, 0.0144)
      tape(cloth, w - 0.005, 0.002, t + 0.013, t + 0.067, 0, 0.0192)
    }
  }
  // Frame the existing fabric name tape without covering its lettering.
  for (const s of [-1, 1]) {
    box(g, 0, 1.22 + s * 0.021, 0.154, 0.154, 0.004, 0.005, cloth, 0.001)
    box(g, 0.059 * s, 1.241, 0.157, 0.032, 0.003, 0.002, trim)
  }
  emblem(g, 0, 1.265, 0.144, 0.028, m)
}

function rig(g, m) {
  const { id, cloth, panel, trim, edge } = m
  const count = [0, 2, 3, 4][id]
  const unit = 0.192 / count
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * unit
    const height = 0.102 + 0.011 * id - Math.abs(x) * 0.1
    const p = group(g, x, 1.099, 0.182 - 1.6 * x * x)
    p.rotation.y = x * 3
    box(p, 0, 0, 0, unit - 0.002, height, 0.024, edge, 0.008)
    box(p, 0, 0, 0.007, unit - 0.006, height - 0.005, 0.02, cloth, 0.006)
    box(p, 0, height * 0.31, 0.016, unit - 0.004, height * 0.36, 0.011, panel, 0.004)
    for (const k of [-1, 1]) {
      box(p, 0, height * (0.31 + k * 0.123), 0.0215, unit - 0.016, 0.0017, 0.001, cloth)
      for (let j = 0; j < 5; j++)
        box(p, k * (unit / 2 - 0.009), -height * 0.275 + j * 0.008, 0.017, 0.001, 0.004, 0.001, panel)
    }
    box(p, 0, 0.006, 0.022, 0.017, 0.046, 0.005, edge, 0.002)
    box(p, 0, 0.016, 0.023, 0.01, 0.021, 0.005, cloth, 0.002)
    box(p, 0, -0.007, 0.025, 0.012, 0.011, 0.003, trim)
    box(p, 0, -height * 0.326, 0.017, unit - 0.009, 0.006, 0.003, panel)
  }
  for (const s of [-1, 1]) {
    const side = group(g, s * 0.134, 1.077, 0.096)
    side.rotation.y = 0.7 * s
    box(side, 0, 0, 0, 0.058, 0.108, 0.071, cloth, 0.014)
    box(side, 0, 0.024, 0.031, 0.058, 0.051, 0.02, panel, 0.007)
    box(side, 0, -0.028, 0.036, 0.044, 0.007, 0.005, trim)
    emblem(side, 0, 0.025, 0.043, 0.027, m)
  }
}

function pack(g, m) {
  const { id, cloth, panel, trim, edge } = m
  for (const s of [-1, 1]) {
    // Keep the centre of the back clear for the existing carry model.
    const side = group(g, s * 0.147, 0.086, -0.027)
    side.rotation.z = s * 0.085
    const d = 0.026 + 0.007 * id
    box(side, 0, 0, 0, d * 2, 0.117, 0.111, edge, 0.019)
    box(side, 0, 0, -0.015, d * 2 - 0.006, 0.114, 0.101, cloth, 0.016)
    box(side, 0, 0.024, -0.059, d * 2 - 0.004, 0.046, 0.026, panel, 0.009)
    box(side, 0, 0.007, -0.076, 0.023, 0.043, 0.011, edge, 0.004)
    box(side, 0, 0.003, -0.082, 0.012, 0.016, 0.006, trim, 0.002)
    box(side, d * s, 0.002, -0.005, 0.01, 0.095, 0.086, cloth, 0.004)
    box(side, (d + 0.004) * s, 0.018, -0.005, 0.005, 0.05, 0.082, panel, 0.002)
    box(side, (d + 0.007) * s, 0.004, 0, 0.006, 0.048, 0.024, edge, 0.002)
    box(side, (d + 0.01) * s, 0.001, 0, 0.005, 0.012, 0.014, trim, 0.002)
    for (let i = 0; i < 8; i++)
      box(side, (d + 0.005) * s, -0.031, 0.028 - i * 0.009, 0.002, 0.001, 0.005, panel)
    for (let k = 0; k < id; k++) box(side, 0, -0.043 + k * 0.01, -0.066, d * 1.4, 0.004, 0.004, trim, 0.001)
    // Low-profile diagonal bungee on the side pocket.
    for (let i = 0; i < id + 1; i++) {
      const a = 0.126 / (id + 1)
      const y = -0.116 + a * i,
        z = i % 2 ? -0.032 : 0.032
      bar(g, [s * 0.178, y, -0.03 - z], [s * 0.178, y + a, -0.03 + z], 0.0026, trim)
      if (i) {
        box(g, s * 0.175, y, -0.03 - z, 0.008, 0.023, 0.016, cloth, 0.003)
        cyl(g, s * 0.18, y, -0.03 - z, 0.005, 0.004, edge, 'x')
      }
    }
    box(g, s * 0.104, -0.093, -0.151, 0.012, 0.101, 0.004, edge, 0.002)
    box(g, s * 0.104, -0.093, -0.154, 0.007, 0.097, 0.003, trim)
    box(g, s * 0.111, -0.178, -0.116, 0.019, 0.026, 0.008, panel, 0.003)
  }
  emblem(g, -0.05, -0.096, -0.155, 0.067, m, PI)
}

// Each anchor has its own material references. Never mutate the skin, the
// shared cloth maps or the escorts. Only the active attachments enter the
// scene; switching back reuses geometry, dye uniforms and the woven patches.
// Inventory portraits use the operator's exact textile variants without
// instantiating another skeleton. The plain backing is normally part of the skin.
export function garmentTrims(materials) {
  const colors = []
  return (g, slot, tier) => {
    const id = slot === 'rig' || slot === 'pack' ? tier * 2 - 1 : tier
    const m = (colors[id] ??= palette(id, materials))
    ;({ helmet, vest, rig, pack })[slot](g, m)
    return m
  }
}

export function outfitSwitcher(anchors, materials, dyes = clothDyes()) {
  const palettes = []
  function switcher(anchor, make, dye, gain) {
    const base = anchor.children.map((part) => [part, part.material])
    const variants = []
    let active = 0
    return (value) => {
      const id = Number.isInteger(value) && value > 0 && value <= 6 ? value : 0
      if (id === active) return
      if (active) variants[active].removeFromParent()
      const m = id ? (palettes[id] ??= palette(id, materials)) : null
      for (const [part, material] of base) part.material = m?.fabrics.get(material) || material
      if (dye) {
        if (m) {
          const { r, g, b } = m.cloth.color
          dye.value.set(r * gain, g * gain, b * gain, 0.88)
        } else dye.value.set(0, 0, 0, 0)
      }
      if (id) {
        if (!variants[id]) {
          const piece = new T.Group()
          piece.name = make.name + '-' + id
          make(piece, m)
          batch(piece)
          variants[id] = piece
        }
        anchor.add(variants[id])
      }
      active = id
    }
  }
  const head = switcher(anchors.helmet, helmet, dyes.capDye, 3.8)
  const body = switcher(anchors.vest, vest, dyes.coatDye, 2.4)
  const pockets = switcher(anchors.rig, rig, dyes.rigDye, 3.7)
  const sack = switcher(anchors.pack, pack)
  return (gear) => {
    head(gear?.helmet)
    body(gear?.vest)
    pockets(gear?.rig ? gear.rig * 2 - 1 : 0)
    sack(gear?.pack ? gear.pack * 2 - 1 : 0)
  }
}
