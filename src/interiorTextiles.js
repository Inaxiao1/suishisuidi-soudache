import * as T from 'three'
import { mesh, bar, box, cyl, mat, pbr, group, canvasTex } from './render.js'

// Parametric fabric sheets. The seam is duplicated at u=0/1 for the cloth UV.
function fabric(root, material, nu, nv, surface, scaleX, scaleY) {
  const g = new T.PlaneGeometry(1, 1, nu, nv)
  const { position, uv } = g.attributes
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const u = i / nu,
        v = j / nv,
        k = j * (nu + 1) + i
      position.setXYZ(k, ...surface(u, v))
      uv.setXY(k, u * scaleX, (1 - v) * scaleY)
    }
  g.computeVertexNormals()
  return mesh(root, g, material)
}

function seam(root, pts, thickness, m) {
  const curve = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)))
  mesh(root, new T.TubeGeometry(curve, Math.max(10, pts.length * 2), thickness, 5, false), m)
}

export function coatRack(body, flap, { black, wood, bronze, steel, cream }) {
  const cloth = pbr('fabric_leather_02', 0x90998d, 0.56, 0.56, 0.015, 0.84)
  cloth.map = null
  cloth.side = T.DoubleSide
  const edge = mat(0x606c64, 0.08, 0.8),
    thread = mat(0xbcb5a1),
    trim = mat(0x131c21, 0.08, 0.85)
  const tau = 2 * Math.PI
  // Freestanding oak cloak stand with a tray, rail and folded workwear.
  box(body, 0, 0.07, 0, 1.04, 0.084, 0.51, wood, 0.012)
  box(body, 0, 0.345, -0.016, 1.04, 0.048, 0.45, wood, 0.009)
  for (const s of [-1, 1]) {
    box(body, s * 0.48, 0.975, -0.136, 0.037, 1.94, 0.044, black, 0.007)
    box(body, s * 0.48, 0.03, 0.015, 0.049, 0.056, 0.46, black, 0.006)
    bar(body, [s * 0.48, 1.81, -0.14], [s * 0.48, 1.924, 0.02], 0.015, bronze)
    box(body, s * 0.135, 0.411, -0.032, 0.236, 0.073, 0.324, edge, 0.026)
    box(body, s * 0.135, 0.46, -0.026, 0.226, 0.039, 0.306, cloth, 0.014)
    box(body, s * 0.42, 1.61, -0.095, 0.05, 0.067, 0.075, bronze, 0.009)
  }
  cyl(body, 0, 1.922, 0.02, 0.015, 1.03, bronze, 'x')
  seam(
    body,
    [
      [0, 1.773, 0.015],
      [0, 1.866, 0.017],
      [0, 1.908, -0.011],
      [0, 1.95, 0.025],
      [0, 1.91, 0.057],
    ],
    0.0065,
    steel,
  )
  for (const s of [-1, 1]) bar(body, [0, 1.771, 0.014], [s * 0.189, 1.665, 0.01], 0.012, wood)
  const jacket = group(body)
  const shell = (u, t) => {
    const a = (u - 0.5) * tau,
      l = Math.sin(a),
      front = Math.cos(a)
    const shoulders = Math.min(1, Math.sqrt(t * 8))
    const ripple =
      (0.008 * Math.sin(a * 11 + t * 3) +
        0.005 * Math.sin(21 * a - 2 * t) +
        0.005 * Math.sin(38 * t + a * 4)) *
      (0.3 + 0.7 * t)
    const w = 0.092 + shoulders * (0.151 - 0.04 * Math.sin(t * 3.4)) + 0.018 * t
    return [
      (w + ripple) * l,
      1.78 - t * 0.948 - 0.026 * Math.cos(4 * a) * t ** 6 - 0.03 * l * l * (1 - t),
      0.012 + (0.078 + 0.034 * shoulders + ripple) * front + 0.027 * t,
    ]
  }
  fabric(jacket, cloth, 56, 26, shell, 2.1, 1.64)
  seam(
    jacket,
    Array.from({ length: 47 }, (_, i) => shell(i / 46, 0.981)),
    0.004,
    edge,
  )
  for (const s of [-1, 1]) {
    const sleeve = (u, t) => {
      const a = tau * u,
        cap = Math.min(1, Math.sqrt(t * 17))
      const r =
        (0.047 + 0.039 * (1 - t) + 0.009 * Math.sin(32 * t + Math.sin(a * 2)) * Math.sin(t * 3.14)) * cap
      return [
        s * (0.172 + 0.036 * cap + 0.107 * Math.sin(t * 1.84) + r * Math.sin(a)),
        1.728 - t * 0.803 - 0.019 * Math.cos(a) * cap,
        0.011 + 0.075 * t * t + r * Math.cos(a),
      ]
    }
    fabric(jacket, cloth, 28, 28, sleeve, 0.8, 1.4)
    seam(
      jacket,
      Array.from({ length: 25 }, (_, i) => sleeve(i / 24, 0.947)),
      0.006,
      edge,
    )
    seam(
      jacket,
      Array.from({ length: 13 }, (_, i) => sleeve(0.219, i / 12)),
      0.003,
      edge,
    )
    cyl(jacket, s * 0.312, 0.926, 0.085, 0.05, 0.075, edge, 'y', 12, 0.054)
    // Folded lapels and angled pockets, offset from the draped shell.
    const panel = box(jacket, s * 0.068, 1.647, 0.129, 0.079, 0.232, 0.03, edge, 0.018)
    panel.rotation.z = -s * 0.377
    panel.rotation.x = -0.28
    const notch = box(jacket, s * 0.097, 1.712, 0.136, 0.067, 0.105, 0.022, cloth, 0.006)
    notch.rotation.z = s * 0.297
    bar(jacket, [s * 0.1, 1.716, 0.162], [s * 0.014, 1.555, 0.159], 0.0025, thread)
    bar(jacket, [s * 0.179, 1.196, 0.125], [s * 0.117, 1.027, 0.151], 0.012, edge)
    box(jacket, s * 0.115, 1.421, 0.133, 0.127, 0.125, 0.025, edge, 0.01)
    box(jacket, s * 0.115, 1.408, 0.149, 0.114, 0.082, 0.023, cloth, 0.01)
    if (s < 0) box(jacket, -0.115, 1.467, 0.16, 0.141, 0.053, 0.016, cloth, 0.007)
    box(jacket, s * 0.207, 1.583, 0.024, 0.044, 0.076, 0.096, edge, 0.009)
  }
  box(jacket, 0, 1.225, 0.154, 0.021, 0.76, 0.011, edge, 0.003)
  for (let i = 0; i < 7; i++) cyl(jacket, 0, 0.926 + i * 0.099, 0.167, 0.009, 0.007, bronze, 'z', 10)
  box(jacket, -0.115, 1.417, 0.163, 0.073, 0.046, 0.008, cream, 0.003)
  box(jacket, -0.115, 1.419, 0.169, 0.048, 0.008, 0.006, steel)
  flap.position.set(0.115, 1.494, 0.159)
  box(flap, 0, -0.032, 0.004, 0.14, 0.069, 0.02, cloth, 0.007)
  cyl(flap, 0, -0.052, 0.015, 0.008, 0.006, bronze, 'z')
  box(jacket, 0.115, 1.448, 0.165, 0.092, 0.036, 0.005, trim)
  box(jacket, 0.13, 1.447, 0.17, 0.055, 0.018, 0.002, cream)
  return jacket
}

// Throw draped over the sofa back, seat and front edge with woven stripes.
export function throwBlanket(root) {
  const plaid = canvasTex(256, 256, (c) => {
    c.fillStyle = '#766951'
    c.fillRect(0, 0, 256, 256)
    for (let k = 0; k < 2; k++) {
      c.save()
      if (k) {
        c.translate(256, 0)
        c.rotate(Math.PI / 2)
      }
      for (const [at, w, color] of [
        [0, 64, '#303b37'],
        [74, 7, '#d2bb8a'],
        [101, 2, '#201d19'],
        [127, 50, '#b6a781'],
        [191, 5, '#cab47c'],
        [201, 5, '#392e22'],
      ]) {
        c.globalAlpha = 0.68
        c.fillStyle = color
        c.fillRect(at, 0, w, 256)
      }
      c.globalAlpha = 0.18
      c.fillStyle = '#171612'
      for (let i = 0; i < 256; i += 3) c.fillRect(i, 0, 1, 256)
      c.restore()
    }
  })
  plaid.wrapS = plaid.wrapT = T.RepeatWrapping
  const textile = mat(0xede5d0, 0.025, 0.92, { map: plaid, side: T.DoubleSide })
  const warp = new T.CatmullRomCurve3(
    [
      [1.02, 0.225],
      [1.166, 0.304],
      [1.147, 0.466],
      [0.827, 0.54],
      [0.599, 0.601],
      [0.567, 0.871],
      [0.563, 1.208],
      [0.533, 1.348],
      [0.369, 1.392],
      [0.188, 1.405],
    ].map(([y, z]) => new T.Vector3(0, y, z)),
  )
  const surface = (u, t) => {
    const { y, z } = warp.getPointAt(t),
      fold = 0.012 * Math.cos(u * 22 - t * 4) + 0.008 * Math.sin(u * 51 + t * 2.1)
    return [
      0.95 + 0.72 * u - 0.32 * t + 0.03 * Math.sin(t * 9 + u * 4),
      y + fold + 0.047 * Math.cos(9 * u) * t ** 8,
      z + fold + 0.013 * Math.sin(7 * u + t * 18),
    ]
  }
  fabric(root, textile, 44, 48, surface, 1.95, 5.25)
  const hem = mat(0xb5a485)
  for (let i = 0; i <= 42; i++) {
    const [x, y, z] = surface(i / 42, 1)
    bar(
      root,
      [x, y, z],
      [x + 0.012 * Math.cos(i), y - 0.043 - 0.013 * Math.cos(i * 15), z + 0.009],
      0.0035,
      hem,
      4,
    )
  }
}
