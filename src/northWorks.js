import { brace } from './industry.js'
import { localFrame } from './oasis.js'

const pi = Math.PI,
  sides = [-1, 1]

// The upper link lies above the northbound lane. It uses the other ends
// of the two stair cores, so the southern 2F bridge can be bypassed.
const crownX = 0.5,
  crownZ = -127.65
export const towerFaces = sides.map((s) => ({ x: crownX, z: crownZ + s * 2.57, y: 12.731, s }))
function clockLink(api) {
  const { B, C, S, L, floor } = api
  const h = 8.4,
    foot = -8,
    end = 9,
    len = end - foot,
    mid = (end + foot) / 2,
    z = crownZ
  floor(foot, end, z - 2.27, z + 2.27, h, 'checker')
  for (const s of sides) {
    const v = z + s * 2.144
    S(mid, h, v, len, 0.926, 0.241, 'teal')
    B(mid, h + 0.96, v, len, 0.091, 0.281, 'safety')
    B(mid, h - 0.318, v, len, 0.575, 0.278, 'steel')
    B(mid, h - 0.393, v + 0.148 * s, len, 0.149, 0.078, 'gold')
    B(mid, h + 3.168, v, len, 0.598, 0.286, 'teal')
    for (let i = 0; i <= 6; i++) {
      const x = mid + (i - 3) * 2.66
      S(x, h + 0.926, v, 0.175, 1.98, 0.184, 'steel')
      B(x, h + 1.74, v - s * 0.136, 0.162, 3.63, 0.122, 'bronze')
      B(x, h + 0.922, v, 0.31, 0.317, 0.318, 'steel')
      if (i === 6) continue
      if (i === 0 || i === 5) S(x + 1.33, h + 0.926, v, 2.52, 1.967, 0.113, 'glass')
      if (i === 1 || i === 4) {
        for (const u of sides)
          brace(
            api,
            [x + 1.33 + 1.21 * u, h + 0.923, v + 0.113 * s],
            [x + 1.33 - 1.21 * u, h + 2.927, v + 0.113 * s],
            0.122,
            'bronze',
          )
      }
    }
    for (let j = 0; j < 12; j++)
      B(mid + (j - 5.5) * 1.33, h + 2.777, v, 0.68, 0.099, 0.11, j % 2 ? 'teak' : 'ivory')
    // A pair of catenary ribs carry hangers for the clock box.
    const Y = (t) => 12.14 + 2.47 * (1 - t * t)
    for (let i = 0; i < 18; i++) {
      const a = i / 9 - 1,
        b = a + 1 / 9
      const x = mid + 8.5 * a
      brace(api, [x, Y(a), v], [mid + 8.5 * b, Y(b), v], 0.225, 'bronze', 0.249)
      if (i % 2 === 1) B(x, (Y(a) + 11.88) * 0.5, v, 0.081, Y(a) - 11.88, 0.11, 'steel')
    }
    B(mid, 12.924, v, 3.34, 3.31, 0.341, 'teal')
    for (let i = 0; i < 4; i++) {
      const a = (i + 0.5) * pi * 0.5
      B(
        mid + Math.cos(a) * 1.495,
        12.731 + Math.sin(a) * 1.495,
        v + s * 0.19,
        0.406,
        0.406,
        0.073,
        'bronze',
        0,
        0,
        a,
      )
    }
    B(mid, 14.608, v, 3.781, 0.216, 0.83, 'bronze')
    B(mid, 14.752, v, 3.473, 0.117, 0.713, 'gold')
    for (const [k, title] of [
      [-1, '水  务  总  署'],
      [1, '流  域  档  案'],
    ]) {
      const x = mid + 4.97 * k
      B(x, h - 0.497, v + s * 0.187, 5.451, 1.09, 0.216, 'steel')
      L(x, h - 0.482, v + s * 0.306, 5.284, 0.897, title, 'teal', s < 0 ? pi : 0)
      L(mid + k * 7.056, h + 1.54, v - 0.131 * s, 1.161, 0.511, k === 1 ? '03' : '01', 'teal', s < 0 ? 0 : pi)
    }
    B(mid, 11.825, v, len, 0.329, 0.414, 'safety')
  }
  B(mid, 11.787, z, len, 0.216, 4.43, 'teal')
  for (let i = -3; i <= 3; i++) {
    const x = mid + i * 2.66
    B(x, 11.63, z, 0.199, 0.337, 4.46, 'steel')
    B(x, 11.486, z, 0.173, 0.088, 1.631, 'light')
    B(x, h + 0.008, z, 0.037, 0.012, 4.18, 'steel')
  }
  for (const s of sides) {
    C(mid, 11.457, z + 0.941 * s, 0.064, len, 'safety', 'x')
    L(
      mid + 7.169 * s,
      h + 0.023,
      z,
      2.274,
      1.358,
      s === 1 ? '03   ›' : '01   ›',
      'blue',
      s > 0 ? pi * 0.5 : -pi * 0.5,
      true,
    )
  }
  for (const { x, y, z, s } of towerFaces) {
    for (const [offset, r, thick, m] of [
      [-0.163, 1.563, 0.194, 'bronze'],
      [-0.079, 1.474, 0.077, 'gold'],
      [-0.028, 1.421, 0.065, 'pearl'],
    ])
      C(x, y, z + offset * s, r, thick, m, 'z')
    for (let j = 0; j < 60; j++) {
      const a = (pi * j) / 30,
        big = j % 5 === 0,
        r = big ? 1.224 : 1.282
      B(
        x + r * Math.sin(a),
        y + r * Math.cos(a),
        z + 0.029 * s,
        big ? 0.082 : 0.024,
        big ? 0.289 : 0.115,
        0.052,
        big ? 'teal' : 'bronze',
        0,
        0,
        -a,
      )
    }
    C(x, y, z + s * 0.174, 0.108, 0.166, 'gold', 'z')
  }
}
function loadingBays(api) {
  const { B, S, C, L } = api
  // Rails around the crane mast are separated from the legs to allow
  // inspection underneath the deck. The drilled slab stays open above it.
  B(-30, -0.068, -141, 39, 0.155, 15.58, 'pavers')
  S(-26, 0, -142, 3.024, 0.622, 3.026, 'cement')
  B(-26, 0.63, -142, 2.92, 0.056, 2.92, 'steel')
  for (const s of sides) {
    for (const t of sides) {
      const x = -26 + s * 1.231,
        z = -142 + t * 1.193
      C(x, 0.72, z, 0.124, 0.199, 'bronze')
    }
    for (let i = -4; i <= 4; i++)
      B(-26 + i * 0.321, 0.36, -142 + 1.519 * s, 0.137, 0.422, 0.03, 'gold', 0, 0, -0.416)
  }
  for (const x of [-43, -36.4, -29.8, -22, -16.3]) {
    for (const z of [-147.07, -139.32]) {
      S(x, 0, z, 0.672, 3.96, 0.66, 'cement')
      B(x, 1.522, z, 0.711, 0.493, 0.693, 'gold')
      B(x, 0.47, z, 0.712, 0.947, 0.731, 'teal')
      for (const s of sides) brace(api, [x, 2.64, z], [x + 1.04 * s, 3.77, z], 0.248, 'teal', 0.216)
    }
    B(x, 3.771, -140.5, 0.529, 0.384, 14.6, 'cement')
    for (const z of [-143.55, -136.22]) B(x + 0.741, 3.777, z, 0.24, 0.176, 3.69, 'light')
  }
  for (const x of [-50.372, -45.517, -10.091]) {
    const z = x < -40 ? -147.02 : -139.01
    S(x, 0, z, 0.57, 3.96, 0.64, 'cement')
    B(x, 0.872, z, 0.63, 0.63, 0.69, 'teal')
    B(x, 3.423, z, 0.84, 0.662, 0.819, 'steel')
  }
  for (const z of [-147.07, -139.32]) B(-29.76, 3.714, z, 28.42, 0.493, 0.422, 'teal')
  for (const s of sides) C(-30, 3.524, -146.36 + s * 0.17, 0.117, 27.94, s < 0 ? 'teal' : 'safety', 'x')
  L(-33.07, 3.493, -147.344, 5.313, 0.762, '水务总署  /  吊装廊', 'teal', pi)
  L(-18.991, 3.51, -147.344, 4.663, 0.688, '01   货物交接', 'gold', pi)
  L(-12.418, 3.304, -139.936, 4.71, 0.712, '↑   2F    北露台', 'teal', pi)
  // Suspended transfer track, empty hooks, slots and a work desk.
  for (const z of [-144.75, -141.19]) {
    B(-35.09, 3.451, z, 13.454, 0.251, 0.167, 'steel')
    B(-35.09, 3.295, z, 13.454, 0.079, 0.422, 'gold')
    for (let j = 0; j < 5; j++) B(-40.89 + j * 2.922, 3.61, z, 0.163, 0.517, 0.485, 'steel')
  }
  for (const [x, z, n] of [
    [-40.99, -142.889, 3],
    [-32.721, -144.514, 2],
    [-18.176, -145.972, 2],
  ]) {
    S(x, 0, z, 3.217, n * 0.503, 1.539, 'teak')
    for (let j = 0; j < n; j++)
      for (const t of sides)
        B(x, 0.235 + j * 0.51, z + t * 0.778, 3.177, 0.429, 0.087, j === 1 ? 'sage' : 'wood')
    for (const t of sides) B(x + 1.096 * t, n * 0.258, z, 0.123, n * 0.521, 1.648, 'steel')
    L(x, 0.519, z - 0.857, 1.382, 0.395, 'HY   0142', 'teal', pi)
  }
  S(-18.616, 0, -138.934, 3.238, 1.135, 1.25, 'teal')
  B(-18.616, 1.143, -138.934, 3.399, 0.092, 1.37, 'teak')
  for (let i = 0; i < 3; i++)
    B(-18.94 + i * 0.56, 1.22, -138.991, 0.5, 0.09, 0.68, i === 1 ? 'ivory' : 'sage', 0.049 * i)
  for (const x of [-37.15, -32.88, -19.64]) {
    for (let i = 0; i < 9; i++) B(x + 0.033, 0.022, -148.889 - 0.644 * i, 0.097, 0.017, 0.351, 'gold')
  }
}
function railingGarden(f, n) {
  const { S, B, bush, vine } = f
  S(0, 4.2, 0, n, 0.718, 1.021, 'ivory')
  B(0, 4.958, 0, n + 0.079, 0.135, 1.128, 'bronze')
  B(0, 5.017, 0, n - 0.178, 0.074, 0.917, 'drift')
  for (let j = 0; j < Math.floor(n / 0.883); j++) {
    const u = j * 0.883 + 0.538 - n * 0.5
    bush(u, 4.979, 0, 1.109, 0.87 + 0.231 * Math.sin(u * 9), j % 4 === 1 ? 3 : 0)
    if (j % 3 !== 0) vine(u, 4.996, 0.481, 1.131, 0.914 + 0.671 * Math.cos(u))
  }
}
function glassOffice(api) {
  const { B, S, L } = api
  const y = 4.2
  // The inboard side has two openings, one on each side of the desk.
  for (const z of [-147.371, -139.421]) {
    for (const [x, w] of z < -144 ? [[-36.251, 13.074]] : [[-36.25, 4.406]]) {
      S(x, y, z, w, 0.89, 0.31, 'ivory')
      S(x, y + 0.89, z, w, 2.512, 0.123, 'glass')
      B(x, y + 0.882, z, w, 0.144, 0.406, 'teal')
      for (let i = 0; i <= 6; i++) B(x + w * (i / 6 - 0.5), y + 2.062, z, 0.078, 2.529, 0.214, 'bronze')
    }
    B(-36.25, y + 3.409, z, 13.124, 0.312, 0.319, 'steel')
  }
  for (const x of [-42.73, -29.784]) {
    for (const z of [-147.344, -143.47, -139.421]) S(x, y, z, 0.271, 3.606, 0.279, 'steel')
    if (x === -42.73) {
      // Full-height opening beside the outside stair, including clearance
      // for the player capsule between the jamb and the handrail.
      B(x, 7.071, -145.38, 0.304, 0.768, 3.814, 'teal')
      L(x - 0.168, 7.076, -145.38, 3.211, 0.553, '水 情 值 班 室', 'teal', -pi * 0.5)
      B(x, 6.65, -145.4, 0.393, 0.094, 2.373, 'light')
    } else {
      S(x, y, -145.38, 0.31, 1.182, 3.79, 'ivory')
      B(x, y + 1.234, -145.38, 0.483, 0.096, 3.931, 'bronze')
      for (let j = 0; j < 6; j++) B(x, 6.551, -146.87 + j * 0.587, 0.267, 2.389, 0.131, 'teak', 0.426)
    }
    B(x, 7.579, -143.46, 0.317, 0.334, 8.09, 'steel')
  }
  S(-36.148, y, -144.419, 1.118, 1.076, 4.133, 'teal')
  B(-36.148, 5.321, -144.419, 1.251, 0.137, 4.366, 'teak')
  for (let j = 0; j < 3; j++) {
    const z = -145.815 + j * 1.423
    B(-36.184, 5.52, z, 0.073, 0.261, 0.194, 'steel')
    B(-36.174, 5.907, z, 0.123, 0.598, 1.035, 'black')
    B(-36.106, 5.917, z, 0.024, 0.511, 0.969, 'screen')
    B(-35.824, 5.419, z, 0.153, 0.043, 0.632, 'black')
  }
  B(-36.219, 7.831, -143.86, 15.536, 0.304, 9.447, 'slab')
  B(-36.219, 7.998, -143.86, 15.653, 0.119, 9.544, 'gold')
  B(-36.219, 8.134, -143.86, 15.784, 0.184, 9.69, 'teal')
  for (let j = 0; j < 16; j++) B(-43.334 + j * 0.945, 7.643, -143.864, 0.113, 0.175, 9.408, 'teak')
  for (const x of [-40.136, -32.675]) B(x, 7.441, -143.829, 0.173, 0.174, 4.363, 'light')
  L(-36.24, 6.812, -139.317, 4.125, 0.679, '水  情  值  班  室', 'teal')
  for (let i = 0; i < 3; i++) {
    const x = -41.076 + 3.849 * i
    S(x, 8.246, -145.774, 2.67, 1.134, 1.781, 'teal')
    for (let j = 0; j < 6; j++) B(x, 8.443 + j * 0.153, -146.722, 2.378, 0.065, 0.159, 'aluminum')
    B(x, 9.383, -145.774, 2.769, 0.074, 1.944, 'steel')
  }
}
export function northWorks(api) {
  const { floor, rail, B, S, L, stair } = api
  clockLink(api)
  floor(-44, -15.5, -148, -133, 4.2, 'pavers', [[-28, -24, -144, -140]])
  floor(-15.5, -9.5, -140, -133, 4.2, 'pavers')
  floor(-51, -44, -148, -143, 4.2, 'pavers')
  // Cast concrete underside, independent from the stone wearing course.
  for (const [l, r, t, b] of [
    [-44, -28, -148, -133],
    [-24, -15.5, -148, -133],
    [-28, -24, -148, -144],
    [-28, -24, -140, -133],
    [-15.5, -9.5, -140, -133],
    [-51, -44, -148, -143],
  ]) {
    B((l + r) * 0.5, 3.893, (t + b) * 0.5, r - l, 0.109, b - t, 'slab')
  }
  stair(-12.39, 0, -148.4, 1, 4.2, 8.4, 3.68)
  stair(-47.47, 0, -134.6, -1, 4.2, 8.4, 3.56)
  for (const [x, z, n, across] of [
    [-51, -145.5, 5, false],
    [-33.25, -148, 35.5, true],
    [-15.5, -144, 8, false],
    [-44, -138, 10, false],
    [-9.5, -136.5, 7, false],
    [-50.142, -143, 1.716, true],
    [-44.818, -143, 1.636, true],
    [-15.051, -140, 0.898, true],
    [-9.981, -140, 0.962, true],
  ])
    rail(x, 4.2, z, n, across, 'bronze')
  for (const s of sides) {
    rail(-26 + 2 * s, 4.2, -142, 4, false)
    rail(-26, 4.2, -142 + 2 * s, 4, true)
    B(-26 + 2 * s, 3.901, -142, 0.224, 0.394, 4.223, 'teal')
    B(-26, 3.901, -142 + 2 * s, 4.223, 0.394, 0.218, 'teal')
  }
  B(-33.25, 4.019, -148.106, 35.77, 0.546, 0.411, 'teal')
  B(-33.25, 4.193, -148.344, 35.79, 0.143, 0.121, 'gold')
  L(-26, 7.427, -133.507, 4.36, 0.597, '↓  01    办公区', 'gold', pi)
  glassOffice(api)
  loadingBays(api)
  railingGarden(localFrame(api, -20.189, -147.19, pi), 6.613)
  railingGarden(localFrame(api, -16.143, -142.232, pi * 0.5), 3.241)
  railingGarden(localFrame(api, -43.29, -135.89, -pi * 0.5), 4.577)
  for (const [x, z] of [
    [-21.967, -140.907],
    [-19.914, -141.812],
  ]) {
    S(x, 4.2, z, 1.669, 1.112, 1.543, 'teak')
    B(x, 5.375, z, 1.783, 0.104, 1.594, 'teal')
    for (const k of sides) B(x + 0.568 * k, 4.783, z, 0.125, 1.166, 1.61, 'steel')
  }
}
