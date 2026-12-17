import * as T from 'three'
import { bar, box, cyl, group, mesh, plane } from './render.js'
import { lobby, lanes, bayWidth } from './trialLayout.js'

const half = Math.PI / 2
function hose(g, points, r, m) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
  mesh(g, new T.TubeGeometry(curve, points.length * 7, r, 7, false), m)
}
function locker(g, s, x, y, z, w, h, d) {
  const o = group(g, x, y, z)
  box(o, 0, h * 0.47, 0, w, h * 0.93, d, s.crate, 0.025)
  box(o, 0, h * 0.89, 0, w + 0.012, h * 0.15, d + 0.015, s.plate, 0.012)
  box(o, 0, h * 0.98, 0, w, 0.04, d, s.crate, 0.014)
  box(o, 0, h * 0.67, d / 2, 0.22, 0.038, 0.036, s.black, 0.006)
  for (const k of [-1, 1]) {
    box(o, k * w * 0.34, h * 0.81, d * 0.5, 0.047, 0.078, 0.028, s.lip, 0.004)
    box(o, k * w * 0.46, h * 0.48, d * 0.48, 0.033, h * 0.67, 0.036, s.steel)
  }
  plane(o, 0, 0.007, 0, w * 1.8, d * 1.7, s.shade, 0, true)
  return o
}
function pylon(g, s, x, z) {
  box(g, x, 0.025, z, 0.28, 0.05, 0.28, s.rubber, 0.012)
  for (let i = 0; i < 7; i++)
    cyl(
      g,
      x,
      0.076 + 0.068 * i,
      z,
      0.13 - i * 0.013,
      0.069,
      i % 2 ? s.ochre : s.rubber,
      'y',
      12,
      0.117 - i * 0.013,
    )
}

function serviceCorner(g, s, light, fence) {
  // The recess continues beyond the booth fronts. Leave room to walk
  // around the column and see the return face of the wall.
  box(g, -2.82, 1.94, -4.61, 3.48, 3.92, 0.38, s.base)
  box(g, -3.245, 1.946, -3.37, 0.269, 3.892, 2.148, s.wall)
  box(g, -2.29, 3.44, -3.16, 2.109, 1.097, 2.73, s.rib, 0.017)
  box(g, -3.83, 3.32, -2.55, 1.29, 0.36, 0.38, s.rib)
  for (let j = 0; j < 4; j++) {
    const x = -4.435 + j * 0.355
    box(g, x, 1.535, -2.47, 0.046, 3.07, 0.069, s.plate)
  }
  fence(g, s, -3.91, 1.535, -2.43, 1.101, 3.07, 0)
  for (const y of [0.084, 1.057, 2.02, 2.93]) box(g, -3.91, y, -2.42, 1.101, 0.046, 0.067, s.steel)
  for (const k of [-1, 1])
    bar(g, [-3.92 + k * 0.54, 0.11, -2.473], [-3.92 - k * 0.54, 2.96, -2.473], 0.022, s.steel)
  box(g, -2.116, 1.47, -4.718, 2.102, 2.94, 0.087, s.dark)
  box(g, -2.505, 0.5, -4.617, 1.03, 1, 0.133, s.wood)
  box(g, -2.682, 1.185, -4.611, 0.547, 0.375, 0.142, s.crate, 0.027)
  fence(g, s, -2.124, 1.387, -4.36, 1.99, 2.774, 0)
  for (const y of [0.118, 2.757]) box(g, -2.124, y, -4.36, 1.97, 0.091, 0.103, s.ochre)
  for (const x of [-3.08, -1.16]) box(g, x, 1.401, -4.362, 0.089, 2.791, 0.094, s.ochre)
  locker(g, s, -2.489, 0.01, -3.852, 0.719, 0.415, 0.916).rotation.y = -0.12
  const bin = locker(g, s, -2.446, 0.454, -3.914, 0.526, 0.31, 0.442)
  box(bin, 0, 0.524, -0.104, 0.52, 0.419, 0.055, s.plate, 0.013).rotation.x = -0.33
  box(bin, 0, 0.524, -0.08, 0.465, 0.362, 0.056, s.black, 0.009).rotation.x = -0.33
  pylon(g, s, -2.929, -2.138)
  cyl(g, -3.021, 2.649, -3.5, 0.043, 1.721, s.ochre, 'z')
  cyl(g, -3.021, 2.56, -2.697, 0.041, 0.189, s.ochre)
  box(g, -3.039, 2.428, -2.704, 0.143, 0.133, 0.114, s.steel)
  const post = group(g, -3.286, 0, -2.318)
  box(post, 0, 1.897, -0.125, 0.355, 3.794, 0.36, s.wall)
  cyl(post, 0, 1.18, 0.157, 0.088, 0.47, s.red, 'y', 22)
  cyl(post, 0, 1.453, 0.157, 0.088, 0.08, s.red, 'y', 22, 0.041)
  cyl(post, 0, 1.512, 0.157, 0.046, 0.062, s.plate)
  cyl(post, 0, 0.956, 0.157, 0.09, 0.032, s.black)
  box(post, 0.047, 1.556, 0.149, 0.16, 0.018, 0.038, s.red)
  box(post, 0, 1.24, 0.245, 0.072, 0.124, 0.005, s.ivory)
  box(post, 0, 1.69, 0.1, 0.14, 0.124, 0.065, s.red)
  box(post, 0, 1.963, 0.098, 0.218, 0.036, 0.112, s.amber)
  light(0xffb258, 0.33, -3.286, 1.91, -1.946, 1.07)
  hose(
    post,
    [
      [-0.028, 1.533, 0.171],
      [-0.14, 1.554, 0.13],
      [-0.146, 1.24, 0.155],
      [-0.135, 1.129, 0.217],
    ],
    0.017,
    s.rubber,
  )
  for (let j = 0; j < 5; j++) {
    const loop = mesh(
      g,
      new T.TorusGeometry(0.271 + j * 0.011, 0.017, 7, 36),
      s.cable,
      -3.076 + j * 0.023,
      0.946,
      -2.887 + j * 0.016,
    )
    loop.rotation.y = half
    loop.scale.y = 1.47 + j * 0.077
  }
  bar(g, [-3.18, 1.352, -2.89], [-2.896, 1.352, -2.89], 0.022, s.plate)
  hose(
    g,
    [
      [-2.94, 0.699, -2.67],
      [-2.951, 0.097, -2.86],
      [-2.18, 0.026, -2.59],
      [-2.013, 0.02, -2.392],
      [-1.858, 0.023, -2.701],
      [-1.408, 0.019, -3.089],
      [-1.803, 0.021, -2.654],
      [-2.04, 0.029, -2.365],
      [-2.181, 0.019, -2.687],
      [-2.604, 0.021, -2.415],
      [-2.407, 0.023, -2.123],
      [-2.712, 0.025, -1.691],
      [-3.778, 0.025, -1.395],
    ],
    0.014,
    s.ochre,
  )
  hose(
    g,
    [
      [-2.992, 0.734, -3.116],
      [-2.846, 0.052, -2.686],
      [-2.353, 0.029, -2.736],
      [-2.011, 0.023, -2.47],
      [-2.397, 0.027, -2.53],
      [-2.768, 0.024, -1.664],
      [-3.71, 0.022, -1.341],
    ],
    0.01,
    s.cable,
  )
  cyl(g, -3.59, 0.348, -2.193, 0.338, 0.238, s.burlap, 'z', 44)
  for (let j = 0; j < 16; j++)
    cyl(g, -3.59, 0.348, -2.074 + j * 0.001, 0.322 - 0.02 * j, 0.017, j % 2 ? s.burlap : s.wall, 'z', 44)
  plane(g, -3.59, 0.008, -2.19, 1.12, 0.78, s.shade, 0, true)
  plane(g, -2.342, 0.011, -1.833, 2.426, 0.081, s.stripes, 0, true)
  box(g, -3.73, 0.002, -0.062, 0.211, 0.013, 5.974, s.dark)
  for (let j = 0; j < 74; j++) box(g, -3.73, 0.01, -3.016 + j * 0.08, 0.213, 0.012, 0.027, s.steel)
  for (const z of [-1.33, -1.384]) cyl(g, -3.744, 0.022, z, 0.035, 0.15, s.rubber, 'x')
}

function door(g, s, light) {
  const door = group(g, lobby.right - 0.05, 0, -0.49)
  door.rotation.y = -half
  box(door, 0, 1.66, -0.15, 4.87, 3.32, 0.27, s.black)
  for (const y of [0.387, 0.851]) {
    box(door, 0, y, 0.101, 4.52, 0.112, 0.094, s.dark)
    box(door, 0, y + 0.049, 0.14, 4.52, 0.023, 0.039, s.lip)
  }
  box(door, 0, 2.976, 0.072, 4.573, 0.222, 0.13, s.plate)
  for (let i = -2; i <= 2; i++) box(door, i * 0.719, 1.846, 0.118, 0.092, 2.076, 0.058, s.steel, 0.018)
  for (let i = 0; i < 9; i++) box(door, -2.105, 0.565 + i * 0.28, 0.143, 0.078, 0.129, 0.056, s.lip)
  for (let j = 0; j < 5; j++) box(door, 0.128 * j - 0.235, 2.093, 0.159, 0.076, 0.019, 0.008, s.lip)
  plane(door, -1.317, 0.553, 0.166, 0.423, 0.497, s.grit)
  plane(door, 0, 0.009, 0.34, 6.132, 1.093, s.shade, 0, true)
  for (let j = 0; j < 6; j++) {
    const x = (j - 2.5) * 0.726
    box(door, x, 1.66, 0.018, 0.706, 2.89, 0.064, s.steel, 0.028)
    box(door, x, 1.77, 0.051, 0.639, 2.217, 0.036, s.plate, 0.017)
    box(door, x, 1.77, 0.071, 0.585, 2.113, 0.022, s.steel, 0.011)
    box(door, x, 1.05, 0.084, 0.127, 0.014, 0.012, s.lip)
    for (const y of [0.38, 0.52, 0.605, 2.91]) box(door, x, y, 0.056, 0.694, 0.017, 0.012, s.lip)
  }
  for (const k of [-1, 1]) {
    box(door, k * 2.291, 1.64, 0.04, 0.174, 3.28, 0.15, s.plate)
    for (let j = 0; j < 6; j++) box(door, k * 2.272, 0.68 + j * 0.328, 0.143, 0.12, 0.15, 0.149, s.lip, 0.014)
    box(door, k * 1.76, 0.46, 0.165, 0.1, 0.07, 0.074, s.ruby)
  }
  box(door, 0, 0.195, 0.083, 4.66, 0.17, 0.201, s.black)
  box(door, 0, 0.088, 0.145, 4.61, 0.033, 0.192, s.lip)
  box(door, 0, 3.176, 0.032, 4.83, 0.062, 0.15, s.skylight)
  light(0xff3f23, 0.29, 7.84, 0.37, -2.25, 1.21)
  for (const z of [-3.035, 2.14]) {
    box(g, 8.17, 1.72, z, 0.396, 3.44, 0.64, s.wall)
    box(g, 7.959, 0.135, z, 0.04, 0.067, 0.21, s.amber)
    box(g, 7.94, 0.381, z + 0.25, 0.096, 0.76, 0.094, s.ochre)
    for (let i = 0; i < 5; i++)
      box(g, 7.936, i * 0.15 + 0.092, z + 0.25, 0.106, 0.075, 0.099, s.black).rotation.x = 0.26
  }
}
export function serviceAisle(g, s, light, fence, rng) {
  const { left, right, height, back } = lobby
  const mid = (left + right) / 2,
    w = right - left
  // Recessed rolling door, painted concrete return walls and storage cages.
  box(g, right + 0.156, height * 0.5, 0, 0.279, height, 7.9, s.wall)
  box(g, left - 0.133, height * 0.5, 0, 0.267, height, 9.4, s.rib)
  box(g, mid, height * 0.5, back + 0.119, w, height, 0.238, s.base)
  box(g, mid, 1.952, back - 0.002, w, 1.981, 0.061, s.dark)
  for (let i = 0; i < 9; i++) {
    const x = left + 0.74 + i * 1.49
    const y = 0.9 + rng() * 0.4
    box(g, x, y, 3.43, 1.27, 0.526, 0.227, i % 2 ? s.wood : s.crate)
    box(g, x, 1.44, 3.219, 0.045, 2.865, 0.049, s.plate)
    box(g, x, 1.502, 3.212, 1.454, 0.059, 0.049, s.plate)
    bar(g, [x - 0.7, 0.56, 3.25], [x + 0.71, 1.48, 3.25], 0.024, s.steel)
    for (let j = 0; j < 2; j++) cyl(g, x, 1.91 + j * 0.23, 3.42, 0.083, 1.518, j ? s.plate : s.ochre, 'x')
  }
  fence(g, s, mid, 1.82, 3.224, w, 2.16, Math.PI)
  box(g, mid, 0.407, 3.34, w, 0.814, 0.24, s.wall)
  box(g, mid, 3.147, 3.209, w, 0.491, 0.71, s.rib)
  for (const z of [2.21, 2.57]) {
    cyl(g, mid, 3.658, z, 0.098, w, s.ochre, 'x')
    for (let j = 0; j < 7; j++) cyl(g, left + 1.66 * j, 3.658, z, 0.114, 0.076, s.plate, 'x')
  }
  for (let i = 0; i < 9; i++) {
    const x = left + 0.752 + i * 1.49
    box(g, x, 3.166, 2.843, 1.111, 0.197, 0.05, s.black)
    for (let j = 0; j < 4; j++) box(g, x, 3.092 + j * 0.05, 2.814, 1.109, 0.012, 0.017, s.lip)
  }
  for (const x of [left + 0.2, right - 0.16]) {
    box(g, x, 3.46, 0, 0.51, 0.615, 7.67, s.rib)
    for (let i = 0; i < 3; i++) {
      box(g, x + (x > 0 ? -0.265 : 0.265), 3.46, -2.35 + i * 2.35, 0.011, 0.23, 1.87, s.dark)
      for (let j = 0; j < 5; j++)
        box(g, x + (x > 0 ? -0.279 : 0.279), 3.36 + j * 0.05, -2.35 + i * 2.35, 0.01, 0.012, 1.899, s.steel)
    }
  }
  for (let j = 0; j < 15; j++) {
    const x = rng() * 10.41 - 2.79,
      z = rng() * 4.38 - 2.21
    const patch = plane(g, x, 0.007, z, 0.27 + rng() * 1.58, 0.31 + rng() * 0.7, s.grit, 0, true)
    patch.rotation.z = rng() * Math.PI
  }
  for (const x of lanes) {
    plane(g, x, 0.009, -3.864, 2.84, 1.87, s.shade, 0, true)
    plane(g, x, 0.009, 3.133, 4.62, 1.36, s.shade, 0, true)
  }
  for (let j = 0; j < 7; j++) {
    const x = left + 0.902 + j * 1.89
    box(g, x, 3.67, -2.339, 1.899, 0.022, 0.036, s.plate)
    box(g, x, 3.67, -2.33, 0.068, 0.087, 0.055, s.lip)
  }
  const cam = group(g, 1.13, 3.72, -2.318)
  bar(cam, [0, 0.064, 0], [0, -0.064, 0.148], 0.026, s.steel)
  box(cam, 0, -0.073, 0.144, 0.161, 0.146, 0.311, s.wall, 0.018).rotation.x = 0.27
  cyl(cam, 0, -0.119, 0.294, 0.057, 0.051, s.black, 'z').rotation.x += 0.27
  door(g, s, light)
  serviceCorner(g, s, light, fence)
  for (const x of [4.75, 7.45]) {
    locker(g, s, x, 0, 2.94, 1.02, 0.54, 0.551).rotation.y = Math.PI
    pylon(g, s, x - 0.491, 2.559)
  }
  // Worn slab seams, recessed fasteners and the numbered chevron line.
  for (let i = -1; i <= 4; i++) {
    const x = (i - 0.5) * bayWidth
    box(g, x, 0.002, -0.08, 0.018, 0.004, 7.24, s.dark)
    box(g, x + 0.016, 0.003, -0.08, 0.009, 0.004, 7.24, s.lip)
    for (const z of [-2.79, -0.982, 1.056, 3.104]) {
      box(g, x + bayWidth * 0.5, 0.002, z, bayWidth, 0.005, 0.018, s.black)
      for (const k of [-1, 1]) cyl(g, x + 0.067 * k, 0.003, z + 0.059, 0.016, 0.009, s.plate, 'y', 8)
    }
  }
  for (const x of lanes) plane(g, x, 0.012, -2.685, bayWidth, 0.132, s.stripes, 0, true)
  for (const [x, z] of [
    [-1.153, -2.578],
    [7.657, -2.578],
  ]) {
    plane(g, x, 0.011, z, 1.55, 0.086, s.stripes, 0, true).rotation.z = half
  }
  for (let j = 0; j < 148; j++) {
    const x = rng() * 8.52 - 1.01,
      z = -3.18 + rng() * 1.94
    cyl(g, x, 0.009, z, 0.005, 0.034, s.gold, 'x', 6).rotation.y = rng() * 6.28
  }
}
