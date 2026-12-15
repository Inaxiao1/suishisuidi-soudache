// A separate physical scale model, using the main renderer and its lighting environment.
import * as T from 'three'
import { box, group, mesh, pbr, bar, label, mat, cyl, plane, batch, canvasTex, damp, clamp } from './render.js'
import { ids, wings } from './outpost.js'
import { hqChoice } from './outpostUI.js'
const pi = Math.PI
const luminous = (tone) => new T.MeshBasicMaterial({ color: tone })
function modelKit() {
  return {
    steel: mat(0x506270, 0.7, 0.39),
    dark: mat(0x14232d, 0.52, 0.45),
    silver: mat(0xbec6be, 0.77, 0.24),
    gold: mat(0xe7a547, 0.82, 0.26),
    brass: mat(0xa06425, 0.75, 0.37),
    teal: mat(0x197477, 0.43, 0.47),
    green: mat(0x536649, 0.4, 0.52),
    orange: mat(0xbd6232, 0.4, 0.52),
    clean: mat(0xe1dfce, 0.36, 0.41),
    red: mat(0xc43b22, 0.35, 0.46),
    black: mat(0x071318, 0.26, 0.51),
    light: luminous(0xe8fff7),
    cyan: luminous(0x62ffda),
    warm: luminous(0xffb544),
    metal: pbr('metal_plate', 0x869098, 1.4, 0.42, 0.4, 0.6),
    cement: pbr('concrete_wall_004', 0xbab8a9, 3, 0.45),
    wood: pbr('plywood', 0xc09864, 1.15, 0.8),
    shadow: new T.MeshBasicMaterial({
      map: canvasTex(128, 128, (c) => {
        const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
        g.addColorStop(0, 'rgba(0,8,12,.95)')
        g.addColorStop(0.47, 'rgba(0,8,12,.64)')
        g.addColorStop(1, 'rgba(0,8,12,0)')
        c.fillStyle = g
        c.fillRect(0, 0, 128, 128)
      }),
      transparent: true,
      depthWrite: false,
    }),
  }
}
function room(root, k, m) {
  const med = k === 'med',
    archive = k === 'archive',
    lab = k === 'tech',
    stock = k === 'store',
    work = k === 'work',
    show = k === 'gallery',
    trade = k === 'trade'
  const accent = med ? m.red : work || stock ? m.orange : show ? m.brass : m.teal
  const B = (...args) => box(root, ...args),
    shadow = (x, z, w, d) => plane(root, x, 0.013, z, w, d, m.shadow, 0, true)
  B(0, -0.21, 0, 4.94, 0.36, 3.68, m.dark, 0.06)
  B(0, -0.31, 0, 4.97, 0.036, 3.72, m.steel)
  B(0, -0.067, 0, 4.97, 0.024, 3.72, m.teal)
  for (let i = -3; i <= 3; i++)
    for (let j = -2; j <= 2; j++)
      B(i * 0.69, -0.035, j * 0.709, 0.684, 0.07, 0.7, med ? m.clean : m.metal, 0.008)
  for (const x of [-2.19, -1.88, 1.88, 2.19]) {
    B(x, -0.22, 1.845, 0.17, 0.07, 0.022, m.steel)
    B(x, -0.22, 1.864, 0.101, 0.023, 0.02, accent)
  }
  label(root, 0, -0.2, 1.846, 1.71, 0.12, '17    /    ' + wings[k][2], '#dfe6df')
  // Concrete spine, insulated wall panels, exposed services and capped joists.
  B(0, 1.05, -1.73, 4.86, 2.1, 0.13, m.cement)
  B(-2.35, 1, 0, 0.14, 2, 3.5, m.cement)
  for (let i = 0; i < 8; i++) {
    const x = -2.08 + i * 0.592
    B(x, 0.58, -1.644, 0.582, 1.15, 0.06, med ? m.teal : m.steel)
    B(x, 1.54, -1.643, 0.58, 0.74, 0.048, med ? m.clean : m.cement)
  }
  for (const y of [0.103, 1.115, 1.88, 1.958]) {
    B(0, y, -1.575, 4.79, 0.038, 0.05, m.dark)
    B(-2.224, y, 0.07, 0.05, 0.038, 3.39, m.dark)
  }
  for (const x of [-2.29, 0, 2.35]) {
    B(x, 1.05, -1.587, 0.111, 2.1, 0.23, m.dark)
    B(x, 0.4, -1.543, 0.127, 0.68, 0.16, accent)
  }
  for (let i = 0; i < 3; i++) {
    const z = 1.65 - i * 1.068
    B(-2.269, 1, z, 0.174, 2.1, 0.1, m.steel)
    B(-2.22, 1.4, z - 0.49, 0.07, 0.77, 0.85, m.teal)
    for (let j = 0; j < 5; j++) B(-2.164, 1.18 + 0.1 * j, z - 0.49, 0.04, 0.033, 0.65, m.dark)
  }
  B(-2.34, 2.085, 0.05, 0.27, 0.11, 3.6, m.steel)
  B(0, 2.112, -1.657, 4.96, 0.122, 0.321, m.steel)
  B(0, 1.996, -1.448, 4.65, 0.046, 0.04, m.light)
  B(-2.15, 1.998, 0, 0.04, 0.034, 3.46, m.light)
  const line = group(root, 0, 0, 0)
  for (const z of [-1.39, -1.28]) {
    cyl(line, 0, 2.08, z, 0.041, 4.81, m.silver, 'x')
    for (const x of [-2, -1, 0, 1, 2]) cyl(line, x, 2.08, z, 0.054, 0.038, m.dark, 'x')
  }
  const sign = group(root, 1.23, 1.56, -1.55)
  box(sign, 0, 0, 0, 1.92, 0.51, 0.07, accent, 0.014)
  label(sign, 0, 0, 0.039, 1.71, 0.261, '0' + (ids.indexOf(k) + 1) + '   ' + wings[k][0])
  shadow(-2.15, 0, 1.2, 5)
  shadow(0, -1.44, 6, 1.5)
  // Painted loading bay edges and count marks.
  for (const x of [-1.91, 1.92]) B(x, 0.007, 0, 0.048, 0.009, 3.43, m.clean)
  for (let i = 0; i < 16; i++) B(i * 0.212 - 1.68, 0.005, 1.5, 0.142, 0.008, 0.048, accent)
  function crate(x, y, z, size = 1, color = m.wood) {
    const g = group(root, x, y, z)
    g.scale.setScalar(size)
    box(g, 0, 0.241, 0, 0.667, 0.475, 0.519, color, 0.018)
    box(g, 0, 0.467, 0, 0.695, 0.061, 0.555, m.steel, 0.013)
    for (const a of [-0.223, 0.223]) box(g, a, 0.249, 0, 0.052, 0.51, 0.56, m.dark, 0.006)
    box(g, 0, 0.259, 0.264, 0.267, 0.11, 0.012, m.clean)
    for (let i = 0; i < 7; i++)
      box(g, i * 0.019 - 0.048, 0.258, 0.272, i % 2 ? 0.01 : 0.006, 0.075, 0.008, m.black)
    if (!y) shadow(x, z, 1.46 * size, 1.03 * size)
  }
  function rack(x, z, rot = 0) {
    const g = group(root, x, 0, z)
    g.rotation.y = rot
    for (const dx of [-0.906, 0.906])
      for (const dz of [-0.292, 0.292]) {
        box(g, dx, 0.883, dz, 0.059, 1.77, 0.055, m.dark)
        for (let n = 0; n < 6; n++) box(g, dx, n * 0.26 + 0.17, dz + 0.029, 0.02, 0.041, 0.01, m.silver)
      }
    for (let n = 0; n < 4; n++) {
      box(g, 0, n * 0.518 + 0.101, 0, 1.92, 0.062, 0.651, m.steel)
      box(g, 0, n * 0.518 + 0.098, 0.332, 1.918, 0.053, 0.03, accent)
      if (n === 3) break
      for (let j = -2; j <= 2; j++) {
        const xx = 0.341 * j,
          y = n * 0.518 + 0.135
        if (archive || trade) {
          for (let f = -1; f <= 1; f++) {
            const c = (f + 3 * j + 11 + n) % 4
            box(g, xx + f * 0.111, y + 0.18, 0.058, 0.099, 0.36, 0.427, [m.wood, m.teal, m.clean, m.dark][c])
            box(g, xx + f * 0.111, y + 0.107, 0.276, 0.073, 0.076, 0.016, m.silver)
          }
        } else if (stock || work || med) {
          box(g, xx, y + 0.171, 0, 0.317, 0.342, 0.571, med ? m.clean : (n + j) % 2 ? m.wood : m.green, 0.013)
          box(g, xx, y + 0.269, 0.29, 0.316, 0.045, 0.015, med ? m.red : m.dark)
          box(g, xx, y + 0.16, 0.29, 0.144, 0.046, 0.015, m.silver)
        } else {
          for (let h = 0; h < 5; h++) {
            box(g, xx, y + 0.045 + h * 0.089, 0, 0.324, 0.082, 0.505, m.dark)
            box(g, xx + 0.086, y + 0.045 + h * 0.089, 0.255, 0.094, 0.012, 0.012, h % 2 ? m.cyan : m.warm)
          }
        }
      }
    }
    shadow(x, z, rot ? 1.1 : 2.9, rot ? 2.98 : 1.23)
  }
  function desk(x, z) {
    const g = group(root, x, 0, z)
    box(g, 0, 0.737, 0, 1.86, 0.096, 0.742, med ? m.clean : m.wood, 0.025)
    for (const a of [-0.77, 0.77]) box(g, a, 0.354, 0, 0.236, 0.706, 0.63, m.steel)
    for (const a of [-0.45, 0.38]) {
      box(g, a, 0.95, -0.21, 0.049, 0.38, 0.09, m.dark)
      box(g, a, 1.106, -0.17, 0.769, 0.459, 0.07, m.dark, 0.024)
      box(g, a, 1.11, -0.132, 0.737, 0.414, 0.015, m.teal)
      for (let j = 0; j < 9; j++)
        box(
          g,
          a - 0.32 + j * 0.052,
          1.055,
          -0.117,
          0.032,
          0.075 + 0.151 * Math.abs(Math.cos(j * 3.65 + a * 4)),
          0.012,
          m.cyan,
        )
      for (let j = 0; j < 6; j++) box(g, a + 0.216, 1.261 - j * 0.046, -0.12, 0.14, 0.018, 0.01, m.light)
    }
    box(g, -0.08, 0.806, 0.105, 0.78, 0.039, 0.246, m.dark)
    for (let i = 0; i < 10; i++)
      for (let j = 0; j < 3; j++)
        box(g, -0.38 + 0.069 * i, 0.83, 0.037 + 0.067 * j, 0.055, 0.014, 0.05, m.steel)
    shadow(x, z, 2.6, 1.1)
  }
  rack(-1.178, -1.126)
  if (stock || archive) rack(-1.877, 0.57, pi / 2)
  if (lab || trade || work || archive) desk(1.12, -0.85)
  if (stock || work) {
    if (stock) desk(1.12, -0.906)
    for (let i = 0; i < 5; i++)
      crate(0.56 + (i % 2) * 0.82, Math.floor(i / 2) * 0.485, 0.88, 0.96, i === 4 ? m.teal : m.green)
    crate(1.39, 0, 0.125, 0.92)
    crate(-0.441, 0, 0.35, 1.21)
    crate(-0.49, 0.6, 0.351, 0.8)
  }
  if (med) {
    for (let i = 0; i < 2; i++) {
      const x = -0.92 + 1.71 * i
      B(x, 0.291, 0.5, 0.96, 0.42, 1.81, m.dark, 0.065)
      B(x, 0.57, 0.5, 1.013, 0.211, 1.94, m.clean, 0.083)
      B(x, 0.713, -0.086, 0.793, 0.136, 0.49, m.clean, 0.056)
      B(x, 0.709, 0.917, 1.036, 0.076, 1.01, m.teal, 0.03)
      for (const a of [-0.53, 0.53]) bar(root, [x + a, 0.441, 0.21], [x + a, 0.77, 1.27], 0.029, m.silver)
      shadow(x, 0.51, 1.66, 2.49)
    }
    B(1, 0.682, -1.162, 1.82, 1.24, 0.52, m.clean)
    B(1, 0.72, -0.89, 0.4, 0.13, 0.045, m.red)
    B(1, 0.72, -0.89, 0.13, 0.4, 0.046, m.red)
  }
  if (trade || lab || archive || show) {
    const n = show ? 3 : 2
    for (let j = 0; j < n; j++) {
      const x = show ? (j - 1) * 1.33 : (j - 0.5) * 1.64
      shadow(x, 0.77, 1.6, 1.3)
      B(x, 0.41, 0.7, 1.04, 0.81, 0.86, m.steel, 0.036)
      B(x, 0.86, 0.7, 1.1, 0.13, 0.95, m.dark, 0.025)
      B(x, 0.81, 1.159, 0.67, 0.018, 0.026, show ? m.warm : m.cyan)
      if (show) {
        cyl(root, x, 1.051, 0.7, 0.325, 0.281, m.gold, 'y', 16, 0.175)
        cyl(root, x, 1.33, 0.7, 0.178, 0.34, m.brass)
      } else if (lab) {
        for (let a = -1; a <= 1; a++) cyl(root, x + a * 0.245, 1.182, 0.651, 0.075, 0.51, m.silver)
        B(x, 1.462, 0.651, 0.692, 0.068, 0.247, m.dark)
      } else crate(x, 0.923, 0.7, 1.1, archive ? m.wood : m.teal)
    }
  }
  batch(root)
}

function collectible(root, id, m) {
  const deck = group(root)
  cyl(deck, 0, -0.182, 0, 1.54, 0.27, m.dark, 'y', 72, 1.44)
  cyl(deck, 0, -0.114, 0, 1.51, 0.027, m.gold, 'y', 72)
  cyl(deck, 0, -0.046, 0, 1.47, 0.027, m.brass, 'y', 72)
  cyl(deck, 0, -0.012, 0, 1.39, 0.024, m.black, 'y', 72)
  const ring = (parent, x, y, z, r, t, color) => mesh(parent, new T.TorusGeometry(r, t, 12, 80), color, x, y, z)
  ring(root, 0, 0.007, 0, 1.297, 0.008, m.gold).rotation.x = -pi / 2
  for (let j = 0; j < 60; j++) {
    const a = (j * pi) / 30
    box(
      root,
      1.422 * Math.sin(a),
      -0.028,
      1.422 * Math.cos(a),
      0.02,
      0.022,
      0.066,
      j % 5 ? m.steel : m.warm,
    ).rotation.y = a
  }
  if (id === 'horse') {
    const oval = (x, y, z, w, h, d, angle = 0, material = m.gold) => {
      const o = mesh(root, new T.SphereGeometry(1, 32, 22), material, x, y, z)
      o.scale.set(w, h, d)
      o.rotation.z = angle
      return o
    }
    oval(-0.12, 1.15, 0, 0.857, 0.371, 0.344, 0.18)
    oval(-0.624, 1.06, 0, 0.422, 0.416, 0.388)
    oval(0.392, 1.285, 0, 0.453, 0.47, 0.352)
    oval(0.581, 1.715, 0, 0.286, 0.623, 0.254, -0.39)
    oval(0.876, 2.165, 0, 0.328, 0.267, 0.224, -0.5)
    oval(1.086, 2.064, 0, 0.35, 0.17, 0.17, -0.48)
    oval(1.35, 1.924, 0, 0.134, 0.146, 0.158)
    for (const sign of [-1, 1]) {
      oval(0.769, 2.439, sign * 0.121, 0.061, 0.159, 0.046, 0.26)
      oval(0.974, 2.227, sign * 0.191, 0.046, 0.041, 0.03, 0, m.black)
      oval(1.409, 1.967, sign * 0.116, 0.036, 0.027, 0.03, 0, m.brass)
      const z = sign * 0.217
      const leg = (pts) => {
        for (let i = 1; i < pts.length; i++) {
          const [x, y] = pts[i - 1],
            [xx, yy] = pts[i]
          bar(root, [x, y, z], [xx, yy, z], i === 1 ? 0.122 : 0.068, m.gold, 18)
          oval(xx, yy, z, 0.084, 0.087, 0.081)
        }
        const [x, y] = pts.at(-1)
        oval(x, y - 0.024, z, 0.126, 0.079, 0.101, 0, m.brass)
      }
      oval(-0.622, 0.932, z, 0.271, 0.393, 0.171, 0.3)
      leg([
        [-0.585, 0.914],
        [-0.819, 0.507],
        [-0.892 - sign * 0.19, 0.254],
        [-0.805 - sign * 0.23, 0.093],
      ])
      leg(
        sign === 1
          ? [
              [0.487, 1.326],
              [0.977, 1.36],
              [1.11, 1.133],
              [0.946, 0.99],
            ]
          : [
              [0.324, 1.344],
              [0.708, 0.972],
              [0.637, 0.711],
              [0.738, 0.543],
            ],
      )
    }
    for (let j = 0; j < 9; j++) {
      const a = j / 8
      oval(0.135 + 0.445 * a, 1.59 + 0.642 * a, 0, 0.121, 0.247, 0.181, 0.8, m.brass)
      oval(
        -1.021 - 0.291 * Math.sin(a * 2.31),
        1.185 - 0.789 * a,
        0.069 * Math.sin(a * 4),
        0.124,
        0.228,
        0.099,
        -0.13 + 0.8 * a,
        m.brass,
      )
    }
  } else if (id === 'core') {
    const disk = group(root, 0, 1.07, 0)
    box(disk, 0, 0, 0, 1.56, 2.05, 0.42, m.steel, 0.086)
    box(disk, 0, 0, 0.199, 1.44, 1.88, 0.11, m.teal, 0.043)
    for (let i = 0; i < 14; i++) box(disk, 0, -0.826 + i * 0.069, 0.27, 1.18, 0.034, 0.074, m.dark)
    for (const x of [-0.606, 0.606])
      for (const y of [-0.816, 0.816]) cyl(disk, x, y, 0.31, 0.057, 0.028, m.silver, 'z')
    label(disk, 0, 0.564, 0.257, 1.16, 0.34, 'H-17 / 水文')
    box(disk, 0, 0.213, 0.265, 1.06, 0.034, 0.044, m.cyan)
  } else {
    const clock = id !== 'gold',
      metal = id === 'watch' ? m.silver : m.gold
    const face = group(root, 0, 1.184, 0)
    face.rotation.x = -0.13
    if (clock) {
      face.scale.setScalar(0.785)
      for (const sign of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const y = sign * (1.024 + i * 0.144)
          box(face, 0, y, -0.114, 0.972, 0.14, 0.255, metal, 0.033)
          box(face, 0, y, 0.032, 0.438, 0.127, 0.065, m.steel, 0.022)
        }
      cyl(face, 1.16, 0, 0, 0.148, 0.163, metal, 'x', 24)
    }
    cyl(face, 0, 0, 0, 1.11, 0.355, metal, 'z', 80)
    ring(face, 0, 0, 0.171, 1.054, 0.058, metal)
    ring(face, 0, 0, 0.201, 0.848, 0.024, m.brass)
    cyl(face, 0, 0, 0.193, 0.951, 0.044, clock ? m.dark : m.brass, 'z', 76)
    for (let i = 0; i < 60; i++) {
      const a = (i * pi) / 30
      box(
        face,
        Math.sin(a) * 0.871,
        Math.cos(a) * 0.871,
        0.232,
        i % 5 ? 0.019 : 0.052,
        i % 5 ? 0.077 : 0.155,
        0.035,
        metal,
      ).rotation.z = -a
    }
    if (clock) {
      for (let i = 1; i <= 12; i++) {
        const a = (i * pi) / 6
        label(face, Math.sin(a) * 0.673, Math.cos(a) * 0.673, 0.234, 0.191, 0.146, '' + i)
      }
      label(face, 0, 0.23, 0.236, 0.432, 0.101, '随时随地搜打撤')
      bar(face, [0, 0, 0.291], [0.544, 0.326, 0.291], 0.026, metal)
      bar(face, [0, 0, 0.283], [-0.354, 0.219, 0.283], 0.036, metal)
      bar(face, [0, 0, 0.33], [0.047, -0.747, 0.33], 0.011, m.red)
      cyl(face, 0, 0, 0.314, 0.071, 0.065, m.gold, 'z')
    } else {
      ring(face, 0, 0, 0.243, 0.695, 0.022, metal)
      for (const a of [-1, 1])
        for (let i = 0; i < 9; i++) {
          const g = mesh(
            face,
            new T.SphereGeometry(1, 15, 10),
            metal,
            a * (0.29 + 0.187 * Math.sin(i * 0.45)),
            -0.38 + i * 0.097,
            0.238,
          )
          g.scale.set(0.074, 0.03, 0.023)
          g.rotation.z = a * 0.52
        }
      label(face, 0, 0.042, 0.261, 0.629, 0.546, '17', '#fff0cc')
      label(face, 0, -0.341, 0.261, 0.58, 0.117, 'S P I L L', '#fff0ca')
    }
  }
  batch(root)
}
export function createDiorama(render, s) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(28, 1, 0.1, 75),
    m = modelKit()
  scene.environment = render.scene.environment
  scene.environmentIntensity = 0.58
  scene.background = new T.Color(0x12252f)
  scene.fog = new T.FogExp2(0x0b1d28, 0.027)
  scene.add(new T.HemisphereLight(0xcde6fb, 0x87959d, 1.24))
  const sun = new T.DirectionalLight(0xfff2d3, 3.32)
  sun.position.set(3, 7, 3)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(1536)
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.2, far: 20 })
  sun.shadow.normalBias = 0.012
  sun.shadow.bias = -0.0002
  scene.add(sun)
  const edge = new T.DirectionalLight(0x83d7ff, 3.2)
  edge.position.set(-3, 3, -5)
  scene.add(edge)
  const floor = new T.GridHelper(30, 90, 0x426474, 0x34505b)
  floor.position.y = -0.88
  scene.add(floor)
  floor.material.transparent = true
  floor.material.opacity = 0.3
  plane(scene, 0, -0.85, 0, 7, 5, m.shadow, 0, true)
  const models = new Map(),
    root = document.getElementById('ops')
  let zoom = 1,
    target = 1,
    yaw = 0.48,
    tilt = 0.48,
    gesture,
    active,
    key
  function reset() {
    zoom = target = 1
    yaw = s.hqTab === 'exhibit' ? 0.22 : 0.51
    tilt = s.hqTab === 'exhibit' ? 0.19 : 0.49
  }
  root.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('[data-spin]')
    if (!handle || s.modal || e.button !== 0) return
    gesture = { x: e.clientX, y: e.clientY, yaw, tilt }
    handle.setPointerCapture(e.pointerId)
  })
  root.addEventListener('pointermove', (e) => {
    if (!gesture) return
    yaw = gesture.yaw + (gesture.x - e.clientX) * 0.011
    tilt = clamp(gesture.tilt + (e.clientY - gesture.y) * 0.006, 0.025, 1.36)
  })
  root.addEventListener('lostpointercapture', () => (gesture = null))
  root.addEventListener('dblclick', (e) => {
    if (e.target.closest('[data-spin]')) reset()
  })
  root.addEventListener(
    'wheel',
    (e) => {
      if (e.target.closest('[data-spin]')) {
        e.preventDefault()
        target = clamp(target + e.deltaY * 0.00094, 0.43, 1.45)
      }
    },
    { passive: false },
  )
  return {
    draw(dt) {
      const display = s.hqTab === 'exhibit',
        next = display ? s.piece || 'watch' : hqChoice(s)
      if (key !== next) {
        if (active) active.visible = false
        key = next
        if (!models.has(key)) {
          const o = group(scene)
          if (display) collectible(o, key, m)
          else room(o, key, m)
          models.set(key, o)
        }
        active = models.get(key)
        active.visible = true
        reset()
      }
      const rect = root.querySelector('[data-spin]').getBoundingClientRect()
      zoom = damp(zoom, target, 10, dt)
      const w = innerWidth,
        h = innerHeight,
        center = display ? 1.06 : 0.77
      const size = display ? 3.85 : 6.47
      const length =
        ((zoom * size) / (2 * Math.tan((14 * pi) / 180))) *
        Math.max(h / rect.width, ((display ? 1 : 0.83) * h) / (rect.height * 0.7))
      camera.position.set(
        length * Math.cos(tilt) * Math.sin(yaw),
        center + length * Math.sin(tilt),
        length * Math.cos(tilt) * Math.cos(yaw),
      )
      camera.lookAt(0, center, 0)
      camera.setViewOffset(
        w,
        h,
        w * 0.5 - rect.x - rect.width * 0.5,
        h * 0.5 - rect.y - rect.height * 0.542,
        w,
        h,
      )
      render.draw({ scene, camera, focus: length + 1.9 })
    },
  }
}
