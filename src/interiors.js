import { localFrame, lantern } from './oasis.js'
import { level } from './basin.js'
import { atrium, planOf } from './blueprints.js'

const sides = [-1, 1]
const pi = Math.PI

function desk(g, x, y, z, tone, monitor = true) {
  const { B, S, panel } = g
  S(x, y, z, 3.51, 1.032, 1.08, 'teak')
  B(x, y + 0.57, z + 0.555, 3.42, 0.81, 0.063, tone)
  panel(x, y + 1.045, z, 3.72, 0.108, 1.164, 'ivory')
  B(x, y + 0.179, z + 0.585, 3.41, 0.06, 0.064, 'bronze')
  B(x, y + 0.99, z + 0.58, 3.31, 0.032, 0.05, 'lantern')
  if (monitor) {
    B(x - 0.61, y + 1.321, z, 0.063, 0.46, 0.145, 'steel')
    panel(x - 0.61, y + 1.603, z, 0.834, 0.512, 0.092, 'black')
    B(x - 0.61, y + 1.603, z - 0.047, 0.773, 0.459, 0.014, 'screen')
    B(x - 0.61, y + 1.115, z - 0.316, 0.511, 0.033, 0.162, 'black')
    for (let i = 0; i < 4; i++)
      B(x + 0.726, y + 1.125 + i * 0.069, z - 0.16, 0.54, 0.066, 0.45, i % 2 ? 'cream' : tone, i * 0.08 - 0.11)
  }
}
function benches(g, x, y, z, tone, n = 3) {
  const { B, S, panel } = g
  const w = 0.776 * n
  S(x, y, z, w, 0.84, 1, null)
  B(x, y + 0.293, z, w, 0.135, 0.159, 'steel')
  for (const k of sides) {
    B(x + k * w * 0.367, y + 0.16, z, 0.091, 0.318, 0.11, 'steel')
    B(x + k * w * 0.367, y + 0.044, z, 0.141, 0.083, 0.737, 'steel')
  }
  for (let i = 0; i < n; i++) {
    const tx = x + 0.776 * (i - (n - 1) * 0.5)
    panel(tx, y + 0.471, z, 0.692, 0.141, 0.71, tone)
    panel(tx, y + 0.824, z - 0.371, 0.69, 0.727, 0.128, tone, 0, -0.18)
    B(tx, y + 0.529, z - 0.311, 0.17, 0.562, 0.121, 'steel')
    B(tx - 0.38, y + 0.669, z, 0.052, 0.08, 0.482, 'aluminum')
  }
}
function planter(g, x, y, z, r, tone) {
  const { C, S, bush } = g
  S(x, y, z, r * 1.7, 0.71, r * 1.7, null)
  C(x, y + 0.319, z, r * 0.93, 0.633, tone)
  C(x, y + 0.64, z, r, 0.13, 'ivory')
  C(x, y + 0.714, z, r * 0.845, 0.04, 'drift')
  for (let j = 0; j < 5; j++)
    bush(
      x + Math.sin(j * 1.257) * r * 0.49,
      y + 0.65,
      z + Math.cos(j * 1.257) * r * 0.49,
      r * 1.319,
      r * (0.66 + 0.52 * Math.sin(8.8 * j) ** 2),
      j % 3,
    )
}
function orrery(g, top, style) {
  const { C, S, B, L } = g
  for (const [y, r, h, m] of [
    [0.18, 1.84, 0.36, 'sandstone'],
    [0.41, 1.693, 0.147, 'bronze'],
    [0.616, 1.498, 0.28, 'ivory'],
    [0.782, 1.402, 0.063, 'aqua'],
    [0.89, 1.211, 0.16, 'teal'],
  ])
    C(0, y, 0, r, h, m)
  S(0, 0, 0, 3, 0.971, 3, null)
  for (const s of sides)
    L(
      0,
      0.573,
      s * 1.499,
      1.53,
      0.269,
      style === '01' ? '水  务  总  署' : '北  岭  天  文  台',
      'teal',
      s > 0 ? 0 : pi,
    )
  // Brass meridian and suspended latitude bands around the hydraulic dial.
  const cy = 3.224
  C(0, (top + cy) * 0.5, 0, 0.069, top - cy, 'bronze')
  C(0, 2.021, 0, 0.188, 2.23, 'bronze')
  for (let j = 0; j < 3; j++) {
    const f = g.frame(0, 0, j * 1.047 + 0.31)
    const count = 32,
      r = 1.673 + j * 0.186
    for (let i = 0; i < count; i++) {
      const t = (i * 2 * pi) / count
      f.B(
        Math.sin(t) * r,
        cy + Math.cos(t) * r,
        0,
        2 * r * Math.tan(pi / count) + 0.015,
        0.104,
        0.127,
        i % 8 ? 'bronze' : 'lantern',
        0,
        0,
        -t,
      )
    }
  }
  for (let j = -6; j <= 6; j++) {
    const radius = Math.sqrt(49 - j * j) * 0.137
    C(0, cy + j * 0.136, 0, radius, 0.145, j === 0 ? 'lantern' : 'teal')
  }
  for (let j = 0; j < 18; j++) {
    const a = (j * pi) / 9,
      u = 2.41 * Math.sin(a),
      v = 2.41 * Math.cos(a)
    const y = top - 0.759 - 0.45 * Math.sin(a * 3) - 0.28 * Math.sin(a) + 0.29 * Math.cos(a * 2)
    C(u, (y + top) * 0.5, v, 0.023, top - y, 'steel')
    C(u, y - 0.351, v, 0.066, 0.73, 'lantern')
  }
}
function turbine(g, top) {
  const { B, C, S, L } = g
  S(0, 0, 0, 3.67, 2.612, 3.67, null)
  for (const [h, r, d, m] of [
    [0.21, 2.178, 0.42, 'slab'],
    [0.52, 1.9, 0.21, 'gold'],
    [1.196, 1.823, 1.24, 'teal'],
    [1.89, 1.966, 0.179, 'steel'],
    [2.11, 1.633, 0.29, 'blue'],
    [2.332, 1.52, 0.16, 'aluminum'],
    [2.61, 0.92, 0.51, 'teal'],
    [2.92, 0.571, 0.19, 'steel'],
  ])
    C(0, h, 0, r, d, m)
  C(0, (top + 2.96) * 0.5, 0, 0.37, top - 2.96, 'aluminum')
  S(0, 2.62, 0, 0.69, top - 2.62, 0.69, null)
  for (let i = 0; i < 32; i++) {
    const t = (i * pi) / 16
    B(Math.sin(t) * 1.88, 1.2, Math.cos(t) * 1.88, 0.095, 1.18, 0.148, 'steel', t)
    C(Math.sin(t) * 1.765, 2.031, Math.cos(t) * 1.765, 0.07, 0.11, 'black')
  }
  for (const s of sides) {
    B(0, top - 0.559, s * 1.71, 11, 0.75, 0.464, 'gold')
    B(0, top - 1.04, s * 1.71, 11, 0.131, 0.634, 'steel')
    L(0, top - 0.582, s * 1.961, 3.53, 0.468, '水电机组   /   17', 'teal', s < 0 ? pi : 0)
  }
  C(0, top - 0.711, 0, 1.273, 1.53, 'teal')
  C(0, top - 1.452, 0, 1.334, 0.14, 'gold')
}
function crane(g, a, ceiling) {
  const { B, S, C, L } = g
  const x = -1.56
  for (const s of sides) {
    B(0, ceiling - 0.928, s * 2.14, a * 2 + 1, 0.76, 0.24, 'gold')
    for (const t of sides) B(0, ceiling - 0.928 + t * 0.395, s * 2.14, a * 2 + 1, 0.102, 0.55, 'steel')
    for (let j = -4; j <= 4; j++)
      B(j * 1.061, ceiling - 0.92, s * 2.292, 0.191, 0.88, 0.051, 'black', 0, 0, -0.476)
    B(x, ceiling - 1.44, s * 1.121, 3, 0.28, 1.724, 'steel')
    C(x, ceiling - 1.767, s * 1.23, 0.414, 2.31, 'gold', 'x')
    B(x, ceiling - 1.73, s * 1.73, 2.38, 0.476, 0.08, 'steel')
    L(x, ceiling - 1.73, s * 1.782, 2.24, 0.36, '天车   /   6.5 t', 'gold', s < 0 ? pi : 0)
    for (const t of sides) {
      C(x + t * 0.87, (ceiling - 1.68 + 3.42) * 0.5, s * 0.911, 0.037, ceiling - 1.68 - 3.42, 'black')
      B(x + t * 1.186, 2.568, s * 0.929, 0.131, 1.681, 0.164, 'gold')
    }
  }
  S(x, 0, 0, 3.33, 1.59, 2.28, 'steel')
  B(x, 1.648, 0, 3.36, 0.124, 2.31, 'black')
  S(x, 1.71, 0, 2.86, 1.69, 1.82, 'blue')
  for (const s of sides) {
    B(x, 3.394, s * 0.931, 2.92, 0.147, 0.134, 'gold')
    for (let j = -3; j <= 3; j++) B(x + 0.32 * j, 2.56, s * 0.916, 0.094, 1.423, 0.12, 'teal')
    L(x, 1.013, s * 1.156, 2.169, 0.41, '机组备件   /   17', 'teal', s < 0 ? pi : 0)
  }
}
function terminal(g, top) {
  const { B, L } = g
  for (const s of sides) {
    benches(g, -3.6 * s, 0, s * 0.815, 'teal', 5)
    for (let j = 0; j < 2; j++)
      B(s * 2.36, top * 0.5 + 2.13, j * 0.282 - 0.141, 0.094, top - 4.26, 0.09, 'steel')
    B(0, 5.432, s * 0.175, 6.868, 2.348, 0.283, 'black')
    for (const [j, text] of [
      '南湾客运  /  DEPARTURES',
      '01    东湖  ·  09:30    1 号口',
      '02    枫溪  ·  10:25    3 号口',
      '03    西峡  ·  13:45    2 号口',
    ].entries()) {
      L(0, 6.211 - 0.524 * j, s * 0.34, 6.56, 0.46, text, j === 0 ? 'blue' : 'black', s > 0 ? 0 : pi)
    }
    B(0, 4.174, s * 0.157, 6.83, 0.114, 0.288, 'lantern')
  }
}

function gallery(api, g, x, z, y, tone, id, well) {
  const { kind, a, b, levels } = well
  const { B, S, C, L } = g
  const top = levels * level - 0.26
  const industrial = kind === 'turbine' || kind === 'gantry'
  const trim = industrial ? 'gold' : kind === 'garden' ? 'teak' : 'bronze'
  for (const s of sides) {
    for (const t of sides) {
      const u = s * (a + 0.278),
        v = t * (b + 0.277)
      S(u, y, v, 0.486, level, 0.47, industrial ? 'steel' : 'ivory')
      B(u, y + 1.084, v, 0.516, 0.286, 0.522, tone)
      B(u, y + 0.197, v, 0.523, 0.409, 0.528, trim)
      B(u, y + 3.765, v, 0.679, 0.383, 0.644, trim)
      if (!industrial) B(u, y + 2.016, v - t * 0.241, 0.111, 2.462, 0.036, 'lantern')
    }
    // The top ring is carried by the outside columns on all levels.
    B(0, y + 3.791, s * (b + 0.226), a * 2 + 0.47, 0.542, 0.456, trim)
    B(s * (a + 0.226), y + 3.791, 0, 0.456, 0.542, 2 * b + 0.47, trim)
    B(0, y + 3.44, s * (b + 0.226), a * 2 + 0.27, 0.08, 0.137, 'light')
    if (y) {
      api.rail(x, y, z + s * (b + 0.029), a * 2 + 0.46, true, trim)
      api.rail(x + s * (a + 0.029), y, z, 2 * b + 0.03, false, trim)
      B(0, y + 0.151, s * (b + 0.029), a * 2 + 0.22, 0.284, 0.12, tone)
      B(s * (a + 0.029), y + 0.151, 0, 0.12, 0.284, 2 * b + 0.12, tone)
      if (!industrial) {
        for (let j = -Math.floor(a / 0.36); j <= Math.floor(a / 0.36); j++)
          B(0.35 * j, y + 0.672, s * (b + 0.029), 0.043, 0.738, 0.063, trim)
        for (let j = -Math.floor(b / 0.36); j <= Math.floor(b / 0.36); j++)
          B(s * (a + 0.029), y + 0.672, 0.35 * j, 0.063, 0.738, 0.04, trim)
      }
      if (kind === 'garden' || kind === 'lanterns')
        g.vine(0, y + 0.306, s * (b - 0.073), a * 1.24, 1.273, s < 0 ? 0 : pi)
    }
  }
  if (y) return
  if (kind === 'orbits') orrery(g, top, id)
  if (kind === 'gantry') crane(g, a, top)
  if (kind === 'terminal') terminal(g, top)
  if (kind === 'turbine') turbine(g, top)
  if (kind === 'garden') {
    planter(g, 0, 0, 0, 1.69, 'teak')
    if (id === '51') g.palm(0, 0.716, 0, 6.72)
    else for (const s of sides) benches(g.frame(s * 2.56, 0, (s * pi) / 2), 0, 0, 0, 'mint')
    for (const s of sides) {
      B(s * 2.42, top - 0.614, 0, 0.189, 1.228, 3.6, 'teak')
      B(s * 2.42, top - 1.25, 0, 0.24, 0.111, 3.45, 'light')
    }
  }
  if (kind === 'lanterns') {
    for (let i = -2; i <= 2; i++) {
      const u = i * 1.19,
        v = 1.97 * Math.sin(i * 2),
        h = 4.7 + Math.cos(i * 2.36) * 1.39
      C(u, 0.5 * (h + top), v, 0.034, top - h, 'bronze')
      lantern(g, u, h - 0.282, v, 0.311)
    }
    planter(g, 0, 0, 0, 1.44, 'mosaic')
  }
  for (const s of sides) {
    const side = g.frame(0, s * (b + 0.184), s > 0 ? 0 : pi)
    side.L(
      0,
      3.779,
      0.252,
      3.56,
      0.422,
      id === '01' ? '01    /    流域展厅' : id === '77' ? '问  询    ·    乘  车' : '中  庭    /    01',
      tone,
    )
    B(0, 0.018, s * (b - 0.27), 2 * a, 0.013, 0.093, trim)
  }
}

function cabinet(g, x, y, z, tone, archive) {
  const { S, B, L } = g
  S(x, y, z, 1.212, 2.673, 4.94, archive ? 'drift' : 'steel')
  for (const s of sides) {
    for (let j = 0; j < 5; j++) {
      B(x + 0.644 * s, y + 0.443 + 0.469 * j, z, 0.083, 0.392, 4.84, archive ? 'teak' : 'black')
      for (let i = -3; i <= 3; i++) {
        if (archive) {
          B(
            x + s * 0.688,
            y + 0.474 + 0.469 * j,
            z + i * 0.67,
            0.09,
            0.31,
            0.618,
            (i + j) % 3 ? 'sage' : 'wood',
          )
          B(x + s * 0.738, y + 0.522 + 0.469 * j, z + i * 0.67, 0.022, 0.098, 0.23, 'ivory')
        } else {
          B(x + s * 0.731, y + 0.4 + 0.469 * j, z + i * 0.67, 0.154, 0.045, 0.59, 'aluminum')
          B(
            x + s * 0.695,
            y + 0.483 + 0.469 * j,
            z + 0.231 + i * 0.67,
            0.02,
            0.035,
            0.053,
            (i + j) % 7 ? 'aqua' : 'beacon',
          )
        }
      }
    }
    B(x, y + 1.34, z + s * 2.518, 1.28, 2.68, 0.18, tone)
    L(x, y + 1.857, z + s * 2.621, 1.063, 0.419, archive ? 'A  /  17' : 'BUS  03', 'teal', s < 0 ? pi : 0)
  }
  B(x, y + 2.721, z, 1.39, 0.127, 5.31, tone)
}
export function interior(api, building, f) {
  const [x, z, w, d, id, , , use, tone] = building
  const g = localFrame(api, x, z)
  const y = f * level
  const { B, S, L } = g
  const well = atrium(id, f)
  const plan = planOf(id, use, f)
  if (well) {
    gallery(api, g, x, z, y, tone, id, well)
    if (!f && plan === 'terminal') for (const s of sides) planter(g, s * 8.81, 0, -1.82 * s, 0.788, 'wood')
    if (!f && plan === 'orbits') desk(g, 6.79, 0, 1.62, tone)
    return
  }
  const flip = (Number(id) + f) % 2 === 0 ? -1 : 1
  for (const s of sides) {
    B(s * 2.78, y + 3.737, 0, 0.26, 0.416, d, 'slab')
    B(s * 2.288, y + 3.712, 0, 0.142, 0.079, d, 'steel')
    for (const t of sides) {
      const px = s * (w < 30 ? 2.52 : 2.84),
        pz = t * 3.92
      S(px, y, pz, 0.46, 3.94, 0.46, 'slab')
      B(px, y + 1.34, pz, 0.49, 0.358, 0.49, tone)
      B(px, y + 0.22, pz, 0.523, 0.46, 0.53, 'steel')
    }
    for (const j of [-1, 0, 1]) B(1.8 * s, y + 0.022, j * 6, 0.086, 0.012, 5.78, tone)
    B(0, y + 3.726, 3.086 * s, 3.744, 0.12, 0.29, 'light')
    B(5.69 * s, y + 3.76, 0, 4.372, 0.133, 0.301, 'light')
  }
  switch (plan) {
    case 'archive':
    case 'research':
      for (const s of sides) {
        if (!f && id === '03' && s === 1) continue
        const u = w * 0.18 * s
        cabinet(g, u, y, s * flip * 0.843, tone, plan === 'archive')
      }
      if (f === 2) desk(g, 0, y, -0.7, tone)
      break
    case 'clinic':
      desk(g, -1.3, y, -0.64, tone)
      desk(g.frame(0, 0, pi), 1.3, y, 1.88, 'teal')
      for (const s of sides) benches(g.frame(s * 5.91, -0.13, (-s * pi) / 2), 0, y, 0, 'teal', 4)
      break
    case 'inpatient':
    case 'house':
      for (const s of sides) {
        const z = s * flip * 1.687,
          u = 5.79 * s
        S(u, y, z, 4.157, 3.94, 0.244, 'ivory')
        B(u, y + 0.744, z, 4.18, 1.49, 0.273, 'teak')
        B(u, y + 1.487, z, 4.21, 0.068, 0.318, tone)
        L(
          u,
          y + 2.369,
          z - Math.sign(z) * 0.131,
          1.52,
          0.438,
          plan === 'house' ? '客  房  部' : '住  院  部',
          'teal',
          z > 0 ? pi : 0,
        )
        benches(g.frame(u, z - Math.sign(z) * 0.873, z > 0 ? pi : 0), 0, y, 0, tone)
      }
      break
    case 'shops':
    case 'office':
      for (const s of sides) {
        const f = g.frame(5.64 * s, s * flip * 1.43, s * flip > 0 ? pi : 0)
        desk(f, 0, y, 0, tone)
        for (const t of sides) f.B(1.7 * t, y + 1.945, 0, 0.085, 3.83, 0.085, 'steel')
        f.B(0, y + 2.974, 0, 3.63, 0.66, 0.781, 'teal')
        f.L(
          0,
          y + 2.974,
          0.4,
          3.24,
          0.5,
          plan === 'shops' ? (s > 0 ? '果  品  行' : '粮  油  行') : '服 务 台',
          'teal',
        )
      }
      break
    case 'loading':
    case 'stock':
      for (const s of sides) {
        const u = 4.61 * s,
          v = 1.77 * s * flip,
          h = s === flip ? 1.286 : 2.351
        S(u, y, v, 3.536, h, 1.668, s < 0 ? 'teak' : 'sage')
        for (const t of sides) B(u + t * 1.162, y + h * 0.5, v, 0.094, h + 0.057, 1.73, 'steel')
        L(u, y + h * 0.55, v - 0.844 * s * flip, 1.95, 0.393, '转 运   /   17', 'teal', s * flip === 1 ? pi : 0)
      }
      break
  }
  L(0, y + 0.035, -3.25, 2.423, 0.988, id + '    /    ' + (f + 1) + 'F', 'teal', 0, true)
}
