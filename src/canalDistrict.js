import { brace } from './industry.js'
import { localFrame } from './oasis.js'

const pi = Math.PI,
  signs = [-1, 1]
const height = 4.2

function westCrossing(api) {
  const { B, C, S, L, rail, stair, floor } = api
  const y = height
  // Split the elevated walk at the winch house so the southern stair
  // cannot see straight through to both northern stair landings.
  const platforms = [
    [-170, -164, -60, -50.6],
    [-170, -155, -66, -60],
    [-161, -155, -73.8, -66],
    [-169, -142, -79.8, -73.8],
  ]
  for (const [l, r, t, b] of platforms) {
    floor(l, r, t, b, y, 'checker', [], 0.31)
    for (const x of [l + 0.186, r - 0.186]) B(x, y - 0.412, (t + b) * 0.5, 0.396, 0.639, b - t, 'teal')
    for (let i = t + 0.422; i < b; i += 2.67) B((l + r) * 0.5, y - 0.482, i, r - l, 0.332, 0.273, 'steel')
  }
  for (const [x, z, dir] of [
    [-167, -42.2, -1],
    [-164, -88.2, 1],
    [-145, -88.2, 1],
  ])
    stair(x, 0, z, dir, y, 8.4, 3.42)
  for (const [l, r, v] of [
    [-170, -168.73, -50.6],
    [-165.27, -164, -50.6],
    [-164, -155, -60],
    [-170, -161, -66],
    [-169, -161, -73.8],
    [-155, -142, -73.8],
    [-169, -165.73, -79.8],
    [-162.27, -146.73, -79.8],
    [-143.27, -142, -79.8],
  ]) {
    rail((l + r) * 0.5, y, v, r - l)
    B((l + r) * 0.5, y - 0.399, v, r - l, 0.727, 0.282, 'teal')
    B((l + r) * 0.5, y - 0.212, v, r - l, 0.194, 0.326, 'safety')
  }
  for (const [x, t, b] of [
    [-170, -66, -50.6],
    [-164, -60, -50.6],
    [-155, -73.8, -60],
    [-161, -73.8, -66],
    [-169, -79.8, -73.8],
    [-142, -79.8, -73.8],
  ]) {
    rail(x, y, (t + b) * 0.5, b - t, false)
    B(x, y + 0.15, (t + b) * 0.5, 0.117, 0.249, b - t, 'teal')
    B(x, y - 0.248, (t + b) * 0.5, 0.256, 0.273, b - t, 'safety')
  }
  for (const x of [-169.61, -164.39]) {
    S(x, 0, -51.021, 0.581, 3.96, 0.512, 'cement')
    B(x, 1, -51.021, 0.649, 0.378, 0.586, 'safety')
    B(x, 3.57, -51.021, 0.824, 0.639, 0.847, 'teal')
    C(x, 2.72, -51.191, 0.1, 4.029, 'steel')
  }
  // West gate pylons, crossheads, two hoist trunnions and the gear trains.
  for (const [x, z] of [
    [-169, -64],
    [-160, -64],
    [-156, -64],
  ]) {
    B(x, 0.792, z, 1.351, 6.138, 2.61, 'cement')
    B(x, 0.339, z, 1.389, 1.077, 2.641, 'rust')
    B(x, 3.041, z, 1.686, 0.873, 3.083, 'teal')
    for (const s of signs) {
      B(x, 1.48, z + 1.179 * s, 0.93, 3.306, 0.714, 'steel')
      C(x, 1.129, z + 1.171 * s, 0.578, 1.343, 'rust', 'z')
      C(x, 1.129, z + 1.938 * s, 0.357, 0.31, 'steel', 'z')
    }
  }
  B(-162.5, -0.823, -64, 14.46, 3.167, 0.422, 'teal')
  for (let j = -2; j < 3; j++) B(-162.5, -0.684 + j * 0.629, -64, 14.5, 0.127, 0.716, 'gold')
  for (const [x, z] of [
    [-168.7, -65.27],
    [-156.331, -61.064],
  ]) {
    S(x, y, z, 1.964, 1.159, 1.573, 'teal')
    C(x, 5.461, z, 0.649, 1.84, 'steel', 'x')
    for (let i = -3; i <= 3; i++) C(x + i * 0.231, 5.461, z, 0.713, 0.087, i % 3 ? 'bronze' : 'safety', 'x')
    S(x, 5.302, z, 1.93, 0.877, 1.221, null)
  }
  for (const [x, z] of [
    [-167, -55.529],
    [-158, -70.418],
  ]) {
    for (const s of signs) {
      const u = x + 2.809 * s
      for (const t of signs) {
        const a = z + 2.665 * t
        S(u, y, a, 0.201, 3.287, 0.219, 'teal')
        brace(api, [u, 6.399, a], [u - 1.129 * s, 7.442, a], 0.148, 'safety')
        B(x, 7.315, a, 5.901, 0.27, 0.211, 'teal')
      }
      for (let n = 0; n < 3; n++) {
        const k = z + (n - 1) * 1.773
        for (const t of signs) brace(api, [u, 5.231, k - 0.843 * t], [u, 7.28, k + 0.843 * t], 0.106, 'teal')
      }
      B(u, 7.336, z, 0.243, 0.368, 5.99, 'teal')
    }
    const shield = z < -63 ? 1 : -1
    S(x + shield * 2.79, y + 0.413, z, 0.154, 1.87, 2.912, 'paint')
    B(x, 7.521, z, 6.377, 0.18, 6.767, 'rust')
    for (let j = -6; j <= 6; j++) B(x + j * 0.495, 7.644, z, 0.064, 0.079, 6.709, 'rust')
    B(x, 7.114, z, 2.66, 0.121, 0.251, 'light')
    L(x, 7.002, z + 2.798, 4.37, 0.628, z < -63 ? '西  闸    /    11' : '西 岸   ·   启 闭 机 廊', 'teal')
    L(x, 7.002, z - 2.798, 4.37, 0.628, '南岸   ·   急救中心   21', 'teal', pi)
  }
  // Service shed on the north bank. A separate column grid leaves two
  // aisles below the 2F catwalk and a tall central equipment bay.
  B(-155.5, -0.068, -82.95, 28.96, 0.166, 17.99, 'floor')
  for (const x of [-168.64, -159.884, -150.61, -142.361]) {
    for (const z of [-74.421, -79.39, -89.77]) {
      S(x, 0, z, 0.473, 8.686, 0.466, 'steel')
      B(x, 0.612, z, 0.714, 1.228, 0.714, 'cement')
      B(x, 1.511, z, 0.499, 0.315, 0.481, 'safety')
      if (z > -80) for (const s of signs) brace(api, [x, 2.527, z], [x + 1.1 * s, 3.726, z], 0.141, 'gold')
    }
    B(x, 8.589, -82.1, 0.329, 0.397, 16.454, 'teal')
    B(x, 7.655, -82.1, 0.183, 0.206, 15.726, 'safety')
    for (let i = 0; i < 9; i++)
      brace(api, [x, 7.631, -90 + i * 1.765], [x, 8.619, -88.235 + i * 1.765], 0.148, 'teal')
  }
  for (const [x, w] of [
    [-164.078, 7.728],
    [-155.23, 8.613],
    [-146.464, 7.431],
  ]) {
    if (x < -160 || x > -150) {
      S(x, 0, -89.873, w, 0.989, 0.323, 'cement')
      S(x, 0.983, -89.853, w, 4.382, 0.193, 'paint')
    } else
      for (const s of signs) {
        S(x + 3.209 * s, 0, -89.865, 2.194, 5.441, 0.317, 'slab')
        B(x + 3.209 * s, 1.609, -89.861, 2.238, 0.437, 0.352, 'safety')
      }
    B(x, 7.019, -89.842, w, 2.663, 0.216, 'glass')
    for (let j = 0; j <= 6; j++) B(x + w * (j / 6 - 0.5), 6.996, -89.85, 0.096, 2.663, 0.288, 'steel')
    B(x, 5.601, -89.85, w, 0.498, 0.346, 'teal')
    for (let i = -3; i <= 3; i++) {
      const a = x + (i * w) / 8
      B(a, 8.792, -82.373, 0.062, 0.139, 16.98, 'teal')
      if (x < -160 || x > -150) B(a, 3.182, -89.876, 0.083, 4.383, 0.28, 'steel')
    }
  }
  for (const x of [-168.739, -142.281]) {
    S(x, 0.009, -84.322, 0.187, 6.267, 4.821, 'teal')
    S(x, 0.009, -76.896, 0.178, 7.883, 4.736, 'cement')
    for (let j = 0; j < 8; j++) B(x, 4.77 + j * 0.308, -76.873, 0.316, 0.164, 4.61, 'teal')
    B(x, 7.712, -82.016, 0.193, 1.65, 16.14, 'glass')
  }
  B(-155.5, 8.717, -82.252, 28.366, 0.17, 17.367, 'teal')
  for (const z of [-73.899, -90.661]) {
    B(-155.5, 8.352, z, 28.366, 0.931, 0.364, 'rust')
    B(-155.5, 8.172, z, 28.397, 0.137, 0.406, 'gold')
    B(-155.5, 7.21, z, 10.422, 1.521, 0.457, 'teal')
    L(
      -155.5,
      7.249,
      z + (z < -80 ? -0.253 : 0.253),
      10.061,
      1.188,
      '西 闸    /    绞 车 房     W  2',
      'teal',
      z < -80 ? pi : 0,
    )
    for (const k of signs) {
      B(-155.5 + k * 4.912, 7.844, z, 0.134, 1.512, 0.197, 'steel')
      B(-155.5 + k * 10.182, 7.173, z + 0.1, 0.41, 0.48, 0.634, 'safety')
    }
  }
  for (const x of [-164.112, -155.682, -147.386]) {
    B(x, 9.188, -81.71, 4.199, 0.867, 7.617, 'glass')
    B(x, 9.684, -81.71, 4.658, 0.211, 7.937, 'rust')
    for (const s of signs)
      for (let i = -2; i <= 2; i++) B(x + 2.108 * s, 9.191, -81.71 + 1.469 * i, 0.068, 0.879, 0.082, 'gold')
    B(x, 8.296, -83.901, 0.202, 0.167, 2.98, 'light')
  }
  for (const x of [-152.37, -158.193]) {
    S(x, 0, -82.238, 2.268, 1.467, 3.304, 'teal')
    C(x, 1.431, -82.233, 1.061, 3.22, 'rust', 'z')
    S(x, 1.455, -82.24, 2.13, 1.011, 3.19, null)
    for (const s of signs) {
      C(x, 1.431, -82.241 + s * 1.638, 0.926, 0.181, 'steel', 'z')
      C(x, 1.431, -82.241 + s * 1.763, 0.548, 0.106, 'safety', 'z')
    }
    for (let j = -5; j <= 5; j++) C(x, 1.431, -82.238 + 0.218 * j, 1.087, 0.097, 'bronze', 'z')
  }
  for (const x of [-164, -145]) L(x, 3.178, -90.017, 3.912, 0.698, '↑    2F  启闭机廊', 'teal', pi)
  for (const s of signs) {
    const x = -155.5 + s * 7.09
    S(x, 4.2, -76.741, 3.312, 1.293, 1.224, 'teal')
    B(x, 5.554, -76.74, 3.45, 0.133, 1.379, 'aluminum')
    for (let i = -2; i <= 2; i++)
      B(x + 0.621 * i, 5.186, -76.101, 0.42, 0.176, 0.033, i === 0 ? 'aqua' : 'black')
  }
}

// Two pedestrian spans retain the same width but have different profiles.
function footways(api) {
  const { B, C, L, S } = api
  for (const side of signs) {
    const x = side * 56,
      c = side > 0 ? 'rust' : 'teal'
    for (const t of signs) {
      const u = x + 2.327 * t
      for (const k of signs) {
        const v = -63 + 9.07 * k
        S(u, 0, v, 0.304, 5.884, 0.371, c)
        B(u, 0.728, v, 0.413, 1.394, 0.449, 'steel')
        B(u, 1.556, v, 0.346, 0.275, 0.404, 'safety')
        B(u, 5.197, v - 0.166 * k, 0.389, 0.304, 0.269, 'light')
        brace(api, [u, 4.192, v], [x + 1.337 * t, 5.741, v], 0.163, 'steel')
        if (t < 0) B(x, 5.685, v, 5.221, 0.667, 0.417, c)
      }
      if (side === -1) {
        for (let j = 0; j < 16; j++) {
          const z = -71.989 + j * 1.122
          const h = (j) => 5.726 - 3.612 * (1 - (j / 8 - 1) ** 2)
          brace(api, [u, h(j), z], [u, h(j + 1), z + 1.122], 0.125, 'steel')
          if (j % 2) C(u, h(j) * 0.5, z, 0.055, h(j), 'safety')
        }
      } else {
        C(u, 1.534, -63, 0.154, 19.246, 'rust', 'z')
        C(u, 1.964, -63, 0.089, 19.246, 'steel', 'z')
        for (let j = -2; j < 3; j++) {
          const z = -63 + j * 3.714
          C(u, 1.534, z, 0.239, 0.171, 'steel', 'z')
          C(u, 1.964, z, 0.146, 0.167, 'safety', 'z')
          B(u, 1.101, z, 0.141, 2.078, 0.13, 'steel')
        }
      }
    }
    B(x, 5.677, -53.844, 5.213, 1.068, 0.293, c)
    L(x, 5.673, -72.304, 4.994, 0.679, side < 0 ? '泵站   /  12' : '取样站   /   E', 'teal', pi)
    for (const t of signs)
      for (let j = -4; j <= 4; j++) B(x + 1.842 * t, 0.017, -63 + j * 2.122, 0.113, 0.021, 1.016, 'safety')
  }
}
export function canalDistrict(api) {
  westCrossing(api)
  footways(api)
  fountain(api)
  samplingStation(api)
  landscapedWalk(api)
}

// The same site anchors the statue, the spray and the atlas glyph.
export const waterCourt = { x: -21.62, z: -83.31 }
function planter(g, len, h, flowers = 1) {
  const { B, S, bush, palm } = g
  S(0, 0, 0, len, 0.66, 1.986, 'sandstone')
  B(0, 0.611, 0, len + 0.117, 0.209, 2.063, 'ivory')
  B(0, 0.703, 0, len - 0.247, 0.057, 1.803, 'drift')
  B(0, 0.299, 0, len + 0.064, 0.137, 2.039, 'mosaic')
  if (h) {
    palm(0.19, 0.69, -0.111, h)
    S(0.19, 0.617, -0.111, 0.501, h, 0.511, null)
  }
  for (let j = 0; j < Math.floor(len / 0.618); j++) {
    const u = -len * 0.5 + 0.466 + 0.617 * j
    bush(
      u,
      0.646,
      0.428 * Math.sin(j * 2.27),
      1.392,
      1.38 + 0.237 * Math.cos(j * 1.91),
      j % 3 === 1 ? flowers : 0,
    )
  }
  for (let k = 0; k < 4; k++) B(0, 0.497, 1.164 + k * 0.177, Math.min(len - 0.18, 4.28), 0.109, 0.169, 'teak')
  S(0, 0, 1.444, Math.min(len - 0.18, 4.28), 0.481, 0.738, null)
  for (const s of signs) B(s * Math.min(len * 0.34, 1.572), 0.24, 1.439, 0.165, 0.491, 0.668, 'bronze')
}
function fountain(api) {
  const { x, z } = waterCourt
  const g = localFrame(api, x, z)
  const { B, C, L, S, frame } = g
  B(0, -0.042, 0, 21.22, 0.129, 18.38, 'pavers')
  for (const s of signs) {
    B(0, 0.031, 8.69 * s, 21.242, 0.018, 0.348, 'ivory')
    B(10.106 * s, 0.03, 0, 0.25, 0.015, 17.228, 'ivory')
    B(10.387 * s, 0.034, 0, 0.16, 0.018, 18.336, 'mosaic')
  }
  for (const [h, r, d, m] of [
    [0.097, 4.942, 0.172, 'sandstone'],
    [0.235, 4.635, 0.141, 'ivory'],
    [0.379, 4.333, 0.23, 'mosaic'],
    [0.554, 4.262, 0.171, 'ivory'],
    [0.649, 3.932, 0.031, 'water'],
  ])
    C(0, h, 0, r, d, m)
  for (let i = 0; i < 11; i++) {
    const u = (i - 5) * 0.787
    S(u, 0, 0, 0.787, 0.627, 2 * Math.sqrt(4.272 ** 2 - u * u), null)
  }
  for (let j = 0; j < 24; j++) {
    const a = ((j + 0.5) * pi) / 12
    const f = frame(0, 0, a)
    f.C(0, 0.625, 3.679, 0.096, 0.152, 'bronze')
    f.B(0, 0.694, 4.114, 1.108, 0.136, 0.338, 'ivory')
    const r = 5.202
    f.B(0, 0.033, r, 1.362, 0.029, 0.193, 'mosaic')
    if (j % 3 === 0) f.B(0, 0.044, r, 0.191, 0.037, 0.293, 'bronze')
  }
  const axis = frame(0, 0, -0.33)
  axis.S(0, 0.625, 0, 4.619, 0.66, 1.781, 'ivory')
  axis.B(0, 1.317, 0, 4.9, 0.149, 2.068, 'bronze')
  axis.S(0, 1.39, 0, 2.477, 0.686, 1.352, 'teal')
  for (const s of signs)
    axis.L(0, 1.047, 0.904 * s, 3.673, 0.424, '峡谷水电   •   1978', 'teal', s < 0 ? pi : 0)
  axis.S(0, 2.061, 0, 4.694, 5.824, 1.003, null)
  api.runner?.(x, 4.943, z)
  for (const s of signs) {
    planter(frame(8.63 * s, -4.099 * s, -pi * 0.5 * s), 6.776, 8.653 + s, 3)
    planter(frame(7.26 * s, 6.696 * s, pi * 0.75 * s), 4.636, 0, 2)
    const f = frame(s * 6.332, -6.071 * s, (s * pi) / 2)
    f.C(0, 2.717, 0, 0.114, 5.407, 'bronze')
    f.S(0, 0, 0, 0.349, 5.252, 0.349, null)
    f.C(0, 0.649, 0, 0.223, 1.318, 'teal')
    for (const t of signs) {
      brace(f, [0, 4.113, 0], [1.073 * t, 5.436, 0], 0.104, 'bronze')
      f.turned('cap', 1.143 * t, 5.491, 0, 0.404, 0.322, 'bronze')
      f.C(1.143 * t, 5.31, 0, 0.242, 0.427, 'lantern')
      f.C(1.143 * t, 5.071, 0, 0.278, 0.074, 'bronze')
    }
  }
  L(0, 0.048, -7.476, 5.29, 0.886, '01     水   位   广   场', 'teal', pi, true)
}

// A covered sampling counter, three filtration columns and a shaded
// loading strip facing the canal. The eastern utility mast remains clear.
function samplingStation(api) {
  const g = localFrame(api, 153, -83.5)
  const { B, C, S, L, frame } = g
  B(0, -0.079, 0, 23.16, 0.181, 17.84, 'floor')
  for (const s of signs) {
    B(10.882 * s, 0.022, 0, 0.173, 0.024, 17.49, 'safety')
    B(0, 0.026, 8.417 * s, 21.93, 0.019, 0.166, 'safety')
    for (const x of [-9, -2.71, 3.989]) {
      const z = 5.618 * s
      S(x, 0, z, 0.44, 5.344, 0.468, 'teal')
      B(x, 0.188, z, 0.737, 0.396, 0.778, 'slab')
      B(x, 1.174, z, 0.491, 0.484, 0.511, 'safety')
      brace(g, [x, 3.545, z], [x, 6.473, 2.569 * s], 0.156, 'steel')
      B(x, 4.798, z, 0.664, 0.411, 0.633, 'steel')
      for (const t of signs) brace(g, [x, 4.029, z], [x + 1.067 * t, 5.113, z], 0.128, 'teal')
    }
    const theta = 0.365
    B(-2.54, 5.987, s * 3.36, 15.372, 0.19, 7.249, 'teal', 0, theta * s)
    B(-2.54, 4.745, 6.764 * s, 15.391, 0.57, 0.31, 'ivory')
    B(-2.54, 4.761, 6.959 * s, 15.443, 0.108, 0.109, 'teal')
    B(-2.54, 5.337, 5.628 * s, 13.68, 0.273, 0.401, 'teal')
    for (let j = 0; j < 12; j++)
      B(-9.757 + j * 1.289, 6.119, 3.384 * s, 0.066, 0.108, 7.213, 'teal', 0, theta * s)
    for (const x of [-9, -2.71, 3.989]) B(x, 5.872, s * 3.276, 0.231, 0.332, 7.104, 'steel', 0, theta * s)
    B(-2.5, 5.96, 3.351 * s, 11.799, 0.131, 0.138, 'light')
    B(-2.5, 4.287, 5.673 * s, 6.886, 1.209, 0.261, 'teal')
    L(-2.5, 4.228, 5.819 * s, 6.493, 0.928, '东 闸   /   取 样 站    E', 'blue', s < 0 ? pi : 0)
  }
  B(-2.556, 7.299, 0, 15.787, 0.176, 0.712, 'safety')
  for (const x of [-9.007, 4.186]) {
    B(x, 5.119, 0, 0.315, 0.259, 12.02, 'steel')
    B(x, 6.047, 0, 0.144, 2.115, 0.16, 'safety')
    for (const t of signs) brace(g, [x, 5.114, 3.442 * t], [x, 6.698, 0], 0.136, 'safety')
  }
  for (const z of [-5, 0, 5]) {
    const x = 7.85
    C(x, 2.984, z, 1.525, 5.897, 'ivory')
    S(x, 0.016, z, 2.78, 6.432, 2.766, null)
    C(x, 0.38, z, 1.684, 0.741, 'slab')
    C(x, 5.991, z, 1.592, 0.259, 'teal')
    C(x, 6.255, z, 0.63, 0.399, 'steel')
    C(x, 6.433, z, 0.769, 0.102, 'gold')
    for (const h of [1.213, 1.662, 4.821]) C(x, h, z, 1.556, 0.244, 'teal')
    for (const s of signs) C(x + 1.461 * s, 3.312, z + 0.857, 0.127, 5.243, 'rust')
    C(x + 1.628, 6.313, z, 0.181, 1.835, 'steel')
    C(x + 0.813, 7.236, z, 0.191, 1.976, 'gold', 'x')
    C(x, 6.841, z, 0.181, 0.913, 'steel')
    B(x, 3.402, z - 1.51, 1.693, 1.051, 0.211, 'teal')
    L(x, 3.407, z - 1.637, 1.537, 0.826, 'E / 0' + (z / 5 + 2), 'teal', pi)
  }
  for (let j = 0; j < 2; j++) {
    const z = -2.5 + 5 * j
    C(7.864, 3.044, z, 0.368, 3.521, 'rust', 'z')
    C(7.864, 3.044, z, 0.581, 0.252, 'steel', 'z')
    C(7.864, 3.642, z, 0.119, 1.193, 'safety')
    C(7.864, 4.288, z, 0.53, 0.094, 'rust')
  }
  S(-8.116, 0, 0.28, 1.476, 2.616, 6.252, 'steel')
  B(-8.116, 1.413, 0.28, 1.563, 2.221, 6.403, 'pearl')
  for (const s of signs) {
    for (let j = 0; j < 8; j++) B(-8.116 + 0.781 * s, 0.611 + 0.181 * j, 0.25, 0.132, 0.091, 5.91, 'teal')
    B(-8.116 + 0.794 * s, 2.223, 1.841, 0.039, 0.367, 1.709, 'screen')
  }
  S(-2.563, 0, 0.977, 5.669, 1.132, 1.702, 'teal')
  B(-2.56, 1.158, 0.981, 5.891, 0.147, 1.859, 'ivory')
  for (const s of signs) {
    const u = -2.568 + 1.426 * s
    B(u, 1.674, 0.519, 0.659, 0.879, 0.761, 'pearl')
    B(u, 2.196, 0.512, 0.392, 0.276, 0.461, 'steel')
    C(u + 0.245 * s, 2.279, 0.516, 0.107, 0.549, 'black', 'x')
    B(u, 1.632, 0.926, 0.422, 0.289, 0.074, 'screen')
    B(u, 1.295, 1.401, 1.311, 0.153, 0.444, 'steel')
    for (let j = -3; j <= 3; j++) {
      C(u + j * 0.15, 1.523, 1.399, 0.047, 0.41, 'glass')
      C(u + j * 0.15, 1.733, 1.399, 0.052, 0.104, j % 2 ? 'teal' : 'safety')
    }
    for (let n = 0; n < 2; n++) {
      const side = frame(3.664 * s, 7.517 * s, s < 0 ? pi : 0)
      side.B(n * 1.419, 0.266, 0.116, 1.285, 0.541, 0.869, 'wood')
      side.B(n * 1.419, 0.553, 0.116, 1.332, 0.101, 0.919, 'teak')
      side.S(n * 1.419, 0, 0.116, 1.32, 0.59, 0.901, null)
    }
  }
}
function landscapedWalk(api) {
  const f = (x, z, a = 0) => localFrame(api, x, z, a)
  const { B, S, C, L } = api
  // Groups of different lengths leave the bridge mouths legible.
  for (const [x, z, angle, n, h, i] of [
    [-132.96, -88.202, 0.153, 7.712, 6.123, 3],
    [-101.117, -90.438, 0.032, 7.154, 7.714, 1],
    [-81.733, -79.429, -0.316, 8.339, 7.074, 3],
    [-72.788, -87.911, 1.042, 5.441, 0, 1],
    [-48.314, -79.168, -0.615, 6.633, 8.236, 2],
    [-38.773, -90.474, 0.035, 6.573, 7.721, 3],
    [17.77, -89.009, 0.306, 7.442, 7.477, 1],
    [29.493, -78.436, -0.196, 8.171, 9.027, 3],
    [50.214, -82.491, 1.459, 5.766, 0, 1],
    [77.551, -77.883, 0.254, 7.42, 8.312, 2],
    [94.313, -90.55, 0, 8.157, 0, 1],
    [104.119, -83.26, 1.524, 6.739, 7.884, 3],
    [132.114, -90.608, -0.068, 6.88, 6.281, 3],
    [172.627, -82.325, 1.59, 6.512, 0, 1],
  ])
    planter(f(x, z, angle), n, h, i)
  // Staggered shade sails and two dunnage racks below them.
  for (const [x, z, angle, kind] of [
    [22.609, -82.033, 0.32, 0],
    [73.687, -86.507, -0.29, 1],
    [-81.992, -88.344, 0.237, 2],
  ]) {
    const g = f(x, z, angle)
    for (const t of signs) {
      g.awning(0, 4.62, 0, 10.168, 3.115, t < 0 ? pi : 0, kind === 1 ? 'rust' : 'teal', 0.71, 'cream', 0.253)
      g.C(5.041 * t, 2.352, 0, 0.131, 4.673, 'steel')
      g.S(5.041 * t, 0, 0, 0.417, 4.586, 0.416, null)
      for (const k of signs) {
        g.S(5.041 * t, 0, 3.088 * k, 0.166, 3.939, 0.175, 'steel')
        g.C(5.041 * t, 0.682, 3.088 * k, 0.153, 1.364, 'safety')
      }
    }
    g.C(0, 4.573, 0, 0.133, 10.333, 'teal', 'x')
    g.S(-1.537, 0, -1.383, 4.967, 1.126, 1.26, 'teak')
    g.B(-1.537, 1.157, -1.383, 5.078, 0.124, 1.453, 'teal')
    for (let j = 0; j < 4; j++) {
      g.B(-3.206 + j * 1.134, 1.459, -1.302, 1.042, 0.52, 0.797, j % 2 ? 'sage' : 'wood')
      g.B(-3.206 + j * 1.134, 1.807, -1.301, 1.069, 0.163, 0.884, 'wood')
    }
    const text = kind === 2 ? '西  岸   /   泵  站' : kind ? '水  质   /   回  收' : '总  署   /   邮  务'
    for (const t of signs) {
      g.B(0, 3.474, t * 3.093, 4.592, 0.579, 0.163, 'teal')
      g.L(0, 3.471, 3.189 * t, 4.397, 0.497, text, 'teal', t < 0 ? pi : 0)
      g.B(t * 1.926, 3.802, t * 3.097, 0.048, 0.524, 0.05, 'steel')
    }
  }
}
