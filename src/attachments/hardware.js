// Open webs, ports and vents are cut into the silhouette, so they read
// from both sides of the turntable and cast real shadows in the icons.
export function muzzle(p, t) {
  const { m, B, sleeve, flutes, stamp, plate } = p
  const long = t <= 2,
    length = [0, 165, 137, 87, 76][t],
    tip = -length
  const r = [0, 23, 24, 20, 21][t]
  sleeve(-7, 18, 25, m.rail, 9, 1, 12)
  sleeve(-13, 19, 2, m.dark, 11, 0.35, 24)
  sleeve(-19, r, 11, m.shell, 10, 1.1, t === 1 ? 32 : 10)
  sleeve(-26, r - 1, 4, m.inner, 9)
  if (long) {
    const start = t === 2 ? -69 : -34
    sleeve((tip + start) / 2, r, start - tip, m.shell, 11, 1.3)
    if (t === 2) {
      sleeve(-49, 22, 44, m.dark, 11)
      flutes(-48, 22, 36, 18, m.rail, 4)
      sleeve(-69, 24.3, 5, m.rail, 12)
      for (const s of [-1, 1]) {
        plate(
          s * 23,
          1,
          [
            [tip + 18, -6],
            [tip + 25, 8],
            [-88, 8],
            [-81, -6],
          ],
          m.rail,
          0.4,
        )
        stamp(s, 24, -0.5, -104, 36, '2')
      }
    } else {
      sleeve(-31, r, 12, m.rail, 10)
      flutes(-28, r, 12, 32, m.dark, 2)
      for (const s of [-1, 1]) stamp(s, r + 0.1, 0, -57, 36, '1')
    }
    sleeve(tip + 4, r + 0.35, 5, m.dark, 10, 0.6)
    sleeve(tip, 20.5, 5, m.rail, 9, 1, 12)
    sleeve(tip + 1, 12, 8, m.inner, 8, 0.5, 28)
    sleeve(tip - 0.4, 10, 4, m.lip, 8.5, 0.3)
  } else {
    const pairs = t === 3 ? 3 : 2,
      start = -30,
      span = (length - 35) / pairs
    sleeve(start + 1, r, 8, m.shell, 10, 1, 12)
    for (let i = 0; i < pairs; i++) {
      const z = start - (i + 0.5) * span
      sleeve(z - span * 0.5, r, 5, m.rail, 10, 0.65, 12)
      for (const sign of [-1, 1]) {
        const web = p.G(0, 0, z)
        if (t === 3) web.root.rotation.z = 0.57
        web.B(0, sign * (r - 4), 0, 18, 7, span + 2, m.shell, 1.1)
        for (const x of [-1, 1])
          web.B(x * 10, sign * (r - 6), 0, 5, 6, span + 2, m.rail, 0.6).rotation.z = -sign * x * 0.45
      }
    }
    sleeve(tip + 3, r, 8, m.shell, 11, 1, 12)
    sleeve(tip + 4, 14, 8, m.inner, 9.3, 0.55)
    sleeve(tip + 1, 12, 4, m.rail, 10, 0.5, 20)
    for (const s of [-1, 1]) stamp(s, r + 0.15, 0, -19, 17, t === 3 ? '3' : '2')
  }
}

export function stock(p, t) {
  const { m, B, C, plate, bolt, stamp, sleeve } = p
  const light = t === 1,
    solid = t === 2,
    mat = light ? m.rail : solid ? m.polymer : m.shell
  sleeve(9, 18, 39, m.rail, 12, 1.1)
  sleeve(4, 19, 5, m.dark, 12, 0.65)
  // The outlines are in the local side plane of the removable stock.
  const cheek = light
    ? [
        [20, 9],
        [31, 16],
        [118, 16],
        [128, 12],
        [149, 13],
        [152, -17],
        [58, -18],
        [38, -11],
        [20, -10],
      ]
    : [
        [16, 9],
        [26, 21],
        [141, 21],
        [157, 11],
        [159, -18],
        [142, -25],
        [24, -21],
        [16, -13],
      ]
  const core = [
    [20, -9],
    [149, -7],
    [149, -103],
    [132, -120],
    [111, -120],
    [66, -37],
    [26, -28],
  ]
  const gap = light
    ? [
        [79, -32],
        [131, -32],
        [127, -92],
        [119, -102],
      ]
    : solid
      ? [
          [51, -35],
          [126, -36],
          [122, -74],
          [113, -81],
          [85, -75],
        ]
      : [
          [81, -31],
          [128, -31],
          [123, -93],
          [115, -96],
        ]
  if (solid) {
    core[5] = [42, -40]
    core[4] = [80, -98]
    gap[4] = [78, -73]
  }
  if (light) {
    core[5] = [57, -23]
    core[4] = [107, -120]
    gap[0] = [76, -27]
    gap[1] = [132, -27]
  }
  plate(0, 32, core, m.polymer, 1.7, [gap])
  plate(0, 46, cheek, mat, 1.7)
  if (!light) {
    const rest = solid
      ? [
          [26, 14],
          [37, 26],
          [133, 26],
          [153, 12],
          [124, -5],
          [47, -5],
        ]
      : [
          [36, 15],
          [43, 23],
          [141, 23],
          [108, 5],
          [51, 5],
        ]
    plate(0, 49, rest, m.padSkin, 1.25)
    for (const s of [-1, 1]) {
      for (const z of [57, 105]) bolt(s, 25.5, solid ? 1 : 9, z, 2.6)
      stamp(s, 25.92, solid ? 11 : 15, 82, 32, t === 2 ? '2' : '3')
    }
  }
  if (light) {
    plate(
      0,
      26,
      [
        [74, -61],
        [82, -67],
        [112, -39],
        [128, -47],
        [132, -39],
        [112, -29],
      ],
      m.rail,
      0.8,
    )
    sleeve(78, 18, 119, m.padSkin, 13, 0.95)
    for (let i = 0; i < 4; i++) sleeve(42 + i * 8, 18.7, 3, m.rail, 14, 0.45, 24)
  }
  for (const s of [-1, 1]) {
    const x = 17 * s
    if (solid) {
      plate(
        x,
        2,
        [
          [50, -44],
          [88, -86],
          [131, -80],
          [139, -84],
          [127, -109],
          [89, -96],
        ],
        m.padSkin,
        0.8,
      )
      for (const at of [93, 102, 111, 120]) B(s * 18, -89, at, 3, 7, 3, m.rail, 0.5).rotation.x = -0.37
    }
    if (!solid)
      plate(
        x,
        2,
        [
          [132, -30],
          [143, -25],
          [143, -100],
          [130, -114],
          [115, -114],
          [87, -63],
          [91, -62],
          [118, -107],
          [127, -107],
          [136, -98],
        ],
        m.rail,
        0.6,
      )
    B(23.8 * s, -10, 62, 3, 7, 76, m.rail, 1)
    B(25 * s, -10, 91, 3, 8, 18, m.black, 1)
    for (let i = 0; i < 4; i++) B(26.4 * s, -10, 86 + i * 3, 1.5, 6, 1.4, m.rail)
    B(25 * s, -4, 136, 1, 2, 18, m.dark)
    B(24.8 * s, -10, 54, 2, 3, 56, m.inner)
    bolt(s, 25, -4, 133, 5)
    if (t === 3)
      for (let j = 0; j < 4; j++)
        B(s * 18, -44 - j * 5, 78 + j * 2.6, 1.7, 2, 10, m.padSkin, 0.25).rotation.x = 0.28
    C(18 * s, -90, 136, 6, 2, m.black, 'x', 20)
    C(19 * s, -90, 136, 3.5, 2, m.inner, 'x', 20)
    if (light) stamp(s, 24, 5, 69, 39, '1')
    if (t === 3) B(s * 17.6, -101, 110, 2, 8, 16, m.rail, 1)
  }
  plate(
    0,
    31,
    [
      [34, -25],
      [72, -26],
      [84, -42],
      [59, -38],
      [48, -29],
      [35, -29],
    ],
    m.dark,
    0.9,
  )
  for (let i = 0; i < 6; i++) B(0, -32 - i * 1.7, 53 + i * 4.4, 32, 2, 2, m.padSkin)
  plate(
    0,
    42,
    [
      [148, 15],
      [159, 15],
      [169, 5],
      [163, -106],
      [151, -121],
      [133, -121],
      [148, -102],
    ],
    m.black,
    1.6,
  )
  plate(
    0,
    37,
    [
      [163, 9],
      [170, 3],
      [164, -104],
      [154, -116],
      [149, -114],
      [156, -99],
    ],
    m.padSkin,
    1.2,
  )
  for (let i = 0; i < 15; i++) B(0, -4 - i * 7.1, 170 - i * 0.4, 36, 3.8, 3, m.rubber, 0.85)
  for (const y of [-17, -87]) C(0, y, 172 + y * 0.056, 5, 2, m.inner, 'z', 12)
}
