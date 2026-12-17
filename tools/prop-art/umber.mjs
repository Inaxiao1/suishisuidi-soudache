// Independent painted silhouette for gallery entry 01. Everything here is a
// closed decorative surface, in the illustrator's page coordinates. The two
// faces have different ornament so the wrist turn reveals a second design.
import { warp, stud, rim } from './surface.mjs'
import { ink as C, rect, ellipse } from './relief.mjs'

// A strip of ink swept along a cubic. Each coloured line follows the tangent
// rather than a translated copy of the contour. This keeps the gap between
// the pinstripes optically constant around the bend.
function stroke(a, b, c, d, lo, hi, start = 0, end = 1, count = 15) {
  const left = [],
    right = []
  for (let i = 0; i <= count; i++) {
    const t = start + ((end - start) * i) / count,
      r = 1 - t
    const point = (k) => r * r * r * a[k] + 3 * r * r * t * b[k] + 3 * r * t * t * c[k] + t * t * t * d[k]
    const deriv = (k) => r * r * (b[k] - a[k]) + 2 * r * t * (c[k] - b[k]) + t * t * (d[k] - c[k])
    const x = point(0),
      y = point(1),
      dx = deriv(0),
      dy = deriv(1)
    const l = Math.hypot(dx, dy)
    const at = (v) => [x + (v * dy) / l, y - (v * dx) / l, 0]
    left.push(at(lo))
    right.push(at(hi))
  }
  return [...left, ...right.reverse()]
}

function sweepInk(p) {
  const ink = (...args) => stroke([471, 28], [480, 111], [506, 164], [579, 219], ...args)
  p.ribbon(() => {
    p.panel(C.dark, ink(-32.4, 32.4), 39.5, 1.86, 0)
    p.panel(C.steel, ink(-32.7, 32.7, 0.022, 0.063, 3), 42, 1, 0)
    p.panel(C.shade, ink(-34, 34, 0.944, 0.995, 3), 43, 0.7, 0)
    p.panel(C.steel, ink(-35.8, 35.8, 0.982, 1.009, 2), 45.6, 0.82, 0)
    p.panel(C.black, ink(-34.8, 34.8, 1.007, 1.015, 2), 43, 0.35, 0)
    p.panel(C.dark, ink(-32.6, 32.6, 0.965, 0.976, 2), 44.54, 0.59, 0)
    for (const m of [-30.7, 30.7])
      p.relief(C.dark, ink(m - 0.61, m + 0.61, 0.069, 0.948), 19.53, 0.86, 0, 0.21)
    for (const [i, m] of [-25.9, -13.1, 0, 13.1, 25.9].entries()) {
      const outer = i === 0 || i === 4
      const w = outer ? 1.3 : 2.8
      const u = outer ? 0.062 : 0.104
      const v = outer ? 0.966 : 0.913
      p.relief(C.shade, ink(m - w - 1.15, m + w + 1.15, u - 0.009, v + 0.007), 19.65, 0.88, 0, 0.21)
      p.relief(C.dark, ink(m - w, m + w, u, v), 20.22, outer ? 1.51 : 2.18, 0, outer ? 0.42 : 0.78)
      if (!outer) {
        p.relief(C.steel, ink(m - 0.88, m + 0.84, u + 0.015, v - 0.018), 22.06, 0.61, 0, 0.16)
        p.relief(C.steel, ink(m - 1.5, m + 1.5, 0.932, 0.978, 3), 21.1, 1.06, 0, 0.38)
      }
    }
  })
}

// Folds on a long tapered surface. The top and bottom planes can break at
// different places. A sloping end and a narrower waist avoid a slab extrusion.
function russet(p) {
  p.loft(
    C.oak,
    [
      [9, 30, 120, 17.7, 5.4],
      [13, 28, 122, 19.3, 5.1],
      [36, 25, 119, 19.7, 4.6],
      [90, 16, 106, 19.5, 3.8],
      [142, 8, 90, 18.9, 2.7],
      [179, 2, 77, 18.4, 1.9],
      [188, 1.1, 73, 18.2, 1.6],
      [198, 4, 69, 17.6, 1.3],
      [213, 8, 63, 16.3, 1.1],
      [227, 8.5, 58, 15.8, 0.9],
      [255, 3, 49, 17.9, 0.4],
      [274, -1, 44, 19.7],
      [282, 0, 41, 19.6],
    ],
    18,
    0.51,
  )
  p.loft(
    C.shade,
    [
      [0, 29, 120, 18.5, 5.35],
      [3, 27, 122, 20.5, 5.3],
      [10, 27.9, 122.4, 20.4, 5.1],
      [12, 29, 121.2, 19.3, 5.1],
    ],
    16,
    0.38,
  )
  p.loft(
    C.steel,
    [
      [10.3, 28, 122, 20.4, 5.15],
      [11.7, 28.5, 121.7, 20, 5.15],
    ],
    16,
    0.41,
  )
  // A dark, shallow lip and a fine inset on only the reverse.
  p.relief(
    C.oak,
    [
      [28, 47],
      [122, 29],
      [182, 19],
      [183, 24],
      [111, 39],
      [24, 59],
    ],
    18.35,
    0.86,
    2,
    0.29,
    [],
    [-1],
  )
  p.loft(
    C.dark,
    [
      [265, 1, 46, 19.5],
      [270, -2, 46, 20.7],
      [280, -4, 43, 20.8],
    ],
    12,
    0.32,
  )
  p.panel(
    C.steel,
    [
      [57, 110],
      [64, 108],
      [63, 115],
      [59, 117],
      [55, 115],
    ],
    18,
    0.55,
    0.8,
  )
  p.panel(
    C.dark,
    [
      [54, 113],
      [63, 111],
      [63, 123],
      [60, 128],
      [55, 127],
      [53, 121],
    ],
    5.8,
    0.48,
    2.1,
    [rect(55.4, 115.3, 5.1, 9.5, 1.9)],
  )
  const sweep = [
    [319, 38, 3],
    [363, 38, 2],
    [362, 52, 3],
    [352, 69, 8],
    [342, 104, 8],
    [334, 135, 5],
    [337, 147, 3],
    [331, 153, 4],
    [299, 158, 5],
    [288, 154, 4],
    [290, 144, 7],
    [301, 112, 8],
    [315, 72, 6],
    [322, 57, 4],
  ]
  p.panel(C.bark, sweep, 39.5, 5.8, 1.4)
  p.relief(
    C.oak,
    [
      [323.7, 65],
      [344, 65],
      [335, 97],
      [322, 143],
      [301, 147],
      [309, 117],
    ],
    19.7,
    0.75,
    2.4,
    0.19,
  )
  for (let i = 0; i < 15; i++) p.inset(C.oak, 326 - i * 1.42, 72 + i * 4.45, 14, 1.4, 20.26, 0.49, 0.7, -1)
  stud(p, 322.5, 110, 20.8, 3)
  for (const y of [52, 99]) {
    const x = (75 - y) * 0.116
    p.bead(C.dark, x - 1, y, 4, 5, 24, 0.57)
    p.bead(C.steel, x - 1.6, y, 2, 3.7, 20, 0.38)
    p.box(C.shade, x - 2, y - 0.6, 1.1, 1.2, 6, 0.25, 0.1)
  }
  p.loft(
    C.shade,
    [
      [307, 39, 47, 11],
      [315, 35, 52, 21],
      [359, 35, 53, 21.8],
      [368, 39, 49, 13],
    ],
    12,
    0.24,
  )
}

// Deep drawn cover. Leave one cheek open for the moving piece, but
// preserve the opposite shoulder and the curve across the spine.
function pressed(p) {
  const fold = (x, y, z) => {
    const opening = Math.min(1, Math.max(0, (x - 384) / 11)) * Math.max(0, Math.min(1, z / 12))
    return [x, y - opening * Math.max(0, y + 32) * 0.72, z]
  }
  warp(p, fold, () => {
    p.loft(
      C.steel,
      [
        [267, -11, -6, 17],
        [269, -18, -6, 20],
        [273, -25, -6, 21],
        [280, -34, -6, 21.5],
        [289, -40, -6, 22],
        [298, -41.1, -6, 22],
        [316, -41.1, -6, 22],
        [370, -41, -6, 22],
        [384, -41, -6, 22],
        [395, -41, -6, 22],
        [458, -41, -6, 22],
        [480, -40, -6, 22],
        [486, -38, -7, 21],
      ],
      36,
      0.74,
    )
    for (const x of [309, 359, 408]) {
      p.loft(
        C.steel,
        [
          [x - 3.7, -39, -7, 21],
          [x - 2.3, -41.3, -6, 22.25],
          [x - 1, -42.6, -6, 23.4],
          [x + 1, -42.6, -6, 23.4],
          [x + 2.3, -41.3, -6, 22.25],
          [x + 3.7, -39, -7, 21],
        ],
        32,
        0.74,
      )
    }
    p.loft(
      C.dark,
      [
        [270, -16, -4, 20],
        [277, -17, -4, 21.6],
        [382, -17, -4, 21.8],
        [384, -17, -4, 21.8],
        [395, -17, -4, 21.8],
        [484, -17, -4, 21.8],
      ],
      24,
      0.28,
    )
    p.loft(
      C.steel,
      [
        [272, -10, -5, 21],
        [277, -11, -4, 22.1],
        [384, -11, -4, 22.1],
        [395, -11, -4, 22.1],
        [484, -11, -4, 22.1],
      ],
      20,
      0.32,
    )
  })
  // The latch at the rounded rear of the cover.
  p.box(C.shade, 262, -20, 10, 14, 22, 3, 1.5)
  p.box(C.steel, 260, -18, 7, 10, 18, 2, 1.8)
  for (let i = 0; i < 3; i++) p.box(C.dark, 259, -16 + i * 2.4, 3, 1, 15, 0.32, 0.23)
  p.panel(
    C.shade,
    [
      [385, -25],
      [485, -33],
      [498, -28],
      [498, -3],
      [386, -3],
    ],
    20,
    2,
    2,
    [],
    5,
  )
}
function obsidian(p) {
  p.panel(
    C.dark,
    [
      [268, -10],
      [389, -10],
      [397, -4],
      [480, -4],
      [491, -14],
      [551, -12],
      [555, 29],
      [532, 36],
      [432, 40],
      [409, 44],
      [271, 44],
    ],
    41,
    1.36,
    2.5,
  )
  pressed(p)
  p.inset(C.steel, 276, 40.5, 148, 2, 20.3, 0.7, 1.26)
  p.inset(C.shade, 432, 33, 104, 2, 20.3, 0.6, 1.24, -2)
  // Oval pressed dimples and the small dished heads around them.
  const oval = rect(449, 10, 49, 15, 10)
  p.relief(C.shade, oval, 20.47, 1.2, 0, 0.46)
  p.relief(C.steel, oval, 21, 1.34, 0, 0.32, [rect(452, 12, 43, 11, 9)])
  p.relief(C.dark, rect(454, 13.5, 39, 8, 8), 21.38, 0.55, 0, 0.19)
  for (const [x, y, r] of [
    [281, 4, 3.6],
    [281, 31, 3.5],
    [293, 31, 3.2],
    [401, 26, 3.8],
    [425, 27, 4],
    [506, 26, 3.6],
    [519, 5, 3.8],
    [540, 4, 3.8],
    [532, 25, 4.2],
  ])
    stud(p, x, y, 20.45, r, undefined, true)
  const right = [1],
    left = [-1]
  p.relief(C.shade, ellipse(316, 16, 11, 11, 26), 20.4, 1.3, 0, 0.4, [], right)
  p.relief(
    C.steel,
    [
      [310, 6],
      [322, 5],
      [342, 10],
      [405, 7],
      [438, 2],
      [471, -5],
      [475, -4],
      [474, 2],
      [443, 11],
      [417, 14],
      [415, 20],
      [349, 19],
      [320, 25],
      [310, 24],
    ],
    21.3,
    2.6,
    3,
    0.8,
    [],
    right,
  )
  p.inset(C.dark, 340, 13.1, 64, 2.4, 23.35, 0.8, 1.55, 0, right)
  p.relief(
    C.dark,
    [
      [383, 12],
      [404, 10],
      [413, 10],
      [415, 17],
      [408, 19],
      [382, 19],
    ],
    23,
    5.2,
    2,
    1,
    [],
    right,
  )
  p.relief(C.dark, ellipse(316, 16, 9.2, 9.2, 24), 23.4, 3.1, 0, 0.76, [], right)
  stud(p, 316, 16, 26, 6.5, right, true)
  for (const x of [433, 444]) p.inset(C.dark, x, 14, 4, 2.5, 20.5, 1, 1.5, -1, right)
  // Reverse side saddle, through relief and stepped outer flanges.
  p.relief(
    C.shade,
    [
      [289, -2],
      [414, -2],
      [438, 6],
      [436, 22],
      [303, 23],
      [290, 16],
    ],
    20.4,
    1.9,
    3,
    0.6,
    [],
    left,
  )
  p.relief(
    C.steel,
    [
      [290, -1],
      [416, -1],
      [436, 6],
      [434, 21],
      [302, 21],
      [290, 16],
    ],
    21.9,
    3.2,
    2,
    0.81,
    [rect(327, 4, 64, 11, 4)],
    left,
  )
  for (const x of [306, 419]) stud(p, x, 10, 24.2, 5, left)
  for (const y of [1, 15]) p.inset(C.dark, 314, y, 92, 5, 24.1, 1.5, 4.1, 0, left)
  p.inset(C.steel, 319, 8, 75, 4, 21.5, 1, 3, 0, left)
  p.label(356, 32.5, 69, 11)

  p.panel(
    C.dark,
    [
      [359, 42],
      [368, 41],
      [379, 69],
      [415, 68],
      [422, 40],
      [435, 40],
      [430, 48],
      [420, 72],
      [415, 75],
      [377, 76],
      [373, 73],
    ],
    18,
    1.1,
    1.35,
  )
  p.panel(
    C.shade,
    [
      [386, 40],
      [397, 40],
      [392, 52],
      [397, 62],
      [390, 60],
      [385, 54],
    ],
    9,
    0.83,
    0.71,
  )
  p.panel(
    C.steel,
    [
      [427, 36],
      [438, 36],
      [435, 51],
      [432, 60],
      [429, 58],
    ],
    15,
    0.71,
    0.86,
  )
}

function fronts(p) {
  p.panel(
    C.dark,
    [
      [481, -18],
      [493, -39],
      [543, -40],
      [555, -45],
      [595, -44],
      [602, -32],
      [602, -8],
      [551, -8],
      [551, 29],
      [524, 9],
      [507, -5],
      [485, -5],
    ],
    44,
    1.08,
    1.1,
  )
  p.panel(
    C.shade,
    [
      [515, -40],
      [544, -50],
      [575, -48],
      [578, -43],
      [563, -39],
      [539, -34],
      [514, -31],
    ],
    29,
    0.97,
    1.22,
  )
  p.box(C.dark, 512, -50, 5, 13, 35, 0.97, 0.65)
  p.loft(
    C.steel,
    [
      [515, -45, -38, 11],
      [522, -47.5, -37, 11.32],
      [538, -51, -39, 11.75],
      [546, -50, -40, 10.46],
    ],
    12,
    0.42,
  )
  p.box(C.shade, 539, -51.1, 22, 3, 17.36, 1, 0.64)
  p.box(C.steel, 542, -51.5, 12, 3.6, 8.38, 0.83, 0.48)
  for (let k = 0; k < 3; k++) p.box(C.dark, 558 + k * 4.41, -50.2 + k * 0.3, 1.7, 3.8, 18, 0.57, 0.47)
  p.inset(C.steel, 523, -44, 28, 3.1, 14.5, 0.64, 1.26, -1)
  p.dot(560, -36, 22, 4.2, C.steel)
  p.dot(546, -35, 22, 2.37, C.steel)
  p.box(C.steel, 547, -38, 7, 65, 44.8, 1.36, 0.88)
  p.sweep(
    C.shade,
    4,
    [
      [544, 11],
      [602, 10],
      [720, 9],
      [764, 9],
      [808, 8.9],
      [976, 8.3],
      [980, 7.5],
    ],
    18,
  )
  p.sweep(
    C.dark,
    -26,
    [
      [551, 12.2],
      [617, 12],
      [673, 10.44],
      [792, 10.2],
    ],
    18,
  )

  // Hand-shaped palm swell. Carve the central channel into the actual
  // cross-section, fading out near the two ends. Keep the lip continuous.
  warp(
    p,
    (x, y, z) => {
      const w = Math.max(0, Math.min(1, (x - 578) / 29, (727 - x) / 32))
      const cut = Math.exp(-(((y - 5) / 6) ** 2))
      return [x, y, z * (1 + w * (0.055 - 0.177 * cut))]
    },
    () =>
      p.loft(
        C.bark,
        [
          [551, -8, 29, 20],
          [554, -12, 36, 23.5],
          [561, -13, 40, 25],
          [568, -13, 41, 25.6],
          [577, -13, 41, 26],
          [587, -13, 39, 26.4],
          [602, -13, 36, 26],
          [622, -12.5, 35.5, 25.9],
          [647, -12, 35.7, 25.8],
          [682, -12, 36, 25.7],
          [700, -12, 36.5, 25.55],
          [718, -12, 36, 25.2],
          [729, -12, 35, 24.7],
          [734, -10, 33, 23.6],
        ],
        48,
        0.61,
      ),
  )
  // Rounded upper handguard with through-cut scallops below the rolled edge.
  // Raise the crown above the cover, with a narrow dark seam at the
  // joint. The two scallops are cut into the underside of the wood.
  const wood = [
    [604, -36, -14, 21.5],
    [607, -44, -14, 23.8],
    [612, -46.5, -14, 24.3],
  ]
  for (const x of [619, 672]) {
    for (const [offset, edge] of [
      [-2, -14],
      [1, -15],
      [4, -18],
      [7, -19],
      [32, -19],
      [35, -18],
      [38, -15],
      [41, -14],
    ]) {
      wood.push([x + offset, -46.5, edge, 24.5])
    }
  }
  wood.push([717, -46, -14, 24], [721, -42, -14, 22.8])
  p.loft(C.bark, wood, 32, 0.55)
  // Rear leaf with split sides and a slider. A broken highlight along each
  // cheek remains visible from the player camera even when tilted.
  for (const side of [-1, 1]) {
    p.box(C.steel, 520, -52, 49, 4, 5, 1, 0.71, side * 10)
    for (let i = 0; i < 9; i++)
      p.box(C.dark, 522 + 4.6 * i, -52.7, 1.45, 1.6, i % 2 ? 3 : 5, 0.2, 0.22, side * 10)
    p.box(C.dark, 553, -52, 14, 11, 8, 2, 0.7, side * 14)
    for (let i = 0; i < 4; i++) p.box(C.steel, 555 + 3 * i, -51, 1.46, 8, 2, 0.35, 0.3, side * 18)
  }
  p.box(C.dark, 580, -32, 7, 23, 46, 1, 1)
  p.inset(C.steel, 565, -18, 21, 4, 22.1, 2, 2, -2)
  stud(p, 577, -16, 23, 3.45, undefined, true)

  p.loft(
    C.steel,
    [
      [596, -39, -11, 22],
      [599, -44.5, -11, 24.8],
      [603, -45.5, -11, 24.8],
      [606, -43, -13, 24.1],
    ],
    20,
    0.46,
  )
  p.loft(
    C.dark,
    [
      [717, -44, -14, 24],
      [719, -46, -12, 24.9],
      [723, -45.5, -12, 24.6],
      [725, -41, -13, 19.5],
      [728, -37, -15, 12.8],
    ],
    20,
    0.47,
  )
  p.loft(
    C.dark,
    [
      [728, -12, 34, 24.6],
      [731, -12.5, 35.6, 25.7],
      [736, -12.5, 35, 25.5],
      [740, -8, 31, 20],
      [744, -4, 15, 15],
    ],
    20,
    0.51,
  )
  p.inset(C.steel, 731, -5, 2.6, 32, 25.1, 0.8, 0.85)
  p.bead(C.steel, 724, -26, 6, 12.2, 16, 0.86)
  p.bead(C.steel, 743, -26, 6.5, 11.82, 16, 0.92)
  p.bead(C.dark, 749, -26, 27, 10.9, 16, 0.52)
  for (let j = 0; j < 2; j++) p.bead(C.dark, 731 + j * 7, -26, 5, 11.32, 12, 0.76)
  p.panel(
    C.dark,
    [
      [770, -35.4],
      [782, -36.3],
      [788, -34],
      [799, -17],
      [813, -7],
      [815, 10],
      [773, 13],
      [767, 6],
      [768, -5],
      [782, -7],
      [779, -17],
      [768, -18],
    ],
    25.8,
    1.12,
    0.91,
  )
  p.relief(
    C.steel,
    [
      [774, -33],
      [782, -33],
      [789, -19],
      [787, -17],
      [780, -21],
    ],
    12.9,
    1.27,
    0.91,
    0.44,
  )
  p.inset(C.shade, 781, -5, 20, 9, 12.9, 1.75, 1.32)
  p.dot(786, 0.7, 13.9, 2.22, C.steel)
  p.dot(796, 0.7, 13.9, 2.1, C.steel)
  p.bead(C.steel, 810, 4, 9, 10.2, 16, 0.76)
  p.bead(C.steel, 871, 4, 5, 9.5, 16, 0.72)
  p.bead(C.steel, 731, 16, 220, 2.64, 10, 0.35)
  p.panel(
    C.dark,
    [
      [931, 10],
      [935, -8],
      [943, -14],
      [951, -45],
      [965, -45],
      [968, -4],
      [974, 6],
      [970, 14],
      [944, 15],
    ],
    21.9,
    1.1,
    0.8,
    [
      [
        [944, -7],
        [954, -29],
        [960, -29],
        [961, -7],
      ],
    ],
  )
  p.box(C.shade, 949, -48, 17, 14, 24, 1, 0.57)
  p.loft(
    C.dark,
    [
      [948, -46, -38, 11],
      [950, -48.38, -38, 12.45],
      [963, -48.35, -38, 12.48],
      [967, -46, -38, 11],
    ],
    12,
    0.4,
  )
  p.inset(C.steel, 950, -42, 15, 2, 12, 0.37, 0.91)
  p.inset(C.steel, 946, -5, 16, 7, 10.89, 0.63, 1.13)
  p.bead(C.steel, 936, 4, 39, 11.5, 14, 0.86)
  p.bead(C.dark, 938, 15, 18, 4.8, 10, 0.69)

  stud(p, 945, 9, 11, 2.5)
  stud(p, 966, 9, 11, 2.5)
  p.bead(C.steel, 973, 4, 9, 10.8, 24, 0.84)
  p.bead(C.shade, 978, 4, 2, 11.2, 24, 0.3)
  warp(
    p,
    (x, y, z) => [x - Math.max(0, (x - 985) / 17) * (y + 7) * 0.45, y, z],
    () => rim(p, 981, 4, 21, 11.2),
  )
}

export function umber(p) {
  russet(p)
  obsidian(p)
  fronts(p)
  sweepInk(p)
}
