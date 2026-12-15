import { archiveShafts } from './blueprints.js'
import { depth } from './basin.js'

const pi = Math.PI

// The two landings face opposite directions. Solid foundations separate the
// stairwells from the stacks. Gaps below the north hall open into two galleries.
export function floodArchive({ B, C, L, S, stair, floor, table }) {
  const D = depth
  const wall = (x, z, w, d, m = 'slab') => S(x, D, z, w, 5.65, d, m)
  floor(-39, 39, -133, -105, D, 'floor')
  wall(0, -132.9, 78, 0.2)
  function arch(x, z, w, text, color = 'teal') {
    S(x, D + 3.46, z, w, 2.18, 0.38, 'slab')
    B(x, D + 3.91, z, w, 0.83, 0.61, color)
    for (const s of [-1, 1]) {
      B(x + s * (w * 0.5 - 0.08), D + 1.82, z, 0.17, 3.64, 0.57, 'steel')
      B(x + s * (w * 0.5 - 0.08), D + 1.5, z, 0.19, 0.69, 0.6, color)
      L(x, D + 3.91, z + s * 0.32, w - 0.34, 0.61, text, color, s > 0 ? 0 : pi)
    }
    B(x, D + 3.42, z, w - 0.43, 0.1, 0.13, 'light')
  }
  function rack(x, z, len = 6) {
    S(x, D, z, 1.43, 3.19, len, 'teal')
    for (const s of [-1, 1]) {
      for (let j = 0; j < 5; j++) {
        const y = D + 0.52 + j * 0.572
        B(x + 0.74 * s, y, z, 0.081, 0.491, len - 0.15, j === 3 ? 'wood' : 'steel')
        const n = Math.floor(len / 0.78)
        for (let k = 0; k < n; k++) {
          const u = z + len * ((k + 0.5) / n - 0.5)
          B(x + 0.8 * s, y, u, 0.07, 0.43, len / n - 0.05, (k + j) % 4 ? 'sage' : 'teal')
          B(x + 0.85 * s, y + 0.044, u, 0.06, 0.119, 0.256, 'linen')
          B(x + 0.852 * s, y - 0.124, u, 0.069, 0.042, 0.185, 'black')
        }
      }
      B(x, D + 1.65, z + s * (len / 2 + 0.02), 1.53, 3.33, 0.11, 'steel')
    }
    B(x, D + 3.24, z, 1.64, 0.12, len + 0.1, 'gold')
  }

  for (const { x, top, foot, dir, id, name } of archiveShafts) {
    const s = Math.sign(x)
    wall(38.91 * s, -119, 0.18, 28)
    wall(30 * s, -105.11, 18, 0.22)
    wall(15.5 * s, -105.11, 11, 0.22)
    wall(s * 30, -120, 0.28, 15)
    for (const t of [-1, 1]) {
      S(x + t * 1.99, D, -120, 0.18, 7.03, 12.08, 'slab')
      B(x + t * 1.98, 1.06, -120, 0.26, 0.13, 12.24, 'gold')
      B(x + t * 1.94, 1.73, top, 0.235, 3.46, 0.27, 'teal')
      B(x + t * 1.918, 1.08, top, 0.24, 0.8, 0.291, 'gold')
      L(x, 3.18, top + 0.17 * t, 3.61, 0.61, 'B1   ↓   水文档案库', 'blue', t > 0 ? 0 : pi)
      L(x, -2.41, foot + 0.183 * t, 3.54, 0.61, '↑    ' + id + '   /   ' + name, 'green', t > 0 ? 0 : pi)
    }
    stair(x, D, foot, dir, 6, 12, 3.8)
    S(x, 0, foot, 4, 1.07, 0.18, 'teal')
    B(x, 1.11, foot, 4.22, 0.11, 0.27, 'gold')
    B(x, 3.18, top, 4.01, 0.84, 0.318, 'blue')
    B(x, 2.74, top, 3.53, 0.06, 0.217, 'light')
    B(x, -2.41, foot, 3.82, 0.89, 0.32, 'teal')
    for (let j = 0; j < 2; j++) {
      const z = foot + dir * (1 + j * 3)
      B(x, -0.83, z - dir * 1.98, 3.6, 0.093, 0.24, j ? 'steel' : 'light')
    }
    for (const z of [-130, -109]) {
      B(26 * s, -1.69, z, 0.081, 2.6, 0.081, 'steel')
      B(26 * s, -2.7, z, 0.23, 0.79, 4.2, 'teal')
      L(
        26 * s - 0.128 * s,
        -2.7,
        z,
        4,
        0.61,
        (s < 0 ? '←    01   ' : '03    →   ') + name,
        'teal',
        (-s * pi) / 2,
      )
      C(33 * s, -1.21, z, 0.218, 10.6, 'gold', 'x')
      for (const k of [22, 34]) B(k * s, -0.56, z, 3.6, 0.11, 0.31, 'light')
    }
    wall(s * 21, -117, 12, 0.23)
    for (const a of [16, 25.5]) B(a * s, -3.14, -117.18, 1.1, 4.08, 0.26, 'teal')
    for (const a of [17.22, 21.67, 26.12]) rack(a * s, -123.51, 5.73)
    for (const j of [1, 2, 3]) {
      const a = s * (14.3 + j * 4.44)
      S(a, D, -110.51, 1.69, 1.44, 3, 'steel')
      B(a, -4.53, -110.51, 1.74, 0.14, 3.15, 'wood')
      for (const o of [-1, 0, 1]) B(a, -5.31, -110.51 + o, 1.73, 1.17, 0.8, o ? 'sage' : 'teal')
    }
    wall(12 * s, -121, 0.24, 15)
    B(12 * s, -4.53, -121, 0.302, 0.35, 15, 'rust')
    arch(8 * s, -105, 4, '17    /    水文档案', 'blue')
    floor(s < 0 ? -10 : 6, s < 0 ? -6 : 10, -105, -89, D, 'checker')
    for (const u of [6, 10]) {
      wall(s * u, -97, 0.21, 16)
      B(s * u, -4.54, -97, 0.26, 0.32, 16, 'blue')
    }
    for (let j = 0; j < 4; j++) {
      const z = -91 - j * 4
      B(8 * s, -0.93, z, 3.8, 0.98, 0.36, 'steel')
      B(8 * s, -1.47, z, 2.8, 0.13, 0.21, 'light')
      for (const k of [-1, 1]) B(s * 8 + k * 1.81, -3.23, z, 0.19, 5.38, 0.27, 'steel')
      C(8 * s, -1.21, z, 0.142, 3.51, 'teal', 'x')
      B(8 * s, -5.969, z, 1.47, 0.05, 0.07, 'gold')
    }
    arch(8 * s, -89, 4, s < 0 ? '01   ↑    总署' : '03   ↑    档案', 'teal')
    rack(7.6 * s, -119.83, 8.26)
    S(4.12 * s, D, -128, 3.36, 2.18, 1.34, 'steel')
    B(4.12 * s, -4.05, -127.27, 2.71, 0.21, 0.096, 'gold')
    for (const j of [-1, 1]) {
      B(4.12 * s + j * 0.74, -4.96, -127.28, 1.28, 1.44, 0.08, 'teal')
      for (const i of [-1, 0, 1]) B(4.12 * s + j * 0.74, -5.01 + i * 0.38, -127.19, 0.72, 0.081, 0.096, 'black')
    }
    for (const k of [4.6, 14, 23, 29]) C(s * k, -1.04, -119, 0.183, 27, 'blue', 'z')
    for (const z of [-132, -126, -112, -106]) {
      B(0, -1.05, z, 57, 1.17, 0.47, 'slab')
      for (const u of [4, 13, 22]) B(u * s, -1.69, z, 3.56, 0.11, 0.29, 'light')
    }
  }
  wall(0, -105.11, 12, 0.22)
  L(0, -2.89, -105.263, 6.8, 1.11, 'B1   /   北线引水廊', 'blue', pi)
  B(0, -3.21, -132.71, 9.11, 3.17, 0.39, 'teal')
  L(0, -3.24, -132.498, 8.43, 1.3, '17   水  文  档  案  库', 'teal')
  // A physical contour model on the research table.
  S(0, D, -119, 5.77, 1.02, 3.46, 'teak')
  B(0, -4.946, -119, 6.11, 0.16, 3.65, 'ivory')
  B(0, -4.841, -119, 5.83, 0.064, 3.39, 'teal')
  table?.()
  for (const s of [-1, 1]) {
    B(0, -4.772, -119 + s * 1.719, 5.99, 0.157, 0.081, 'bronze')
    B(2.948 * s, -4.772, -119, 0.088, 0.157, 3.44, 'bronze')
    B(0, -5.285, -119 + s * 1.738, 3.72, 0.42, 0.065, 'teal')
    L(0, -5.282, -119 + s * 1.778, 3.63, 0.31, '17   /   北 岸 物 资 台 账', 'teal', s > 0 ? 0 : pi)
    for (const k of [-1, 1]) {
      B(2.46 * k, -5.46, -119 + s * 1.752, 0.69, 0.74, 0.072, 'steel')
      for (let n = 0; n < 5; n++)
        B(2.46 * k, -5.24 - n * 0.113, -119 + s * 1.796, 0.48, 0.045, 0.02, n === 0 ? 'aqua' : 'black')
    }
    for (let j = -4; j <= 4; j++) {
      B(j * 0.583, -4.77, -119 + s * 1.762, 0.026, 0.065, 0.015, 'cream')
    }
    B(0, -5.955, -119 + s * 2.99, 8.61, 0.039, 0.062, 'gold')
    B(4.3 * s, -5.955, -119, 0.062, 0.039, 6.01, 'gold')
    for (const k of [-1, 1]) {
      B(7.6 * s, -3.87, -119.83 + 4.21 * k, 1.43, 0.91, 0.05, 'blue')
      L(7.6 * s, -3.87, -119.83 + 4.25 * k, 1.26, 0.575, s < 0 ? '01 / A' : '03 / B', 'blue', k > 0 ? 0 : pi)
    }
  }
  B(0, -1.43, -119, 6.5, 0.39, 3.92, 'teal')
  for (let j = -1; j <= 1; j++) B(0, -1.644, -119 + j * 0.76, 5.33, 0.087, 0.22, 'light')
}
