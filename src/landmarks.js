import { blocks, level } from './basin.js'

export function landmarks({ B, S, C, L, asset }) {
  const pi = Math.PI
  for (const [x, z, w, d, id, , n, use, tone, roof] of blocks) {
    const y = n * level
    // Keep the two stair landings, roof-level paths and equipment cases clear.
    if (!roof && use === 'shop') {
      for (let j = -1; j <= 1; j++) {
        B(x, y + 1.61, z + j * 6.6, w - 0.4, 0.23, 6.91, 'teal', 0, 0.4)
        B(x, y + 1.49, z + j * 6.6 - 3.15, w - 0.48, 2.6, 0.15, 'glass')
        for (let i = -w / 2 + 1; i < w / 2; i += 3.9)
          B(x + i, y + 1.49, z + j * 6.6 - 3.29, 0.16, 2.61, 0.24, 'steel')
      }
    } else if (!roof) {
      for (let j = -3; j <= 3; j++)
        for (const s of [-1, 1]) {
          B(x + j * 3.5, y + 1.29, z + s * 6.8, 3.46, 0.18, 6.85, 'steel', 0, -0.26)
          for (let k = -1; k <= 1; k++)
            B(x + j * 3.5 + k * 1.12, y + 1.39, z + s * 6.8, 1.03, 0.14, 6.69, 'glass', 0, -0.26)
          B(x + j * 3.5, y + 0.98, z + s * 6.8 + 2, 0.207, 1.96, 0.203, 'steel')
        }
    } else if (['31', '06', '33', '12'].includes(id)) {
      const m = x + 8.6
      for (let i = 0; i < 3; i++) {
        const cx = m - i * 2.31,
          h = 10.7 - i * 2
        C(cx, y + h * 0.5, z - 7, 1.03, h, 'cement')
        S(cx, y, z - 7, 1.95, h, 1.95, null)
        for (let j = 0; j < 3; j++) C(cx, y + h - 0.78 - j * 2.11, z - 7, 1.05, 1.16, 'rust')
        C(cx, y + h + 0.05, z - 7, 1.09, 0.19, 'black')
        C(cx, y + h + 0.21, z - 7, 0.15, 0.19, 'beacon')
        for (let j = 0; j < 14; j++) B(cx, y + 0.4 + j * 0.43, z - 5.92, 0.52, 0.064, 0.13, 'steel')
      }
    } else if (id === '21') {
      for (const [w, h] of [
        [3.4, 1.14],
        [1.14, 3.4],
      ])
        B(x + 6, y + 0.94, z + 12, w, h, 0.74, 'beacon')
      for (let i = 0; i < 36; i++) {
        const a = (i * pi) / 18
        B(x - 3 + 3.72 * Math.sin(a), y + 0.055, z + 4.3 + 3.72 * Math.cos(a), 0.68, 0.024, 0.23, 'cream', a)
      }
      for (const j of [-1, 1]) B(x - 3 + j * 1.05, y + 0.052, z + 4.3, 0.49, 0.019, 3.46, 'gold')
      B(x - 3, y + 0.052, z + 4.3, 2.13, 0.019, 0.49, 'gold')
    } else if (['01', '03', '61'].includes(id)) {
      const cx = id === '01' ? x - 2 : x
      const l = id === '01' ? 16 : 12
      const z0 = z - 7.63
      S(cx, y, z0, l, 2.39, 3.52, 'glass')
      B(cx, y + 2.55, z0, l + 0.66, 0.34, 4.42, tone)
      B(cx, y + 2.96, z0, l + 0.66, 0.51, 4.42, 'slab')
      for (let j = -l / 2; j <= l / 2; j += 2) B(cx + j, y + 1.27, z0, 0.17, 2.55, 3.73, 'steel')
      if (id === '01') {
        B(cx, y + 4.93, z0, 3.7, 3.5, 3.84, 'teal')
        L(cx, y + 4.98, z0 + 1.96, 3.48, 2.6, '01', 'gold')
        C(cx, y + 8.22, z0, 0.13, 3.56, 'cream')
        C(cx, y + 10.02, z0, 0.25, 0.4, 'beacon')
      }
    }
  }
  // Lattice line towers and sagging conductors along the eastern edge.
  for (const x of [169]) {
    const sites = [-142, -85, -40, 5, 57, 98, 144]
    for (const [index, z] of sites.entries()) {
      for (const s of [-1, 1]) {
        for (const t of [-1, 1]) {
          B(x + 1.64 * s, 13, z + 1.64 * t, 0.27, 26, 0.27, 'steel')
          S(x + 1.64 * s, 0, z + 1.64 * t, 0.66, 1.74, 0.66, 'cement')
        }
        for (let j = 0; j < 8; j++) {
          B(x, 1.65 + j * 3.23, z + 1.64 * s, 0.14, 4.57, 0.16, 'steel', 0, 0, j % 2 ? -0.79 : 0.79)
          B(x + s * 1.64, 1.65 + j * 3.23, z, 0.16, 4.57, 0.14, 'steel', 0, j % 2 ? 0.79 : -0.79)
          B(x, 3.24 + j * 3.23, z + 1.64 * s, 3.43, 0.16, 0.16, j % 2 ? 'rust' : 'steel')
        }
        for (const y of [21, 25]) {
          B(x, y, z + s * 1.66, 12.1, 0.46, 0.34, 'rust')
          B(x + s * 3.61, y - 1.3, z, 0.21, 4.98, 0.21, 'steel', 0, 0, -s * 0.99)
          C(x + s * 5.5, y - 0.94, z, 0.14, 1.53, 'cream')
          if (index === 0) continue
          const len = z - sites[index - 1]
          const sag = (u) => y - 1.63 - 12 * u * (1 - u)
          for (let j = 0; j < 12; j++) {
            const a = sag(j / 12),
              b = sag((j + 1) / 12)
            B(
              x + s * 5.5,
              (a + b) / 2,
              z - len + ((j + 0.5) * len) / 12,
              0.047,
              0.047,
              Math.hypot(len / 12, b - a) + 0.02,
              'black',
              0,
              -Math.atan2(b - a, len / 12),
            )
          }
        }
      }
      B(x, 26.22, z, 3.67, 0.61, 3.67, 'cream')
      C(x, 26.68, z, 0.22, 0.41, 'beacon')
    }
  }
  // Passenger platform with a pitched canopy and rail signs over the southern siding.
  for (const x of [-141, -76, 43]) {
    B(x, 0.03, 139.3, 31, 0.1, 3.3, 'slab')
    B(x, 0.091, 140.6, 31, 0.04, 0.27, 'gold')
    for (let j = -2; j <= 2; j++) {
      S(x + j * 7, 0, 139.75, 0.26, 4.51, 0.33, 'steel')
      for (const s of [-1, 1]) B(x + j * 7, 3.81, 139.75 + s * 0.95, 0.21, 0.16, 2.29, 'steel', 0, -s * 0.55)
    }
    for (let s of [-1, 1]) B(x, 4.68, 139.75 + s * 1.79, 31.43, 0.16, 3.9, 'teal', 0, -s * 0.21)
    L(x, 3.66, 138.9, 5.23, 1.09, x === -141 ? '←   D    /    撤离' : '南线    /   RAIL  41', 'teal', pi)
    for (const s of [-1, 1]) {
      B(x + s * 4, 0.57, 139.5, 3.19, 0.14, 0.61, 'wood')
      B(x + s * 4, 0.93, 139.86, 3.19, 0.58, 0.1, 'wood')
      for (const t of [-1, 1]) B(x + s * 4 + t * 1.22, 0.31, 139.5, 0.11, 0.57, 0.6, 'steel')
    }
  }
  // Parallel plant pipes over the two east-west service routes.
  for (const [a, b, z] of [
    [-159, -42, -49],
    [50, 148, -46],
    [-98, -33, 52],
    [42, 108, 35],
  ]) {
    for (let i = 0; i < 3; i++) C((a + b) / 2, 5.95, z + i * 0.85, 0.36, b - a, i === 1 ? 'rust' : 'steel', 'x')
    const num = Math.ceil((b - a) / 14)
    for (let j = 0; j <= num; j++) {
      const x = a + ((b - a) * j) / num
      S(x, 0, z + 0.85, 0.56, 5.45, 0.62, 'cement')
      B(x, 5.39, z + 0.85, 0.82, 0.35, 3.34, 'teal')
      B(x, 0.42, z + 0.85, 0.72, 0.84, 0.87, 'steel')
      for (let k = 0; k < 3; k++) C(x, 5.95, z + k * 0.85, 0.45, 0.17, 'cream', 'x')
    }
  }
  for (const [x, z, w] of [
    [-55, -38, 1],
    [-53, -14, 1],
    [-58, 28, 1],
    [51, -28, 1],
    [52, 21, 1],
    [-157, 67, 1],
    [9, 69, 1],
    [-60, 91, 1],
    [-18, 121, 1],
    [-130, -78, 1],
  ]) {
    for (const j of [-1, 0, 1]) {
      const v = z + j * 2.43,
        u = x + Math.sin(4 * j + z) * 1.15
      asset('namaqualand_rocks_01', u, -0.16, v, 18 + 4 * j, 1 + j * 0.18, (j + 2) % 4)
      asset('shrub_03', u - 1.45, 0.01, v, 2.41, j * 1.63, (j + 1) % 4)
      S(u, 0, v, w * 2.61, 1.34, 2.38, null)
    }
  }
}
