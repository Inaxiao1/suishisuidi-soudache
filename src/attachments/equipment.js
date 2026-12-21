import { optic } from './optics.js'

// Loose ammunition containers are rendered in isolation. The full weapon
// keeps its own curved animated magazine and the registered hand contacts.
function magazine({ B, C, m, bolt, plate, stamp }, t) {
  const drum = t === 3
  const trace = (k, r) => [
    r - (drum ? 0 : (t === 2 ? 51 : 23) * k * k),
    -k * (t === 1 ? 161 : t === 2 ? 197 : 86),
  ]
  const ribbon = (r, w, a, b) => [
    ...[a, (a + b) / 2, b].map((k) => trace(k, r - w)),
    ...[b, (a + b) / 2, a].map((k) => trace(k, r + w)),
  ]
  plate(0, 39, ribbon(0, 39, 0, 1), m.rail, 2)
  B(0, 0, 0, 39, 10, 80, m.dark, 1)
  if (drum) {
    for (const [r, w, mat] of [
      [73, 96, m.rail],
      [69, 101, m.shell],
      [63, 103, m.black],
      [58, 104, m.rail],
      [25, 106, m.shell],
      [22, 108, m.rail],
    ])
      C(0, -122, 0, r, w, mat, 'x', 42)
    for (const s of [-1, 1]) {
      for (let j = 0; j < 10; j++) {
        const a = (Math.PI * j) / 5
        bolt(s, 53, -122 + 46 * Math.sin(a), 46 * Math.cos(a), 4)
      }
      stamp(s, 54.2, -122, 0, 36, '50')
    }
  } else {
    plate(0, 46, ribbon(0, 42, 0.94, 1.02), m.padSkin, 1)
    for (const s of [-1, 1]) {
      for (let j = -2; j <= 2; j++) {
        plate(20 * s, 1.8, ribbon(j * 13, 4, 0.24, 0.91), m.shell, 1)
        plate(21 * s, 1, ribbon(j * 13, 2.4, 0.26, 0.89), m.dark, 0.42)
      }
      if (t === 2)
        for (const at of [0.49, 0.71]) plate(s * 22, 2, ribbon(0, 38, at, at + 0.031), m.shell, 0.5)
      stamp(s, 20.9, -27, 0, 48, t === 1 ? '35' : '40')
    }
  }
}
function lamp({ m, B, C, sleeve, flutes, bolt, stamp }, s, t) {
  const box = s > 0 && t < 3,
    r = box ? 10 : t === 1 ? 14 : 17
  const x = (r + 8) * s,
    z = box ? -25 : t === 2 ? -59 : -42
  B(s * 5, 0, 0, 16, 29, 56, m.rail, 2)
  for (const y of [-1, 1]) B(8 * s, 13 * y, 0, 15, 6, 53, m.shell, 1)
  if (box) {
    B(x, 0, 2, 27, 32, 64, m.shell, 3)
    B(x, 0, 34, 25, 26, 7, m.black, 2)
    for (let j = 0; j < 5; j++) B(x + s * 14, 0, j * 5 - 9, 1, 24, 2, m.dark)
    bolt(s, 32, 4, 19)
  } else {
    const rear = t === 2 ? 67 : 48
    sleeve((rear + z) * 0.5, r - 2, rear - z, m.rail, 4, 0.6, 24, x)
    sleeve(rear - 11, r, 20, m.black, 5, 0.8, 16, x)
    sleeve(rear, r - 3, 4, m.padSkin, 3, 0.5, 24, x)
    for (const at of [-20, 17]) {
      sleeve(at, r + 2, 11, m.shell, r - 4, 0.7, 20, x)
      bolt(s, Math.abs(x) + r + 1, 0, at, 3.4)
    }
    stamp(s, Math.abs(x) + r - 1.9, 1, -1, 21, t === 1 ? '1' : t === 2 ? '2' : '3')
  }
  const radius = box && t === 2 ? 7 : r + 2
  sleeve(z - 6, radius, 22, m.dark, radius - 4, 0.8, 24, x)
  sleeve(z - 17, radius + 0.7, 5, m.shell, radius - 4, 0.6, 24, x)
  C(x, 0, z - 12, radius - 3, 4, box && t === 2 ? m.safety : m.blue, 'z', 24)
  if (!box && (s > 0 || t === 3))
    for (let i = 0; i < 3; i++) sleeve(z - 3 + i * 4, radius + 1, 2, m.rail, radius - 2, 0.4, 24, x)
}
function laser({ m, B, C, sleeve, bolt }, t) {
  const l = 67 + t * 8,
    mat = [null, m.rail, m.oxide, m.shell][t]
  B(0, 5, 0, 37, 11, l - 18, m.black, 1)
  B(0, 18, 0, 52, 24, l, mat, 3)
  B(-8, 30, 5, 33, 6, 45, m.dark, 2)
  for (const s of [-1, 1]) {
    const r = s < 0 ? 8 : 11
    sleeve(-l / 2 - 5, r, 14, m.rail, 4, 0.6, 16, s * 13, 19)
    C(s * 13, 19, -l / 2 - 10, 5, 2, [null, m.safety, m.green, m.blue][t], 'z', 16)
    bolt(s, 26, 17, l * 0.3)
    bolt(s, 26, 17, -l * 0.31)
    C(s * 16, 31, 14, 6, 6, m.dark, 'y', 12)
    B(s * 16, 34, 14, 2, 1, 8, m.lip).rotation.y = t * 0.6
  }
  C(-5, 35, -7, 10, 6, m.rail, 'y', 14)
  B(-5, 38, -8, 3, 2, 13, m.lip)
  for (let j = 0; j < 4 + t; j++) B(18, 30, 3 - j * 6, 13, 4, 3, m.black)
}
function grip(p, t, back) {
  const { m, B, C, plate, bolt } = p
  const y = back ? 43 : -5
  const mount = back ? m.black : m.shell
  B(0, y, 0, 42, 14, back ? 46 : 71, mount, 1.6)
  if (!back && t === 2) {
    // Keep a solid, swept front edge under the fingertips. The open
    // brace sits behind the palm, clear of its contact patch.
    plate(
      0,
      34,
      [
        [-20, -10],
        [73, -10],
        [73, -24],
        [8, -110],
        [-42, -110],
        [-43, -98],
      ],
      m.polymer,
      1.5,
      [
        [
          [18, -27],
          [51, -27],
          [4, -88],
        ],
      ],
    )
    for (let j = 0; j < 8; j++) B(0, -29 - j * 9, -4 - j * 2.3, 39, 3.5, 42, m.rail, 0.65).rotation.x = 0.25
    B(0, -111, -17, 42, 6, 53, m.rail, 1)
  } else {
    const body = p.G(0, y - 8, 0)
    body.root.rotation.x = back ? -0.2 - t * 0.06 : t === 3 ? 0.3 : 0.13
    const end = back ? -107 : t === 3 ? -87 : -103
    const shape = [
      [-19, 4],
      [20, 4],
      [17, -23],
      [23, end + 13],
      [26, end - 1],
      [-21, end - 1],
      [-20, end + 19],
      [-22, -27],
    ]
    body.plate(0, back ? 37 : 34, shape, m.padSkin, 2)
    for (const s of [-1, 1]) {
      const inset = [
        [-14, -23],
        [11, -23],
        [15, end + 11],
        [-14, end + 13],
      ]
      body.plate(s * (back ? 19 : 18), 2, inset, t === 2 ? m.rail : m.polymer, 1)
      body.bolt(s, back ? 21 : 19, -16, 1)
    }
    const count = back ? t + 4 : 7
    for (let j = 0; j < count; j++)
      body.B(0, -31 + (j * (end + 53)) / count, -1, back ? 43 : 39, 3.6, 43, m.rubber, 0.9).rotation.x = back
        ? 0.25
        : 0
    body.B(0, end, 2, 43, 8, t === 3 ? 56 : 49, m.rail, 1.4)
    if (!back && t === 3) C(0, y - 21, -3, 10, 46, m.rail, 'x', 16)
  }
  if (!back) for (const s of [-1, 1]) bolt(s, 21, y, 22, 4.4)
}
function bipod({ m, B, C, G, bolt }, t) {
  const len = [0, 103, 130, 78][t]
  B(0, -5, 0, 46, 16, 41, m.rail, 1.2)
  for (const s of [-1, 1]) {
    const leg = G(24 * s, -22, 0)
    leg.root.rotation.y = -s * 0.08
    leg.C(0, 0, 0, 13, 16, m.shell, 'x', 16)
    leg.C(0, 0, -len / 2, 8, len, m.rail, 'z', 16)
    leg.C(0, 0, -len + 11, 10, 21, m.black, 'z', 12)
    leg.C(0, 0, -len - 3, 11, 9, m.padSkin, 'z', 12)
    for (let i = 0; i < 7; i++) leg.C(0, 0, -19 - i * 5, 9, 2, m.shell, 'z', 16)
    bolt(s, 32, -22, 0, 6)
  }
  if (t === 3) {
    C(0, -55, 0, 17, 96, m.black, 'y', 20)
    for (let j = 0; j < 8; j++) C(0, -40 - j * 7, 0, 18, 3, m.polymer, 'y', 20)
  }
}
function shroud({ m, B, plate, bolt, sleeve }, t, guard) {
  if (!guard) {
    B(0, 2, 0, 32, 8, 79, m.rail, 1)
    for (let j = 0; j < 4 + t; j++) B(0, 8, (j - (3 + t) / 2) * 11, 37, 7, 7, m.shell, 0.65)
  }
  const size = guard ? 37 : 20,
    l = guard ? 64 : 43,
    h = guard ? 28 : 10
  const y = guard ? 0 : 5
  const shell = [
    [-l, -h + y],
    [l, -h + y],
    [l, h + y - 6],
    [l - 7, h + y],
    [-l + 7, h + y],
    [-l, h + y - 6],
  ]
  const n = t + 3,
    vents = []
  for (let i = 0; i < n; i++) {
    const v = ((l - 6) * 2) / n,
      z = -l + 6 + v * i
    vents.push([
      [z, y - h * 0.53],
      [z + v - 7, y - h * 0.53],
      [z + v - 3, y + h * 0.49],
      [z + 4, y + h * 0.49],
    ])
  }
  for (const s of [-1, 1]) {
    plate(s * size, 5, shell, t === 2 ? m.polymer : m.rail, 1, vents)
    for (const z of [-l + 8, l - 8]) bolt(s, size + 3, y + h * 0.7, z, 2.5)
    if (guard)
      for (let j = 0; j < n; j++)
        B(s * 37, -22, -l + 13 + ((l * 2 - 26) * j) / (n - 1), 10, 8, 11, m.padSkin, 0.9)
  }
  if (guard) {
    B(0, 0, 0, 61, 59, 114, m.dark, 3)
    for (const z of [-60, 60]) sleeve(z, 39, 12, m.shell, 28, 0.9, 10)
    for (const y of [-1, 1]) B(0, y * 31, 0, 55, 6, 107, m.rail, 1)
  }
}
export function equipmentPart(p, slot, t) {
  const { m, B, C, sleeve, bolt, plate } = p
  const s = slot.startsWith('left') ? -1 : 1
  switch (slot) {
    case 'mag':
      return magazine(p, t)
    case 'rightRail':
    case 'leftRail':
      return lamp(p, s, t)
    case 'frontGrip':
    case 'rearGrip':
      return grip(p, t, slot === 'rearGrip')
    case 'support':
      return bipod(p, t)
    case 'device':
      return laser(p, t)
    case 'topRail':
    case 'guard':
      return shroud(p, t, slot === 'guard')
    case 'sideSight': {
      const side = p.G(-61, 32, 0)
      side.root.rotation.z = 0.61
      side.root.scale.setScalar(0.54)
      optic(side, [0, 1, 2, 5][t], true)
      B(-24, 0, 0, 64, 10, 32, m.rail, 1).rotation.z = -0.23
      bolt(-1, 56, 7, 0, 5)
      break
    }
    case 'barrel': {
      const length = [0, 146, 185, 115][t]
      sleeve(0, 12, length, m.rail, 8, 0.45, 24)
      sleeve(length * 0.34, 17, 33, m.shell, 10, 0.6, 16)
      for (let j = 0; j < 3 + t; j++) sleeve(length * 0.18 - j * 5, 14, 2, m.black, 11, 0.3, 16)
      sleeve(-length / 2 + 5, 13, 9, m.dark, 9, 0.6, 20)
      break
    }
    case 'leftPanel':
    case 'rightPanel': {
      const a = t === 2 ? 47 : 37
      plate(
        s * 4,
        8,
        [
          [-a, -13],
          [-a + 6, -20],
          [a - 6, -20],
          [a, -12],
          [a, 14],
          [a - 6, 19],
          [-a + 7, 19],
          [-a, 14],
        ],
        m.padSkin,
        1.2,
      )
      for (let j = 0; j < t + 4; j++)
        B(s * 10, 0, (j - (t + 3) / 2) * 9, 4, 28, 5, s < 0 ? m.polymer : m.rail, 0.65).rotation.x =
          (s === 1 ? 0.37 : -0.22) * t * 0.64
      for (const z of [-a + 6, a - 6]) bolt(s, 9, 0, z)
      break
    }
    case 'magwell': {
      const mat = [null, m.padSkin, m.tan, m.green][t]
      const outer = [
        [-47, -11],
        [-43, 7],
        [-34, 12],
        [35, 12],
        [45, 6],
        [47, -11],
      ]
      plate(0, 53, outer, mat, 1.5)
      B(0, -11, 0, 59, 6, 97, mat, 1)
      for (const side of [-1, 1]) for (let i = -2; i <= 2; i++) B(side * 28, 0, i * 14, 4, 15, 6, mat, 1)
      break
    }
    case 'mount': {
      const len = [0, 38, 59, 30][t]
      plate(
        0,
        39,
        [
          [-len, -5],
          [len, -5],
          [len, 10],
          [len - 6, 15],
          [-len + 7, 15],
          [-len, 10],
        ],
        m.rail,
        1,
        [
          [
            [-len + 11, 0],
            [len - 11, 0],
            [len - 11, 9],
            [-len + 11, 9],
          ],
        ],
      )
      for (let i = -Math.floor(len / 12); i <= Math.floor(len / 12); i++)
        B(0, 16, i * 10, 43, 5, 6, m.shell, 0.6)
      for (const side of [-1, 1]) for (const z of [-len + 5, len - 5]) bolt(side, 20, 3, z)
      break
    }
    default:
      throw new Error('Unknown artwork ' + slot)
  }
}
