import { brace, fixedLadder, tower, walkway } from './industry.js'
import { localFrame } from './oasis.js'

const sides = [-1, 1],
  pi = Math.PI

// The gantry sits above the truck lane. Feet are confined to the two
// verges and the loading yard, with the central bay spanning the road.
function pipeBridge(f) {
  const { B, C, S, L } = f
  const start = -4,
    end = 35,
    width = end - start,
    mid = (end + start) * 0.5
  for (const x of [1.05, 10.8, 25.2, 29.44]) {
    for (const s of sides) {
      const z = s * 1.62
      S(x, 0, z, 0.84, 0.83, 0.91, 'cement')
      B(x, 0.896, z, 0.77, 0.138, 0.838, 'steel')
      S(x, 0.93, z, 0.37, 4.95, 0.39, 'teal')
      for (const k of sides) {
        B(x + k * 0.19, 3.38, z, 0.076, 4.91, 0.49, 'steel')
        brace(f, [x, 4.39, z], [x + k * 1.43, 5.89, z], 0.175, 'teal')
      }
      for (let i = 0; i < 4; i++) B(x, 1.07 + i * 0.36, z, 0.487, 0.173, 0.52, 'gold')
    }
    B(x, 5.86, 0, 0.54, 0.363, 3.9, 'steel')
    B(x, 6.031, 0, 0.592, 0.117, 3.981, 'safety')
    for (const s of sides) brace(f, [x, 4.67, s * 1.59], [x, 5.861, s * 0.35], 0.202, 'teal')
  }
  for (const s of sides) {
    const z = s * 1.62
    B(mid, 6.18, z, width, 0.265, 0.235, 'teal')
    B(mid, 7.918, z, width, 0.194, 0.227, 'sunset')
    B(mid, 8.058, z, width, 0.08, 0.307, 'safety')
    for (let j = 0; j <= 16; j++) {
      const x = start + (width * j) / 16
      B(x, 7, z, 0.117, 1.84, 0.148, 'steel')
      if (j < 16) brace(f, [x, j % 2 ? 6.2 : 7.91, z], [x + width / 16, j % 2 ? 7.91 : 6.2, z], 0.117, 'sunset')
    }
  }
  for (let i = 0; i < 3; i++) {
    const z = i - 0.98,
      y = i === 1 ? 6.697 : 6.561,
      r = i === 1 ? 0.401 : 0.294
    C(mid, y, z, r, width, i === 0 ? 'forest' : i === 1 ? 'aluminum' : 'safety', 'x')
    for (let j = 0; j < 8; j++) C(start + 2.07 + j * 4.47, y, z, r + 0.073, 0.168, 'steel', 'x')
  }
  for (let j = 0; j <= 8; j++) {
    const x = start + (j * width) / 8
    B(x, 6.159, 0, 0.246, 0.221, 3.421, 'steel')
    B(x, 7.891, 0, 0.18, 0.167, 3.193, 'teal')
    if (j % 2) B(x, 5.964, 0, 0.224, 0.162, 1.57, 'light')
  }
  for (const s of sides) {
    B(18, 6.666, s * 1.801, 5.27, 1.121, 0.143, 'teal')
    L(18, 6.658, s * 1.887, 5.12, 0.917, '80    /    限高 5 m', 'green', s < 0 ? pi : 0)
  }
  // Carry all three pipes through the roof of the angled filter hall.
  B(end + 0.86, 6.373, 0, 2.235, 1.361, 3.516, 'forest')
  B(end + 0.86, 7.086, 0, 2.33, 0.17, 3.702, 'aluminum')
  for (const z of [-1, 0, 1]) {
    C(end + 0.86, 5.255, z, 0.348, 1.441, 'steel')
    C(end + 0.86, 5.572, z, 0.44, 0.169, 'safety')
    C(end - 0.317, 6.629, z, 0.43, 0.239, 'teal', 'x')
  }
}

function recoveryTower(f) {
  const { B, C, L } = f
  tower(f, 4.38, 17.62, 'teal', 5, true)
  B(0, 0.369, 0, 4.617, 0.756, 4.617, 'cement')
  C(0, 8.9, 0, 1.55, 17.71, 'pearl')
  C(0, 0.784, 0, 1.791, 0.281, 'steel')
  C(0, 1.047, 0, 1.568, 0.26, 'forest')
  for (let i = 0; i < 9; i++) C(0, 1.39 + i * 1.797, 0, 1.618, 0.114, 'aluminum')
  for (const y of [7.24, 13.61, 17.741]) walkway(f, y, 5.09, 5.01, 'safety')
  fixedLadder(f, -1.256, 2.573, 18.98)
  for (const s of sides) {
    const x = 1.012 * s,
      h = s < 0 ? 6.134 : 10.717
    C(x, 17.91 + h / 2, 0, 0.621, h, 'pearl')
    for (let i = 0; i < 3; i++) C(x, 17.38 + h - i * 1.76, 0, 0.645, 0.943, 'sunset')
    C(x, h + 17.94, 0, 0.733, 0.169, 'steel')
    C(x, h + 18.024, 0, 0.519, 0.04, 'black')
    C(x + 0.638, h + 18.13, 0, 0.085, 0.212, 'beacon')
    C(s * 1.78, 9.241, 0.873, 0.183, 17.745, 'aluminum')
  }
  B(0, 15.77, 2.343, 3.99, 1.98, 0.177, 'forest')
  L(0, 15.77, 2.448, 3.91, 1.74, '80  /  R', 'green')
  // The upper header feeds the top of the eastbound rack.
  for (const s of sides) {
    const x = s * 0.52
    C(x, 8.36, 7.43, 0.239, 12.56, s < 0 ? 'aluminum' : 'forest', 'z')
    C(x, 7.77, 13.62, 0.248, 1.4, 'steel')
    for (let i = 0; i < 4; i++) C(x, 8.36, 3.345 + i * 3.079, 0.311, 0.169, 'steel', 'z')
  }
  for (const s of sides) {
    B(s * 1.117, 7.979, 7.84, 0.173, 0.341, 11.632, 'teal')
    brace(f, [s * 1.117, 6.183, 2.273], [s * 1.117, 7.96, 4.163], 0.112, 'steel')
  }
  for (let i = 0; i < 5; i++) B(0, 8.032, 2.441 + i * 2.799, 2.324, 0.184, 0.163, 'steel')
}

function tankFace(f, h) {
  const { C, frame } = f
  for (const y of [1.51, h * 0.69 - 0.981, h * 0.69 + 0.983]) C(0, y, 0, 7.255, 0.171, 'safety')
  const k = 0.822
  const side = frame(Math.sin(k) * 7.249, Math.cos(k) * 7.249, k)
  const { B, L } = side
  for (const y of [3.13, 6.95]) B(0, y, -0.19, 3.21, 0.164, 0.489, 'steel')
  B(0, 5.04, 0, 3.401, 4.74, 0.161, 'ivory')
  B(0, 5.618, 0.107, 3.208, 3.376, 0.118, 'forest')
  L(0, 5.604, 0.187, 3.125, 2.572, h > 12 ? '01' : '02', 'green')
  for (let i = -2; i <= 2; i++) B(0.51 * i, 3.44, 0.106, 0.219, 0.879, 0.103, 'gold', 0, 0, -0.544)
  for (const s of sides) {
    const x = s * 1.881
    side.C(x, 4.717, 0.09, 0.117, 7.451, 'aluminum')
    for (const y of [1.08, 8.361]) side.C(x, y, -0.201, 0.118, 0.773, 'aluminum', 'z')
    for (let j = 0; j < 4; j++) {
      B(x, 1.62 + j * 2.108, -0.188, 0.355, 0.133, 0.782, 'steel')
      side.C(x, 1.62 + j * 2.108, 0.09, 0.175, 0.229, 'steel')
    }
  }
}

function instruments(f, number) {
  const { B, C, L, panel } = f
  // This console, the supporting columns and the solid cabinet are
  // already present in the tank yard. Fit the trim around the existing sign.
  B(0, 6.296, 3.661, 9.797, 0.587, 0.174, 'forest')
  B(0, 6.588, 3.718, 9.936, 0.105, 0.147, 'safety')
  L(0, 6.288, 3.767, 4.762, 0.489, '西岭  /  计量台   0' + number, 'green')
  for (const s of sides) {
    const x = s * 3.863
    B(x, 0.264, 0, 0.408, 0.474, 0.447, 'steel')
    for (const z of [-0.92, 0.92]) B(s * 2.382, 6.361, z, 1.56, 0.194, 0.264, 'light')
    for (const j of sides) brace(f, [x, 4.681, 0], [x, 6.579, j * 2.69], 0.158, 'teal')
    for (let j = 0; j < 4; j++)
      B(s * (3.181 + j * 0.411), 6.301, 3.764, 0.157, 0.55, 0.049, 'safety', 0, 0, -s * 0.531)
    B(1.368 * s, 1.981, 1.605, 0.094, 3.596, 0.126, 'aluminum')
    B(1.468 * s, 1.98, 0, 0.119, 3.498, 2.894, 'teal')
    for (let j = 0; j < 10; j++)
      B(1.58 * s, 1.375 + 0.133 * j, 0.115, 0.154, 0.064, 2.12, 'steel', 0, 0, 0.25 * s)
  }
  B(0, 0.216, 0, 2.94, 0.321, 3.215, 'steel')
  B(0, 3.241, 1.618, 2.346, 0.338, 0.128, 'rubber')
  for (let i = 0; i < 9; i++) B(-1.018 + i * 0.248, 3.243, 1.716, 0.093, 0.326, 0.086, 'steel')
  panel(0, 0.969, 1.627, 2.31, 1.116, 0.177, 'steel')
  B(0, 0.987, 1.731, 2.138, 0.982, 0.061, 'teal')
  for (let j = 0; j < 3; j++) {
    const x = (j - 1) * 0.667
    C(x, 1.149, 1.787, 0.237, 0.103, 'rubber', 'z')
    C(x, 1.149, 1.846, 0.197, 0.036, 'ivory', 'z')
    for (let i = -3; i <= 3; i++) {
      const angle = i * 0.683
      B(
        x - 0.161 * Math.sin(angle),
        1.149 + 0.161 * Math.cos(angle),
        1.866,
        0.016,
        0.043,
        0.008,
        'rubber',
        0,
        0,
        angle,
      )
    }
    const needle = (j - 1) * 0.904 - 0.271
    B(
      x - 0.045 * Math.sin(needle),
      1.149 + 0.045 * Math.cos(needle),
      1.874,
      0.022,
      0.197,
      0.016,
      'red',
      0,
      0,
      needle,
    )
    C(x, 1.149, 1.888, 0.026, 0.021, 'steel', 'z')
    B(x, 0.654, 1.771, 0.475, 0.179, 0.051, 'rubber')
    for (let i = -1; i <= 1; i++)
      C(x + 0.151 * i, 0.654, 1.824, 0.049, 0.07, i ? 'aluminum' : j === 0 ? 'aqua' : 'safety', 'z')
  }
}

function roadside(f) {
  const { B, C, S, grass, bush, L } = f
  // A short hose cabinet and a planted verge to the west of the supply cache.
  S(3.51, 0, -8.81, 2.825, 0.241, 1.531, 'cement')
  S(3.51, 0.241, -8.81, 2.112, 1.811, 0.881, 'sunset')
  B(3.51, 2.136, -8.81, 2.316, 0.149, 1.146, 'steel')
  B(3.51, 2.234, -8.81, 2.354, 0.062, 1.189, 'sunset')
  B(3.51, 1.792, -8.339, 1.991, 0.384, 0.073, 'ivory')
  L(3.51, 1.791, -8.291, 1.898, 0.341, '消 防   /   08', 'rust')
  for (const s of sides) {
    const x = 3.51 + s * 0.502
    B(x, 0.989, -8.331, 0.917, 1.142, 0.094, 'steel')
    B(x, 0.989, -8.269, 0.821, 1.061, 0.077, 'sunset')
    B(x, 1.1, -8.216, 0.51, 0.512, 0.047, 'glass')
    B(x - s * 0.316, 0.812, -8.16, 0.073, 0.25, 0.091, 'aluminum')
    C(3.51 + s * 1.24, 0.59, -8.422, 0.094, 0.895, 'safety')
    C(3.51 + s * 1.24, 0.789, -8.422, 0.099, 0.119, 'black')
  }
  for (let j = 0; j < 10; j++)
    B(1.778, 0.025, -3.52 - j * 1.371, 0.198, 0.142, 1.343, j % 4 ? 'cement' : 'cream')
  for (let j = 0; j < 32; j++) {
    const x = 2.68 + 0.716 * Math.sin(j * 5.692) + 1.61 * Math.cos(j * 1.341) ** 2,
      z = -3.49 - j * 0.521
    if (z > -9.93 && z < -7.62) continue
    grass(x, -0.041, z, 0.826 + 0.36 * Math.sin(j * 0.821), 0.391 + 0.29 * Math.cos(j * 1.61) ** 2)
    if (j % 4 === 2) bush(x, -0.04, z, 1.26, 0.774 + 0.263 * Math.cos(j * 0.723), j % 8 === 2 ? 0 : 2)
  }
  for (const z of [-6.33, -16.888]) {
    B(-9.94, 0.034, z, 19.747, 0.028, 0.489, 'steel')
    for (let k = 0; k < 86; k++) B(-19.635 + k * 0.229, 0.052, z, 0.118, 0.018, 0.337, 'rubber')
  }
}

export function oilfield(api) {
  const f = localFrame(api, -384, 74)
  pipeBridge(f.frame(0, -28.98))
  recoveryTower(f.frame(4.21, -42.6))
  for (const [x, h, id] of [
    [-9.322, 14.36, 1],
    [-30.678, 11.566, 2],
  ]) {
    instruments(f.frame(x, -12.132), id)
    tankFace(f.frame(x, -30.952), h)
  }
  roadside(f)
}
