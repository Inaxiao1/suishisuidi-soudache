import * as T from 'three'
import { mesh } from '../render.js'

// The centre of every optic is the sight line of the animation. Only
// showcase lenses are opaque. The player's translucent glass and moving
// reticle remain separate in the viewmodel.
function hood({ m, plate, B, C, bolt, stamp }, t, display) {
  const holo = t === 2,
    wide = t === 5
  const r = wide ? 39 : holo ? 33 : 30,
    h = wide ? 31 : 25,
    deep = holo ? 34 : wide ? 14 : 17
  // Three silhouettes remain distinguishable even in a one-cell icon:
  // a rounded micro hood, a guarded box and a thin panoramic rim.
  const shape = (a, b, bottom = -b - 6) => {
    if (wide)
      return [
        [-a + 4, bottom],
        [-a, b - 5],
        [-a + 4, b],
        [a - 4, b],
        [a, b - 5],
        [a - 4, bottom],
      ]
    if (!holo) {
      const arc = Array.from({ length: 17 }, (_, i) => {
        const theta = (Math.PI * i) / 16
        return [-a * Math.cos(theta), b - 19 + 19 * Math.sin(theta)]
      })
      return [[-a, bottom], ...arc, [a, bottom]]
    }
    return [
      [-a, bottom],
      [-a, b - 10],
      [-a + 3, b - 5],
      [-a + 10, b - 1],
      [0, b + 1],
      [a - 10, b - 1],
      [a - 3, b - 5],
      [a, b - 10],
      [a, bottom],
    ]
  }
  const blank = shape(r, h, -24)
  const shell = wide ? shape(r + 1.9, h + 1.9) : shape(r + 5, h + 5)
  plate(0, deep, shell, wide ? m.lip : m.rail, wide ? 0.25 : 0.8, [shape(r, h, -25)], true)
  if (holo) {
    const frame = shape(r + 9, h + 9)
    plate(-2, 30, frame, m.shell, 0.85, [shape(r + 6, h + 6)], true)
    for (const z of [-15, 12]) plate(z, 1.5, frame, m.dark, 0.45, [shape(r + 7, h + 7)], true)
  }
  if (display) {
    const pane = plate(-deep / 2 + 3, 0.8, blank, wide ? m.amber : m.blue, 0, [], true)
    pane.rotation.x = -0.074
  }
  const length = holo ? 119 : wide ? 98 : 61
  B(0, -44, -5, r * 1.75, 16, length, m.rail, 2)
  B(0, -34, -4, r * 1.91, 13, length - 6, m.black, 2)
  B(0, -26, 1, 2 * r + 8, 10, deep + 11, m.shell, 1.4)
  B(0, -36, length / 2 - 5, 36, 15, 3, m.padSkin, 1)
  for (const s of [-1, 1]) {
    B(s * (r * 0.9), -44, -7, 8, 16, length - 13, m.shell, 1.1)
    for (const z of [-length * 0.28, length * 0.23]) bolt(s, r * 0.9 + 4, -44, z, 4)
    B(s * (r + 1), -19, 0, 9, 18, deep + 4, m.dark, 1.1)
    if (wide) {
      B(s * 41, -18, 18, 7, 19, 27, m.rail, 1.3)
      bolt(s, 45, -17, 21, 4)
    }
    if (!wide) for (let i = 0; i < 3; i++) B((r + 5.7) * s, 5 - i * 4, 1, 0.9, 1.6, deep - 7, m.dark)
    if (wide) {
      plate(
        39 * s,
        6,
        [
          [-10, -24],
          [-6, -6],
          [2, -4],
          [18, -12],
          [43, -27],
          [37, -36],
          [3, -32],
        ],
        m.shell,
        1.2,
      )
      stamp(s, 43.4, -20, 18, 22, '1×')
    } else if (!holo) {
      plate(
        32 * s,
        5,
        [
          [-13, -25],
          [-7, -11],
          [5, -10],
          [22, -25],
          [22, -33],
          [-13, -32],
        ],
        m.rail,
        0.75,
      )
      bolt(s, 35, -23, 13, 4)
    }
    if (holo) {
      C(15 * s, -34, -38, 12, 55, m.rail, 'z', 20)
      C(15 * s, -34, -66, 11, 5, m.black, 'z', 16)
      C(15 * s, -34, -69, 7.5, 1, m.inner, 'z', 18)
      C(15 * s, -34, -70, 4.5, 1, m.rail, 'z', 12)
      B(15 * s, -34, -70.6, 6, 1, 1, m.inner)
      bolt(s, r + 9, -14, -2, 5.5)
      stamp(s, r + 9.1, 2, -2, 24, 'HOLO')
    } else {
      bolt(s, r + 5, -20, 1, 3)
      if (wide) B(s * 34, -29, 19, 8, 13, 25, m.rail, 1)
    }
    B(s * 9, -34, length / 2 - 3, 14, 11, 2.5, m.rubber, 1)
    B(s * 9, -34, length / 2 - 1.55, 7, 1, 0.35, m.lip)
  }
  B(9, -34, length / 2 - 1.55, 1, 6, 0.35, m.lip)
  B(0, -40, -length / 2 - 3, 2 * r - 17, 13, 13, m.padSkin, 1.4)
  for (let i = -2; i <= 2; i++) B(i * 6, -39, -length / 2 - 10, 2, 9, 1.3, m.rail)
  B(0, -32, length / 2 - 15, 24, 9, 11, m.dark, 1)
  B(0, -27, length / 2 - 16, 11, 1.3, 4, m.inner)
}
function dial({ C, B, m }, z, r, y, side = false) {
  const axis = side ? 'x' : 'y'
  for (const [dz, d, h, mat, n] of [
    [0, r + 2, 6, m.black, 24],
    [5, r, 6, m.shell, 20],
    [9, r - 0.7, 3, m.rail, 24],
    [11, r * 0.76, 1.7, m.black, 24],
  ]) {
    if (side) C(-y - dz, 0, z, d, h, mat, axis, n)
    else C(0, y + dz, z, d, h, mat, axis, n)
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8,
      x = r * Math.cos(a),
      v = r * Math.sin(a)
    if (side) B(-y - 5, x, z + v, 6, 1.6, 2.4, m.rail).rotation.x = a
    else B(x, y + 5, z + v, 1.6, 6, 2.4, m.rail).rotation.y = -a
  }
  if (side) B(-y - 11.9, 0, z, 0.65, 1.8, r * 1.19, m.inner).rotation.x = 0.33
  else B(0, y + 11.9, z, 1.9, 0.6, r * 1.2, m.inner).rotation.y = -0.5
}
function magnifier(p, t, display) {
  const { m, B, C, plate, bolt, sleeve, flutes, turned, stamp } = p
  const compact = t === 3,
    zoom = t === 4
  const front = compact ? -86 : zoom ? -118 : -188,
    rear = compact ? 77 : zoom ? 95 : 113
  const r = compact ? 38 : zoom ? 36 : 44,
    bore = compact ? 30 : zoom ? 28 : 27
  const lip = front + 16,
    neck = compact ? front + 34 : zoom ? -59 : -91
  const core = compact ? 36 : zoom ? 33 : 30
  turned(
    [
      [front, bore],
      [front, r - 1],
      [front + 1, r],
      [lip, r],
      [lip + 1, r - 1],
      [neck - 14, r - 1],
      [neck, core],
      [rear - 28, core],
      [rear - 25, 34],
      [rear, 34],
      [rear, bore],
      [front, bore],
    ],
    m.rail,
    48,
  )
  sleeve(front + 3, r + 1, 6, m.dark, bore, 0.7)
  sleeve(front + 8, r + 0.25, 1.8, m.lip, r - 1, 0.3)
  sleeve(lip + 1, r + 1.1, 10, m.black, r - 2)
  flutes(lip, r + 0.9, 8, 32, m.shell, 3.5)
  sleeve(front + 10, bore + 1, 14, m.inner, bore - 1, 0.4)
  sleeve(rear - 16, 36, 30, m.padSkin, bore, 0.9)
  sleeve(rear - 4, 37, 7, m.black, bore - 0.2)
  sleeve(rear - 30, 36, 2, m.lip, core - 1, 0.4)
  flutes(rear - 17, 36, 18, 28, m.black, 4.5)
  const inner = bore - 1.65
  // Continuous flocked lining occludes the overlapping metal shells. Keep
  // the aperture clear throughout the entire animation, including hip fire.
  turned(
    [
      [rear - 0.6, inner + 0.8],
      [rear - 4, inner],
      [rear - 8, inner],
      [rear - 9, inner + 0.45],
      [front + 9, inner + 0.45],
      [front + 4, inner],
      [front + 0.6, inner + 0.8],
    ],
    m.liner,
    48,
  )
  for (const z of [front + 3, rear - 3]) sleeve(z, inner + 1, 2, m.black, inner - 0.1, 0.3)
  if (display) {
    for (const [end, direction] of [
      [front + 14, -1],
      [rear - 10, 1],
    ]) {
      const cap = new T.SphereGeometry(bore, 48, 16, 0, Math.PI * 2, 0, Math.PI * 0.5)
      cap.rotateX(direction * Math.PI * 0.5)
      cap.scale(1, 1, 0.21)
      mesh(p.root, cap, m.blue, 0, 0, end)
    }
  }
  if (compact || zoom) {
    const shell = [
      [neck, -17],
      [neck, 19],
      [neck + 16, 31],
      [22, 31],
      [36, 14],
      [36, -19],
      [23, -32],
      [neck + 18, -32],
    ]
    for (const s of [-1, 1]) {
      plate(s * 33, 5, shell, m.shell, 1.2)
      plate(
        s * 36,
        1.1,
        [
          [neck + 5, 10],
          [neck + 17, 25],
          [18, 25],
          [28, 10],
        ],
        m.rail,
        0.5,
      )
      for (let i = 0; i < 3; i++) B(s * 37, 17, neck + 21 + 10 * i, 1.2, 11, 3, m.dark).rotation.x = 0.34
      B(s * 34, -18, -2, 7, 15, 58, m.rail, 1.3)
      for (const x of [-38, 23]) bolt(s, 36, -10, x, 2)
      stamp(s, 37.65, -18, 0, 42, zoom ? '2–4×' : '3×')
      bolt(s, 36, 1, 25, 3.4)
      C(39 * s, 0, 6, 5, 3, m.dark, 'x', 18)
      C(41 * s, 0, 6, 3.4, 2, m.safety, 'x', 18)
    }
    B(0, 32, -5, 46, 6, 64, m.dark, 1.1)
    dial(p, -17, 12, 35)
    dial(p, -21, 10, 37, true)
    if (zoom) {
      sleeve(49, 37, 22, m.shell, core - 2)
      flutes(49, 37, 20, 22, m.black, 5)
      B(0, 40, 48, 11, 15, 12, m.rail, 1).rotation.z = 0.18
    }
  } else {
    const z = -18
    sleeve(z, 35, 40, m.shell, bore)
    dial(p, z, 16, 37)
    dial(p, z, 12, 34, true)
    sleeve(63, 35, 31, m.black, bore)
    flutes(67, 35, 17, 30, m.shell, 3.8)
    for (let j = 0; j < 32; j++) {
      const a = (j * Math.PI) / 16
      B(Math.sin(a) * 35, Math.cos(a) * 35, 53, 1, 1, j % 4 === 0 ? 8 : 4, m.lip).rotation.z = -a
    }
    for (const at of [-63, 23]) {
      sleeve(at, 36, 22, m.shell, bore)
      for (const s of [-1, 1]) {
        B(s * 34, -2, at, 11, 12, 21, m.dark, 1)
        bolt(s, 40, -2, at)
      }
    }
  }
  const span = compact ? 85 : zoom ? 105 : 132
  B(0, -48, -11, 48, 11, span, m.dark, 1.25)
  for (const u of [-1, 1]) {
    const at = -11 + span * 0.31 * u
    B(0, -36, at, 36, 19, 22, m.rail, 1.8)
    for (const s of [-1, 1]) {
      B(23 * s, -46, at, 9, 12, 25, m.shell, 1)
      bolt(s, 28, -46, at, 4.4)
    }
  }
  if (t === 6) for (const s of [-1, 1]) stamp(s, 24.1, -48, -11, 35, '8×')
}
export function optic(p, t, display) {
  if (t === 1 || t === 2 || t === 5) hood(p, t, display)
  else magnifier(p, t, display)
}
