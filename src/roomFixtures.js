import { plant } from './officeProps.js'

const sides = [-1, 1]
const pi = Math.PI

// All fits face local +Z. The footprint is the actual floor contact, not
// the extent of pendant lights, ceiling tracks or overhead shelves.
function worktop({ B, S, panel }, y, w, face, top, h = 0.91) {
  S(0, y, 0, w - 0.09, h, 0.89, null)
  B(0, y + 0.094, 0, w - 0.193, 0.181, 0.754, 'casing')
  B(0, y + h * 0.5, 0, w - 0.095, h - 0.142, 0.891, 'slate')
  panel(0, y + h - 0.014, 0, w, 0.098, 1.02, top)
  const n = Math.round(w / 0.714)
  for (let j = 0; j < n; j++) {
    const x = ((j - (n - 1) * 0.5) * (w - 0.112)) / n
    B(x, y + h * 0.5 + 0.018, 0.458, (w - 0.164) / n - 0.013, h - 0.225, 0.048, face)
    B(x, y + h - 0.184, 0.49, 0.237, 0.036, 0.05, 'silverEdge')
  }
}

function screen({ B }, x, y, z, w = 1, face = 'monitor') {
  B(x, y + 0.026, z, 0.39 * w, 0.043, 0.264, 'casing')
  B(x, y + 0.237, z, 0.091, 0.432, 0.089, 'aluminum')
  B(x, y + 0.19 + w * 0.289, z, w, w * 0.593, 0.089, 'casing')
  B(x, y + 0.19 + w * 0.289, z + 0.048, w * 0.949, w * 0.536, 0.012, face)
  B(x, y + 0.047, z + 0.334, w * 0.61, 0.036, 0.174, 'casing')
}

function chair({ B, C, panel }, x, y, z, seat) {
  C(x, y + 0.22, z, 0.043, 0.415, 'silverEdge')
  for (const k of sides) B(x, y + 0.076, z, 0.63, 0.051, 0.062, 'casing', k * 0.79)
  panel(x, y + 0.451, z, 0.56, 0.118, 0.52, seat)
  panel(x, y + 0.781, z + 0.245, 0.564, 0.594, 0.112, seat, 0, 0.11)
  B(x, y + 0.694, z + 0.284, 0.083, 0.44, 0.04, 'casing')
}

function records(g, y, room) {
  const { B, S } = g
  const office = room === 'records',
    books = room === 'library'
  const w = 4.03
  S(0, y, 0, w, 2.691, 0.872, null)
  const frame = books ? 'teak' : 'casing'
  B(0, y + 1.341, -0.254, w, 2.682, 0.299, frame)
  for (let i = 0; i < 4; i++) B((i - 1.5) * 1.321, y + 1.325, 0, 0.068, 2.65, 0.74, frame)
  for (let i = 0; i < 6; i++) B(0, y + 0.114 + i * 0.507, 0, w, 0.071, 0.792, frame)
  for (let j = -1; j <= 1; j++) {
    const x = j * 1.321
    if (office || (!books && j === 0)) {
      for (let i = 0; i < 5; i++) {
        const z = i === 3 && j === -1 ? 0.16 : 0
        B(x, y + 0.368 + i * 0.507, z, 1.217, 0.456, 0.69, office ? 'blueBand' : 'paint')
        B(x, y + 0.369 + i * 0.507, 0.361 + z, 0.238, 0.112, 0.028, 'linen')
        B(x, y + 0.249 + i * 0.507, 0.398 + z, 0.294, 0.046, 0.086, 'silverEdge')
      }
    } else {
      const colors = books
        ? ['forest', 'cream', 'leather', 'ochre', 'plaster', 'teal']
        : ['wallPanel', 'ivory', 'teal', 'aluminum']
      for (let i = 0; i < 5; i++) {
        const count = 4 + ((j + i + 3) % 3)
        for (let k = 0; k < count; k++) {
          const h = 0.299 + 0.11 * Math.sin(k * 12.3 + j + i) ** 2
          B(
            x - 0.513 + k * 0.2,
            y + 0.151 + i * 0.507 + h / 2,
            0.152,
            0.184,
            h,
            0.377,
            colors[(i + k + j + 3) % colors.length],
          )
        }
      }
    }
  }
  B(0, y + 2.721, 0, w + 0.09, 0.148, 0.861, frame)
  B(0, y + 2.64, 0.407, w - 0.16, 0.032, 0.041, books ? 'tungsten' : 'downlight')
}

function clinical(g, y, room, hand) {
  const { B, S, C, panel } = g
  const ward = room === 'ward',
    residential = room === 'bed'
  const fabric = residential ? 'velvet' : ward ? 'blueBand' : 'sage'
  // Bed and headwall with independent controls, casters and a reading light.
  const width = residential ? 1.89 : 1.13
  S(0, y, 0.722, width + 0.086, 0.798, 2.31, null)
  B(0, y + 1.17, -0.494, 3.31, 2.343, 0.173, residential ? 'teak' : 'wallPanel')
  B(0, y + 1.25, -0.372, 3.33, 0.257, 0.102, residential ? 'leather' : 'blueBand')
  B(0, y + 0.359, 0.718, width - 0.207, 0.374, 2.11, residential ? 'teak' : 'aluminum')
  panel(0, y + 0.658, 0.718, width, 0.264, 2.274, 'linen')
  panel(0, y + 0.817, 1.055, width + 0.021, 0.132, 1.562, fabric)
  panel(0, y + 0.89, 0.445, width + 0.037, 0.047, 0.19, residential ? 'brass' : 'linen')
  for (const k of sides) {
    if (!residential) {
      for (const z of [-0.121, 1.53]) C(k * 0.377, y + 0.115, z, 0.115, 0.079, 'rubber', 'x')
      B(k * 0.592, y + 0.91, 1.248, 0.045, 0.059, 0.952, 'silverEdge')
      for (const z of [0.81, 1.67]) B(k * 0.592, y + 0.742, z, 0.044, 0.339, 0.041, 'silverEdge')
      B(k * 0.716, y + 1.262, -0.31, 0.283, 0.132, 0.028, 'pearl')
    }
    if (residential || k < 0)
      panel(residential ? k * 0.428 : 0, y + 0.843, -0.024, 0.804, 0.18, 0.438, 'pearl', 0, 0.124)
    B(k * 1.218, y + 1.883, -0.269, 0.524, 0.069, 0.307, 'casing')
    B(k * 1.218, y + 1.837, -0.234, 0.415, 0.036, 0.171, residential ? 'tungsten' : 'downlight')
  }
  const x = hand * (width * 0.5 + 0.572)
  S(x, y, 0, 0.691, 0.893, 0.765, residential ? 'leather' : 'porcelain')
  for (let j = 0; j < 3; j++)
    B(x, y + 0.223 + j * 0.245, 0.39, 0.591, 0.202, 0.043, residential ? 'teak' : 'pearl')
  if (residential) {
    C(x, y + 1.069, 0, 0.042, 0.364, 'brass')
    C(x, y + 1.324, 0, 0.215, 0.284, 'lantern')
    B(0, y + 1.836, -0.396, 1.29, 0.637, 0.047, 'mural')
  } else {
    screen(g, x, y + 0.894, -0.038, 0.718, 'vitals')
    C(-x, y + 1.214, -0.156, 0.025, 2.408, 'aluminum')
    B(-x, y + 2.341, -0.156, 0.446, 0.038, 0.044, 'silverEdge')
    panel(-x + 0.148, y + 2.082, -0.157, 0.174, 0.358, 0.082, 'frost')
    const a = -hand * 1.567
    B(a, y + 3.75, 0.88, 0.087, 0.251, 2.78, 'silverEdge')
    for (let j = 0; j < 10; j++) {
      B(a + 0.049 * (j % 2), y + 2.126, -0.26 + 0.109 * j, 0.061, 2.99, 0.133, j % 2 ? 'linen' : 'sage')
    }
    if (!ward) {
      B(0, y + 3.517, 0.691, 0.11, 0.77, 0.116, 'aluminum')
      C(0, y + 3.076, 0.691, 0.477, 0.135, 'pearl')
      for (let j = 0; j < 6; j++)
        C(
          0.304 * Math.cos((j * pi) / 3),
          y + 2.998,
          0.691 + 0.304 * Math.sin((j * pi) / 3),
          0.109,
          0.032,
          'downlight',
        )
    }
  }
}

function recovery({ B, S, C, panel }, y) {
  S(0, y, 0.586, 3.18, 0.182, 1.347, 'rubber')
  for (const s of sides) {
    for (const k of sides) C(k * 1.34, y + 0.588, 0.586 + s * 0.44, 0.052, 1.16, 'aluminum')
    C(0, y + 1.16, 0.586 + s * 0.44, 0.036, 3.21, 'teak', 'x')
    for (const j of [-1, 0, 1]) {
      const x = 1.24 * s + j * 0.217
      C(x, y + 1.421, -0.401, 0.028, 2.677, 'steel')
    }
  }
  for (let j = 0; j < 11; j++) C(0, y + 0.271 + j * 0.23, -0.391, 0.045, 3.131, 'teak', 'x')
  panel(-1.958, y + 0.365, 0.671, 0.51, 0.73, 0.932, 'blueBand')
}

function domestic(g, y, room, hand) {
  const { B, C, S, panel } = g
  if (room === 'lounge') {
    B(0, y + 0.026, 1.116, 4.684, 0.019, 3.354, 'carpet')
    S(0, y, 0, 3.303, 1.052, 1.113, null)
    panel(0, y + 0.246, 0, 3.31, 0.35, 1.111, 'leather')
    for (let j = -1; j <= 1; j++) {
      panel(j * 0.998, y + 0.458, 0.149, 0.986, 0.156, 0.803, 'velvet')
      panel(j * 0.998, y + 0.805, -0.367, 0.983, 0.807, 0.268, 'velvet', 0, -0.116)
    }
    for (const k of sides) panel(k * 1.573, y + 0.549, 0.035, 0.212, 0.413, 1.047, 'leather')
    panel(1.19 * hand, y + 0.767, -0.055, 0.465, 0.461, 0.209, 'linen', 0, -0.33, 0.18)
    S(0, y, 1.591, 1.792, 0.473, 0.735, null)
    for (const s of sides) B(s * 0.711, y + 0.214, 1.59, 0.081, 0.427, 0.63, 'brass')
    panel(0, y + 0.427, 1.591, 1.817, 0.097, 0.762, 'teak')
    for (let i = 0; i < 3; i++)
      B(0.276, y + 0.483 + i * 0.004, 1.564, 0.232, 0.003, 0.311, 'linen', i * 0.235)
    C(-0.54, y + 0.571, 1.547, 0.082, 0.174, 'cream')
    plant(g, -2.072, y, 0.127, 0.93)
    return
  }
  if (room === 'laundry') {
    S(0, y, 0, 3.846, 1.15, 1.04, 'wallPanel')
    for (let j = -1; j <= 1; j++) {
      B(j * 1.264, y + 0.559, 0.52, 1.223, 1.073, 0.042, 'pearl')
      C(j * 1.264, y + 0.503, 0.584, 0.396, 0.095, 'silverEdge', 'z')
      C(j * 1.264, y + 0.503, 0.644, 0.332, 0.042, 'glass', 'z')
      B(j * 1.264 + 0.253, y + 0.979, 0.556, 0.433, 0.132, 0.034, 'casing')
      B(j * 1.264 + 0.371, y + 0.994, 0.583, 0.128, 0.033, 0.018, 'aqua')
      for (let k = 0; k <= j + 2; k++)
        panel(j * 1.264, y + 1.21 + k * 0.108, 0, 0.804, 0.104, 0.599, k % 2 ? 'linen' : 'blueBand')
    }
    return
  }
  worktop(g, y, 4.176, room === 'coffee' ? 'teak' : 'sage', 'porcelain')
  if (room === 'coffee') {
    panel(-0.938, y + 1.248, -0.137, 1.193, 0.587, 0.558, 'silverEdge')
    B(-0.938, y + 1.228, 0.163, 1.042, 0.32, 0.067, 'casing')
    for (let j = 0; j < 4; j++) {
      for (let k = 0; k <= j; k++) C(0.287 + j * 0.331, y + 1.039 + 0.121 * k, 0.176, 0.082, 0.149, 'cream')
    }
    for (const s of sides) {
      C(0.48 * s, y + 3.327, 0.523, 0.014, 1.174, 'casing')
      C(0.48 * s, y + 2.764, 0.523, 0.278, 0.328, 'bronze')
      C(0.48 * s, y + 2.594, 0.523, 0.201, 0.026, 'tungsten')
    }
  } else {
    B(-0.657, y + 0.958, 0.032, 1.021, 0.026, 0.604, 'slate')
    C(-1.13, y + 1.184, -0.312, 0.031, 0.481, 'silverEdge')
    C(-1.13, y + 1.402, -0.111, 0.031, 0.408, 'silverEdge', 'z')
    for (let k = 0; k < 7; k++) {
      C(0.544 + 0.198 * k, y + 1.171, 0, 0.084, 0.42, k % 2 ? 'teal' : 'cream')
      C(0.544 + 0.198 * k, y + 1.401, 0, 0.059, 0.067, 'casing')
    }
    B(0, y + 1.953, -0.107, 4.068, 0.122, 0.575, 'teak')
    B(0, y + 1.886, 0.122, 3.421, 0.032, 0.087, 'tungsten')
  }
}

function supplies({ B, C, S, panel, leaf }, y, room) {
  const pharmacy = room === 'pharmacy',
    cases = room === 'stock' || room === 'baggage'
  const garden = room === 'nursery' || room === 'produce'
  const frame = pharmacy ? 'pearl' : garden ? 'teak' : 'casing'
  const tiers = cases ? 3 : garden ? 2 : 4,
    pitch = cases ? 0.743 : garden ? 1.053 : 0.584
  S(0, y, 0, 4.12, tiers * pitch + 0.145, 1.044, null)
  for (const k of [-1, 0, 1])
    for (const s of sides)
      B(k * 2.004, y + tiers * pitch * 0.5 + 0.068, s * 0.443, 0.072, tiers * pitch + 0.187, 0.077, frame)
  for (let i = 0; i <= tiers; i++) {
    const h = y + 0.124 + pitch * i
    B(0, h, 0, 4.155, 0.083, 0.976, frame)
    B(0, h, 0.491, 4.117, 0.052, 0.034, pharmacy ? 'blueBand' : garden ? 'brass' : 'safety')
    if (i === tiers) break
    if (garden) {
      B(0, h + 0.191, 0, 3.873, 0.268, 0.781, 'leather')
      B(0, h + 0.183, 0.394, 3.829, 0.199, 0.061, 'teak')
      for (let j = -5; j <= 5; j++) {
        for (let k = 0; k < 3; k++) {
          if (room === 'nursery')
            leaf?.(
              j * 0.347,
              h + 0.306,
              0,
              0.149,
              0.38 + 0.169 * Math.cos(i + j) ** 2,
              0.31,
              'leaf',
              k * 2.19 + j,
              -0.66,
            )
          else C(j * 0.334, h + 0.397, k * 0.207 - 0.204, 0.101, 0.187, j < 1 ? 'citrus' : 'redfruit')
        }
      }
      B(0, h + pitch - 0.067, 0, 3.812, 0.039, 0.114, 'downlight')
    } else if (cases) {
      for (let k = -1; k <= 1; k++) {
        const x = k * 1.279,
          soft = room === 'baggage'
        const color = soft
          ? ['blueBand', 'leather', 'casing', 'sunset'][(k + i + 1) % 4]
          : i % 2
            ? 'wood'
            : 'canvas'
        panel(x, h + 0.339, 0, 1.152, 0.574, 0.75, color)
        B(x, h + 0.304, 0.384, 0.244, 0.123, 0.029, 'linen')
        for (const s of sides)
          B(x + s * 0.366, h + 0.342, 0, 0.039, 0.585, 0.774, soft ? 'silverEdge' : 'slate')
        if (soft) B(x, h + 0.51, 0.401, 0.301, 0.045, 0.064, 'rubber')
      }
    } else {
      for (let j = 0; j < 8; j++) {
        const x = (j - 3.5) * 0.48,
          hh = 0.297 + 0.129 * Math.sin(j * 2 + i) ** 2
        B(
          x,
          h + 0.043 + hh * 0.5,
          0.143,
          0.415,
          hh,
          0.549,
          pharmacy ? 'pearl' : room === 'parts' ? 'paint' : j % 3 ? 'cream' : 'forest',
        )
        B(x, h + 0.159, 0.427, 0.349, 0.106, 0.031, pharmacy ? (j % 2 ? 'blueBand' : 'sunset') : 'ivory')
      }
    }
  }
}

function machinery(g, y, room) {
  const { B, S, C } = g
  if (room === 'power' || room === 'network') {
    const net = room === 'network'
    S(0, y, 0, 3.864, 2.668, 0.958, 'casing')
    for (let i = -1; i <= 1; i++) {
      const x = i * 1.272
      B(x, y + 1.411, 0.496, 1.215, 2.35, 0.106, net ? 'slate' : 'paint')
      for (let j = 0; j < 8; j++) {
        B(x, y + 0.44 + j * 0.256, 0.553, 0.989, 0.184, 0.06, 'casing')
        B(
          x - 0.362,
          y + 0.447 + j * 0.256,
          0.593,
          0.113,
          0.042,
          0.018,
          j === 1 ? 'beacon' : net ? 'aqua' : 'safety',
        )
        B(x + 0.208, y + 0.447 + j * 0.256, 0.592, 0.419, 0.027, 0.018, 'steel')
      }
      if (!net) B(x, y + 1.665, 0.623, 0.799, 0.487, 0.051, 'vitals')
      B(x, y + 2.778, 0.037, 0.144, 0.5, 0.164, 'casing')
    }
    B(0, y + 2.997, 0.021, 4.978, 0.244, 0.467, 'steel')
    B(0, y + 2.801, 0.351, 4.137, 0.044, 0.236, net ? 'coldStrip' : 'downlight')
    return
  }
  S(0, y, 0.126, 4.131, 0.337, 1.463, 'slate')
  const hue = room === 'motor' ? 'paint' : room === 'pump' ? 'blueBand' : 'sunset'
  if (room === 'drums' || room === 'tyres' || room === 'cables') {
    for (const k of [-1, 0, 1]) {
      const x = k * 1.335
      if (room === 'drums') {
        C(x, y + 1.193, 0, 0.536, 1.71, k ? 'paint' : 'sunset')
        for (const j of [-1, 0, 1]) C(x, y + 1.183 + j * 0.755, 0, 0.556, 0.061, 'silverEdge')
        B(x, y + 1.567, 0.54, 0.277, 0.172, 0.02, 'ivory')
      } else if (room === 'tyres') {
        for (let j = 0; j < (k === 1 ? 2 : 4); j++) {
          const h = y + 0.56 + j * 0.436
          C(x, h, 0, 0.619, 0.395, 'rubber')
          C(x, h + 0.213, 0, 0.384, 0.042, 'steel')
          C(x, h + 0.235, 0, 0.263, 0.018, 'casing')
        }
      } else {
        C(x, y + 1.063, 0, 0.478, 1.064, 'rubber', 'x')
        for (let i = -4; i <= 4; i++)
          C(x + 0.103 * i, y + 1.063, 0, 0.506, 0.087, k ? 'bronze' : 'casing', 'x')
        for (const s of sides) C(x + s * 0.523, y + 1.063, 0, 0.672, 0.086, 'teak', 'x')
      }
    }
    S(0, y + 0.337, 0, 3.96, 1.422, 1.027, null)
    return
  }
  S(0, y + 0.337, 0, 3.784, 1.344, 1.013, null)
  C(0, y + 0.988, 0.042, 0.277, 3.766, 'aluminum', 'x')
  for (const k of sides) {
    const x = k * 1.22
    B(x, y + 0.502, 0.052, 0.839, 0.351, 1.042, 'steel')
    C(x, y + 1.079, 0, 0.574, 1.051, hue, 'x')
    for (const j of [-2, -1, 0, 1, 2])
      C(x + j * 0.182, y + 1.079, 0, 0.624, 0.053, j === -2 ? 'silverEdge' : hue, 'x')
    if (room === 'axle') {
      C(x, y + 1.079, 0.018, 0.824, 0.108, 'steel', 'x')
      continue
    }
    C(x, y + 2.232, 0, 0.169, 1.477, 'silverEdge')
    C(x, y + 2.536, 0.235, 0.282, 0.127, 'casing', 'z')
    C(x, y + 2.536, 0.308, 0.216, 0.027, 'linen', 'z')
    B(x, y + 2.567, 0.334, 0.023, 0.241, 0.025, 'sunset', 0, 0, k * 0.84)
  }
  if (room !== 'axle') C(0, y + 2.976, 0, 0.209, 3.68, hue, 'x')
}

function station(g, y, room, hand) {
  const { B, C, S, panel } = g
  const lab = room === 'lab' || room === 'sample',
    work = room === 'bench' || room === 'ore'
  const reception = room === 'reception',
    control = room === 'control'
  if (room === 'board') {
    B(0, y + 1.862, -0.493, 4.624, 3.707, 0.161, 'teak')
    B(0, y + 2.031, -0.369, 2.917, 1.545, 0.122, 'casing')
    B(0, y + 2.031, -0.298, 2.819, 1.444, 0.02, 'monitor')
    S(0, y, 0.974, 2.972, 0.792, 1.061, null)
    panel(0, y + 0.753, 0.974, 3.09, 0.082, 1.148, 'teak')
    for (let k = -1; k <= 1; k++) {
      B(k * 0.979, y + 0.407, 0.974, 0.123, 0.77, 0.832, 'brass')
      chair(g, k * 0.973, y, 1.968, 'leather')
    }
    return
  }
  if (room === 'scan') {
    S(0, y, 0.094, 4.182, 1.032, 1.091, 'aluminum')
    B(0, y + 1.042, 0.099, 4.32, 0.116, 1.185, 'rubber')
    for (let j = -8; j <= 8; j++) C(j * 0.239, y + 1.098, 0.114, 0.052, 0.957, 'steel', 'z')
    S(0.312, y + 1.082, 0.084, 2.138, 1.344, 1.051, null)
    B(0.312, y + 1.815, 0.095, 2.31, 1.394, 1.08, 'wallPanel')
    B(0.312, y + 1.923, 0.661, 1.856, 0.939, 0.073, 'casing')
    B(0.312, y + 1.923, 0.706, 1.643, 0.809, 0.023, 'monitor')
    for (const k of sides) B(0.312 + k * 1.114, y + 1.811, 0.095, 0.154, 1.389, 1.157, 'blueBand')
    return
  }
  worktop(
    g,
    y,
    4.082,
    lab ? 'linen' : work ? 'paint' : reception ? 'teak' : 'casing',
    lab ? 'pearl' : work ? 'aluminum' : 'teak',
  )
  if (lab || work) {
    for (const k of sides) B(k * 1.994, y + 1.694, -0.326, 0.087, 1.55, 0.194, 'steel')
    B(0, y + 2.459, -0.114, 4.128, 0.233, 0.691, work ? 'steel' : 'blueBand')
    B(0, y + 2.317, 0.128, 3.788, 0.052, 0.146, 'downlight')
    if (lab) {
      for (let i = 0; i < 5; i++) {
        const h = 0.279 + 0.231 * (i % 3) * 0.5,
          x = i * 0.229 - 1.801
        C(x, y + 0.949 + h * 0.5, 0.162, 0.096, h, i % 2 ? 'blueBand' : 'frost')
        C(x, y + 1.008 + h, 0.162, 0.054, 0.129, 'silverEdge')
      }
      B(-0.092, y + 1.228, -0.061, 0.96, 0.569, 0.622, 'wallPanel')
      B(-0.092, y + 1.312, 0.252, 0.74, 0.167, 0.042, 'screen')
      for (let i = -2; i <= 2; i++)
        C(i * 0.161 - 0.092, y + 1.652, -0.061, 0.045, 0.28, i === 1 ? 'sunset' : 'blueBand')
    } else {
      B(-0.711, y + 1.642, -0.341, 2.326, 1.365, 0.092, 'slate')
      for (let i = 0; i < 8; i++) {
        const x = i * 0.232 - 1.543
        B(x, y + 1.781, -0.236, 0.047, 0.588 - (i % 3) * 0.081, 0.05, 'silverEdge')
        B(x, y + 1.529, -0.237, 0.077, 0.22, 0.081, i % 3 ? 'sunset' : 'teal')
      }
      if (room === 'ore')
        for (let i = 0; i < 6; i++)
          B(-1.71 + i * 0.33, y + 1.147, 0.126, 0.25, 0.354, 0.217, 'porcelain', 0.63, 0, 0.23)
      else panel(-1.189, y + 1.074, 0.125, 0.971, 0.293, 0.591, 'sunset')
    }
    screen(g, 1.212, y + 0.947, -0.122, 0.978, lab ? 'vitals' : 'monitor')
  } else {
    screen(g, 0, y + 0.946, -0.181, 1.306)
    if (control) {
      for (const k of sides) screen(g, k * 1.271, y + 0.946, -0.121, 1.152, 'vitals')
      B(0, y + 2.419, -0.284, 3.842, 0.857, 0.137, 'casing')
      B(0, y + 2.419, -0.209, 3.777, 0.769, 0.019, 'monitor')
    } else {
      for (let j = 0; j < 5; j++)
        B(
          hand * 1.37,
          y + 0.977 + j * 0.066,
          0.02,
          0.517,
          0.064,
          0.395,
          j % 2 ? 'cream' : 'blueBand',
          j * 0.064,
        )
      C(-hand * 1.36, y + 1.059, 0.059, 0.109, 0.221, 'pearl')
    }
    if (!reception) {
      S(0.14, y, 1.134, 0.596, 0.965, 0.598, null)
      chair(g, 0.14, y, 1.134, 'casing')
    } else B(0, y + 0.81, 0.522, 3.953, 0.028, 0.024, 'tungsten')
  }
}

export function fixture(g, y, room, hand) {
  if (['bed', 'ward', 'clinic'].includes(room)) clinical(g, y, room, hand)
  else if (room === 'therapy') recovery(g, y)
  else if (['kitchen', 'wash', 'laundry', 'lounge', 'coffee'].includes(room)) domestic(g, y, room, hand)
  else if (
    ['grocery', 'parts', 'pantry', 'produce', 'pharmacy', 'stock', 'baggage', 'nursery'].includes(room)
  )
    supplies(g, y, room)
  else if (['cables', 'motor', 'axle', 'pump', 'power', 'network', 'drums', 'tyres'].includes(room))
    machinery(g, y, room)
  else if (['archive', 'records', 'library'].includes(room)) records(g, y, room)
  else station(g, y, room, hand)
}

// Freestanding equipment. Keep its short side toward the door or the clear
// cross-aisle, distinct from the long fitted runs on the outside walls.
export function roomIsland(g, y, room, hand, accent) {
  const { B, C, S, panel } = g
  if (['coffee', 'lounge', 'kitchen', 'library', 'board'].includes(room)) {
    S(0, y, 0, 2.287, 0.819, 0.844, null)
    C(0, y + 0.057, 0, 0.329, 0.102, 'brass')
    C(0, y + 0.417, 0, 0.055, 0.726, 'casing')
    C(0, y + 0.768, 0, 0.498, 0.073, 'teak')
    C(0.147, y + 0.889, 0, 0.078, 0.171, 'pearl')
    B(-0.126, y + 0.817, 0.034, 0.211, 0.015, 0.291, 'linen', -0.533)
    for (const s of sides) {
      const local = g.frame(s * 0.874, 0, (s * pi) / 2)
      chair(local, 0, y, 0, 'velvet')
    }
    C(0, y + 3.389, 0, 0.014, 1.071, 'brass')
    C(0, y + 2.86, 0, 0.349, 0.118, 'casing')
    C(0, y + 2.798, 0, 0.276, 0.029, 'tungsten')
    return
  }
  if (['reception', 'baggage', 'therapy', 'scan'].includes(room)) {
    S(0, y, 0, 2.34, 0.914, 0.628, null)
    B(0, y + 0.319, 0, 2.346, 0.092, 0.126, 'silverEdge')
    for (const s of sides) {
      B(s * 0.871, y + 0.199, 0, 0.093, 0.382, 0.071, 'casing')
      B(s * 0.871, y + 0.032, 0, 0.134, 0.047, 0.566, 'silverEdge')
    }
    for (let i = -1; i <= 1; i++) {
      const x = i * 0.762
      panel(x, y + 0.447, 0, 0.704, 0.117, 0.559, accent)
      panel(x, y + 0.704, -0.274, 0.704, 0.586, 0.082, accent, 0, -0.19)
      for (const s of sides) B(x + s * 0.327, y + 0.561, 0, 0.028, 0.048, 0.471, 'silverEdge')
    }
    return
  }
  if (['office', 'records', 'archive', 'lab', 'sample', 'control', 'pharmacy', 'bed'].includes(room)) {
    const home = room === 'bed',
      lab = ['sample', 'pharmacy', 'lab'].includes(room)
    worktop(g, y, 2.437, home ? 'leather' : lab ? 'pearl' : 'teal', home ? 'teak' : 'porcelain', 0.818)
    if (lab) {
      B(-0.667, y + 0.926, 0, 0.767, 0.123, 0.437, 'aluminum')
      for (let i = 0; i < 6; i++) {
        const x = -0.958 + i * 0.117
        C(x, y + 1.105, 0, 0.041, 0.242, 'frost')
        C(x, y + 1.227, 0, 0.045, 0.038, i % 3 ? 'blueBand' : 'sunset')
      }
      panel(0.691, y + 1.038, -0.076, 0.712, 0.387, 0.494, 'wallPanel')
      B(0.691, y + 1.073, 0.184, 0.573, 0.174, 0.046, 'screen')
    } else if (!home) screen(g, -0.42, y + 0.854, -0.21, 0.904)
    else {
      C(-0.756, y + 1.017, 0, 0.057, 0.34, 'bronze')
      C(-0.756, y + 1.181, 0, 0.208, 0.26, 'lantern')
    }
    if (!lab)
      for (let k = 0; k <= 3; k++)
        B(0.649, y + 0.875 + 0.047 * k, -0.04, 0.519, 0.045, 0.361, k === 2 ? 'leather' : 'linen', k * 0.047)
    return
  }
  if (['ward', 'clinic', 'laundry', 'wash'].includes(room)) {
    S(0, y, 0, 1.194, 0.931, 0.643, null)
    for (const s of sides)
      for (const k of sides) {
        C(0.535 * s, y + 0.102, k * 0.241, 0.092, 0.075, 'casing', 'x')
        C(0.529 * s, y + 0.568, k * 0.236, 0.028, 0.901, 'silverEdge')
      }
    for (let j = 0; j < 3; j++) {
      B(0, y + 0.228 + j * 0.342, 0, 1.14, 0.065, 0.612, 'silverEdge')
      if (j < 2) panel(0, y + 0.349 + j * 0.342, 0, 0.974, 0.158, 0.522, j ? 'linen' : accent)
    }
    for (let j = 0; j < 4; j++) {
      C(-0.418 + j * 0.139, y + 1.067, 0, 0.061, 0.237, 'linen')
      C(-0.418 + j * 0.139, y + 1.214, 0, 0.059, 0.054, j % 2 ? 'sunset' : 'blueBand')
    }
    panel(0.304, y + 1.029, 0, 0.36, 0.169, 0.319, 'blueBand')
    return
  }
  if (['grocery', 'pantry', 'produce', 'nursery'].includes(room)) {
    worktop(g, y, 2.518, 'teak', 'teak', 0.72)
    for (const s of [-1, 0, 1]) {
      B(s * 0.764, y + 0.851, 0, 0.719, 0.174, 0.82, 'leather')
      for (let k = 0; k < 9; k++) {
        const u = s * 0.764 + ((k % 3) - 1) * 0.214,
          v = (Math.floor(k / 3) - 1) * 0.22
        C(u, y + 0.976, v, 0.103, 0.175, s < 0 ? 'redfruit' : s ? 'citrus' : 'sage')
      }
    }
    return
  }
  const high = ['parts', 'stock', 'drums', 'tyres', 'ore'].includes(room)
  const size = high ? 2 : 1
  S(0, y, 0, 2.131, 0.144 + size * 0.547, 0.993, null)
  for (const k of [-1, 0, 1]) B(k * 0.872, y + 0.084, 0, 0.193, 0.159, 1.038, 'wood')
  B(0, y + 0.167, 0, 2.231, 0.065, 1.053, 'teak')
  for (let i = 0; i < size; i++)
    for (const k of sides) {
      const x = k * 0.532,
        h = y + 0.456 + i * 0.534,
        z = hand * 0.02 * k
      if (k === hand && i === 1) continue
      B(x, h, z, 1.039, 0.509, 0.886, high ? 'cream' : 'canvas')
      for (const s of sides) B(x + s * 0.303, h, z, 0.044, 0.514, 0.911, 'rubber')
      B(x, h + 0.045, z + 0.446, 0.287, 0.166, 0.021, 'linen')
      B(x, h + 0.064, z + 0.461, 0.203, 0.041, 0.016, 'slate')
    }
}
