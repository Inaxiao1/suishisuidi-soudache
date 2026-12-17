import { ink as C, rect, ellipse } from './relief.mjs'
import { warp, roll, section, stud, rim } from './surface.mjs'

const left = [-1],
  right = [1]
const q = Math.PI / 2
const crown = 39
// One top line across both rail sections. The cheek and underside have
// their own envelope so widening the jacket leaves the bore and sights put.
function jacket(p, draw) {
  warp(p, (x, y, z) => [x, (y * (y < 0 ? crown : 37)) / 32, (z * 36) / 32], draw)
}
// Four rows of cut teeth. A notched cross-section gives the lands and
// flanks distinct highlights, including when viewed along the top row.
function ridge(p, x, count, y, metal) {
  const spacing = 11
  p.box(C.dark, x - 4, y + 4, count * spacing - 2, 5, 18, 1, 0.7)
  for (let i = 0; i < count; i++) {
    section(p, x + i * spacing, () => {
      p.panel(
        metal,
        [
          [-10, y],
          [10, y],
          [13, y + 3],
          [13, y + 4],
          [9, y + 7],
          [-9, y + 7],
          [-13, y + 4],
          [-13, y + 3],
        ],
        6.25,
        0.48,
        0,
      )
    })
  }
}
function shroud(p) {
  p.bead(C.shade, 557, 0, 227, 13, 24)
  p.bead(C.dark, 581, -13, 202, 3.3, 12, 0.7)
  jacket(p, () => {
    for (let i = 0; i < 4; i++) {
      roll(p, i * q, () => {
        const metal = i % 2 ? C.base : C.steel
        // Open diagonal faces between the rails. Light reaches the return
        // surfaces and the inner dark cylinder, even looking into the end.
        roll(p, q / 2, () => {
          const holes = Array.from({ length: 9 }, (_, k) => ellipse(594 + k * 19.6, 0, 6.45, 5.3, 16))
          p.panel(i % 2 ? C.dark : C.tint, rect(581, -11, 187, 22, 2), 4.5, 0.63, 0, holes, 20.4)
        })
        p.box(C.shade, 579, -25, 191, 8, 19, 1, 0.65)
        ridge(p, 587, 17, -32, metal)
        for (const sign of [-1, 1]) {
          p.box(C.dark, 582, -24.8, 184, 2.6, 2.5, 1, 0.39, sign * 9.5)
        }
      })
    }
    p.sweep(
      C.dark,
      0,
      [
        [552, 19.5],
        [554, 22.5],
        [558, 23.5],
        [560, 28.5],
        [562, 29.5],
        [566, 29.5],
        [576, 27.8],
        [580, 28.1],
        [582, 25],
      ],
      32,
    )
    p.bead(C.shade, 564, 0, 2, 29.8, 32, 0.35)
    for (let i = 0; i < 34; i++)
      roll(p, (i * Math.PI) / 17, () =>
        p.panel(
          C.rubber,
          [
            [566, -30],
            [576, -28.5],
            [576, -26.2],
            [566, -28.2],
          ],
          2.5,
          0.3,
          0,
        ),
      )
    for (const x of [580, 767]) {
      p.bead(C.dark, x, 0, 4, 27.5, 32, 0.7)
      p.bead(C.steel, x + 3, 0, 2, 27, 32, 0.45)
    }
  })
  p.sweep(
    C.steel,
    0,
    [
      [766, 12],
      [866, 12],
      [869, 10.6],
      [915, 10.6],
      [916, 9.4],
      [933, 9.4],
      [935, 10.4],
      [969, 10.4],
    ],
    28,
  )
  p.panel(
    C.dark,
    [
      [770, 3],
      [770, -19],
      [793, -56],
      [795, -65],
      [811, -65],
      [815, -15],
      [823, -7],
      [823, 9],
      [804, 12],
      [800, -5],
      [788, -5],
      [782, 7],
    ],
    17,
    1.45,
    2,
    [
      [
        [781, -16, 2],
        [799, -45, 3],
        [801, -16, 2],
      ],
    ],
  )
  p.box(C.steel, 793, -61, 21, 11, 21, 2, 1.2)
  for (const x of [772, 806]) {
    p.bead(C.dark, x, 0, 18, 15.5, 24, 1.6)
    p.box(C.dark, x + 1, 6, 16, 13, 22, 3, 1.45)
    stud(p, x + 9, 14, 11, 3.3)
  }
  p.box(C.shade, 808, 17, 11, 8, 16, 1, 0.8)
  p.panel(C.dark, rect(770, 13, 17, 19, 6), 5, 0.75, 0, [rect(773, 17, 11, 12, 4)])
  // Cut-away outer cage. Keep the internal surface dark through the slots.
  p.bead(C.shade, 957, 0, 34, 7.5, 24, 0.6)
  p.bead(C.dark, 953, 0, 5, 12.2, 24, 0.5)
  p.bead(C.steel, 958, 0, 12, 13, 24, 1.4)
  p.bead(C.shade, 963, 0, 2, 13.15, 28, 0.3)
  for (let i = 0; i < 7; i++)
    roll(p, (i * Math.PI * 2) / 7, () =>
      p.panel(
        C.dark,
        [
          [968, -12.5],
          [971, -13],
          [990, -13],
          [994, -12],
          [994, -9],
          [968, -9],
        ],
        7,
        0.67,
        1,
      ),
    )
  rim(p, 990, 0, 10, 13)
  p.bead(C.steel, 992, 0, 2, 13.1, 32, 0.28)
}
function stock(p) {
  p.bead(C.shade, 187, -2, 98, 16.8, 32)
  p.box(C.dark, 154, 9, 114, 9, 14, 2, 0.97)
  for (const x of [218, 235, 252]) p.box(C.shade, x, 14, 8, 4.3, 9, 0.5, 0.3)
  p.bead(C.steel, 261, -2, 16, 21, 36, 1.2)
  for (let i = 0; i < 6; i++)
    roll(p, (i * Math.PI) / 3, () => p.box(C.shade, 260.8, -23, 7, 5.8, 6, 0.5, 0.4), -2)
  p.bead(C.dark, 276, -2, 7, 23, 32, 1.4)
  // Padded heel and hollow web with separate sling and lever openings.
  p.panel(
    C.black,
    [
      [21, -26, 8],
      [38, -25],
      [19, 136],
      [0, 135, 5],
    ],
    51,
    5,
    3,
  )
  for (let i = 0; i < 25; i++) p.box(C.rubber, 19.1 - i * 0.77, -19 + 6.1 * i, 6, 2.6, 44, 0.8, 0.48)
  p.panel(
    C.rubber,
    [
      [35, -25],
      [65, -25],
      [71, -8],
      [210, -7],
      [209, 19],
      [191, 33],
      [157, 35],
      [69, 99, 8],
      [58, 133],
      [46, 136],
      [17, 135],
    ],
    35,
    1.2,
    3,
    [
      [
        [70, 20, 6],
        [135, 20, 6],
        [58, 81, 7],
      ],
      rect(37, 71, 7.4, 49, 3, -6),
    ],
  )
  p.loft(
    C.black,
    [
      [30, -22, 22, 22, 2],
      [35, -27, 27, 27, 2],
      [49, -27, 27, 27],
      [197, -24, 24, 24],
      [211, -21, 21, 21],
      [215, -17, 18, 19],
    ],
    32,
    0.72,
  )
  p.loft(
    C.rubber,
    [
      [39, -16, 19, 24],
      [49, -20, 20, 28],
      [187, -18, 17, 25],
      [202, -15, 14, 23],
    ],
    28,
    0.56,
  )
  p.panel(
    C.black,
    [
      [70, 78],
      [80, 82],
      [165, 30],
      [154, 23],
    ],
    32,
    2,
    3,
  )
  p.panel(
    C.rubber,
    [
      [99, 57],
      [149, 25],
      [169, 22],
      [165, 39],
      [108, 67],
    ],
    40,
    2.1,
    3,
  )
  p.box(C.dark, 140, 11, 12, 30, 17, 2, 1)
  stud(p, 151, 34, 20, 5)
  for (let i = 0; i < 7; i++) p.inset(C.black, 112 + i * 4, 53 - i * 2.3, 2, 5, 20, 0.5, 0.9, -2)
  p.inset(C.black, 43, 88, 2, 30, 17.5, 0.8, 1.4, -4)
  p.relief(C.black, ellipse(179, 0, 9, 9, 20), 24.7, 2)
  p.relief(C.steel, ellipse(179, 0, 7, 7, 20), 26, 1.8, 0, 0.38, [ellipse(179, 0, 5.2, 5.2, 20)])
  p.relief(C.shade, ellipse(179, 0, 5.2, 5.2, 16), 26, 0.4)
}

function controls(p) {
  // Right side port, folded door, hinge and the raised deflector.
  p.panel(C.dark, rect(372, -19, 123, 24, 5), 8, 0.9, 0, [rect(375, -16, 117, 18, 5)], 17)
  p.panel(C.shade, rect(373, -18, 121, 22, 4), 1.5, 0.5, 0, [], 14.6)
  p.panel(
    C.steel,
    [
      [349, -20],
      [357, -24],
      [371, -18],
      [378, 6],
      [361, 11],
      [348, 6],
    ],
    18,
    2.6,
    3,
    [],
    18,
  )
  p.panel(
    C.dark,
    [
      [353, -16],
      [362, -15],
      [368, 6],
      [358, 6],
    ],
    12,
    1.2,
    1,
    [],
    25,
  )
  p.box(C.dark, 375, 7, 117, 21, 3, 2, 0.7, 21)
  p.panel(C.steel, rect(378, 9, 111, 17, 2), 2, 0.42, 0, [rect(381, 11, 105, 13, 2)], 23)
  p.box(C.dark, 427, 15, 17, 11, 4, 1, 0.92, 23.5)
  p.bead(C.steel, 368, 6, 131, 1.7, 14, 0.5, 1, 22)
  for (const [x, w] of [
    [370, 8],
    [382, 28],
    [413, 11],
    [440, 40],
    [484, 9],
  ])
    p.bead(C.dark, x, 6, w, 2.8, 16, 0.41, 1, 22)
  for (let k = 0; k < 8; k++) p.bead(C.steel, 424 + k * 1.96, 6, 1.6, 2.9, 12, 0.23, 1, 22)
  // The oblique end is visible from behind at the player camera.
  warp(
    p,
    (x, y, z) => [x, y, z + (343 - x) * 0.39],
    () => {
      p.sweep(
        C.steel,
        -2,
        [
          [298, 9],
          [302, 10],
          [310, 12],
          [340, 12],
          [350, 10],
        ],
        24,
        0.84,
        16,
      )
      p.bead(C.shade, 290, -2, 10, 7, 16, 1, 1, 16)
      p.bead(C.dark, 284, -2, 9, 10, 28, 1.1, 1, 16)
      for (let i = -3; i <= 3; i++)
        p.box(C.steel, 283, -2 + i * 2.3, 2, 1.1, 15 - i * i * 0.57, 0.25, 0.25, 16)
    },
  )
  p.inset(C.shade, 424, 30, 27, 16, 19, 8, 1.5, 0, right)
  p.inset(C.dark, 427, 32, 20, 12, 20.1, 6, 4, 0, right)
  for (let i = 0; i < 5; i++) p.inset(C.tint, 430 + 3.2 * i, 33.5, 1.45, 9, 23.49, 0.7, 1.09, 0, right)
  p.inset(C.steel, 455, 31, 101, 5, 22.5, 2, 3.5, 0, right)
  p.inset(C.dark, 449, 19, 6, 30, 22, 2, 4, -1, right)
  // Left side has a different silhouette and thumb surfaces.
  p.inset(C.dark, 399, 28, 42, 12, 19, 4, 3.6, 0, left)
  stud(p, 434, 34, 22, 5, left)
  p.inset(C.dark, 414, 0, 17, 29, 18, 3, 7, 1, left)
  p.inset(C.shade, 412, -4, 23, 17, 23, 5, 5, 0, left)
  for (let i = 0; i < 6; i++) p.inset(C.steel, 415, -2 + 2.3 * i, 17, 1.15, 27.25, 0.5, 1.25, 0, left)
  p.inset(C.dark, 363, -29, 26, 41, 13.5, 4, 5.4, 0, left)
  p.inset(C.shade, 367, -28, 17, 36, 18, 3, 1.6, 0, left)
  for (const [x, y, z, r] of [
    [300, 15, 19, 7],
    [349, 31, 19, 7.8],
    [390, 23, 19, 3.5],
    [405, 39, 19, 3.5],
    [545, 24, 22.5, 5.7],
  ])
    stud(p, x, y, z, r)
  p.inset(C.dark, 318, 28, 32, 8, 20.4, 4, 4.4, 0, left)
  for (let i = 0; i < 4; i++) p.inset(C.steel, 320 + 3.9 * i, 29, 2, 6, 24, 0.5, 1.1, 0, left)
  for (const x of [329, 345, 362])
    for (const dx of [0, 2, 4]) p.inset(C.steel, x + dx, x === 345 ? 15 : 20, 1, 2.6, 19, 0.2, 0.77, 0)
}
function receiver(p) {
  // Upper casting, rounded along the top, with a recessed side below the rail.
  p.sweep(
    C.steel,
    -9,
    [
      [282, 14],
      [286, 18],
      [306, 18],
      [312, 17],
      [518, 17],
      [533, 18],
      [549, 18],
      [552, 16],
      [558, 16],
    ],
    32,
    0.92,
  )
  p.panel(
    C.steel,
    [
      [282, -11],
      [290, -22],
      [310, -22],
      [315, -28],
      [539, -28],
      [552, -11],
      [556, 11],
      [306, 11],
      [297, 6],
      [282, 5],
    ],
    29,
    1.8,
    2,
  )
  p.panel(
    C.dark,
    [
      [281, -21],
      [297, -27],
      [543, -27],
      [550, -22],
      [314, -20],
      [304, -15],
      [281, -15],
    ],
    34,
    1.2,
    1,
  )
  p.box(C.steel, 310, -32, 234, 9, 22, 1.3, 1)
  ridge(p, 316, 21, -crown, C.steel)
  p.box(C.dark, 286, -29, 27, 9, 27, 2, 1)
  roll(p, q, () => {
    const wing = [
      [275, -31],
      [287, -29],
      [290, -16],
      [297, -10],
      [297, 10],
      [290, 16],
      [287, 29],
      [275, 31],
      [273, 22],
      [277, 11],
      [277, -11],
      [273, -22],
    ]
    p.panel(C.dark, wing, 10, 1.5, 3, [], 26.5)
    p.panel(
      C.black,
      [
        [286, -29],
        [300, -30],
        [305, -27],
        [300, -24],
        [294, -24],
        [291, -18],
        [284, -18],
      ],
      7,
      1,
      2,
      [],
      26.5,
    )
    p.panel(C.steel, ellipse(287, -24, 3.6, 3.6, 16), 1.3, 0.38, 0, [], 31.8)
    p.panel(C.shade, ellipse(287, -24, 1.7, 1.7, 12), 0.6, 0.24, 0, [], 32.4)
    p.panel(
      C.dark,
      [
        [276, -9],
        [315, -9],
        [315, 9],
        [276, 9],
      ],
      7,
      1,
      2,
      [],
      30,
    )
    p.panel(C.steel, rect(281, -6, 25, 12, 3), 1.6, 0.5, 0, [rect(283, -4.5, 21, 9, 2)], 33.5)
    for (const sign of [-1, 1])
      for (let i = 0; i < 6; i++)
        p.box(C.black, 273 + Math.abs(3 - i) * 0.5, sign * (15 + i * 2.3), 5, 1.3, 9, 0.3, 0.3, 26.5)
  })
  // Lower casting and the single continuous flat stamp field on either cheek.
  p.panel(
    C.base,
    [
      [282, -10],
      [301, -1],
      [310, 10],
      [551, 10],
      [551, 40],
      [461, 48],
      [383, 48],
      [358, 67],
      [313, 53],
      [317, 45],
      [306, 36, 9],
      [285, 34],
    ],
    38,
    2.2,
    3,
  )
  p.panel(
    C.steel,
    [
      [445, 15],
      [519, 15],
      [526, 8],
      [551, 9],
      [562, 19],
      [562, 65],
      [463, 83],
      [450, 50],
    ],
    45,
    2.4,
    3,
  )
  p.panel(
    C.steel,
    [
      [459, 78],
      [561, 60],
      [566, 69],
      [464, 87],
    ],
    50,
    1.9,
    2,
  )
  p.panel(
    C.dark,
    [
      [462, 84],
      [566, 66],
      [567, 70],
      [464, 89],
    ],
    47,
    0.85,
    1,
  )
  p.label(507, 51, 68, 19)
  controls(p)
  p.panel(
    C.dark,
    [
      [365, 44],
      [380, 45],
      [379, 82, 7],
      [452, 82, 7],
      [449, 45],
      [461, 46],
      [463, 85, 5],
      [447, 90],
      [376, 89, 11],
      [367, 80],
    ],
    19,
    1.5,
    2,
  )
  p.panel(
    C.black,
    [
      [398, 46],
      [410, 46],
      [405, 57],
      [406, 64],
      [411, 70],
      [420, 75],
      [418, 78],
      [408, 74],
      [400, 66],
      [397, 57],
    ],
    10,
    0.95,
    2,
  )
  // Profiled polymer grip with a rounded backstrap, finger rest and heel.
  p.panel(
    C.black,
    [
      [294, 35],
      [324, 38],
      [370, 59],
      [356, 89, 14],
      [359, 99],
      [352, 101],
      [346, 102],
      [324, 164, 13],
      [328, 181, 6],
      [270, 182, 7],
      [266, 173],
      [306, 70, 16],
      [309, 56, 8],
    ],
    45,
    8,
    4,
  )
  p.panel(
    C.rubber,
    [
      [267, 172],
      [326, 172],
      [330, 182],
      [270, 185],
      [266, 181],
    ],
    43,
    3,
    3,
  )
  p.relief(
    C.rubber,
    [
      [313, 76],
      [349, 89],
      [319, 166],
      [281, 166],
    ],
    22,
    1.4,
    4,
    0.5,
  )
  // Shallow diamond stippling in the grip only.
  for (let row = 0; row < 15; row++)
    for (let col = 0; col < 6; col++) {
      const x = 314 + col * 5.2 + (row % 2) * 2.6 - row * 1.95,
        y = 88 + row * 5.1
      if (y < 85 + col * 1.7) continue
      p.relief(
        C.black,
        [
          [x - 2, y],
          [x, y - 2.3],
          [x + 2, y],
          [x, y + 2.3],
        ],
        23.12,
        0.9,
        0,
        0.35,
      )
    }
}
function magazine(p) {
  // All trim follows the detachable layer, including its floor plate.
  p.ribbon(() => {
    p.panel(
      C.dark,
      [
        [475, 58],
        [561, 58],
        [565, 123, 25],
        [582, 171, 29],
        [610, 214],
        [533, 245],
        [506, 206, 25],
        [488, 159, 35],
      ],
      30.4,
      2.4,
      3,
    )
    for (let i = 0; i < 5; i++) {
      const x = 484 + 16.3 * i
      const line = (w) => [
        [x - w, 86 - i * 2],
        [x + 6 - w, 143 - i * 5, 14],
        [x + 23 - w, 193 - i * 7, 13],
        [x + 48 - w, 233 - i * 7],
        [x + 48 + w, 230 - i * 7],
        [x + 23 + w, 191 - i * 7, 13],
        [x + 6 + w, 143 - i * 5, 15],
        [x + w, 85 - i * 2],
      ]
      p.relief(C.shade, line(5.6), 15.2, 1.1, 2, 0.42)
      p.relief(C.steel, line(4.5), 16, 1.9, 2, 0.79)
    }
    p.panel(
      C.shade,
      [
        [526, 238],
        [609, 206],
        [614, 216],
        [533, 249],
      ],
      36,
      1.3,
      2,
    )
    p.panel(
      C.steel,
      [
        [530, 246],
        [615, 212],
        [618, 218],
        [533, 252],
      ],
      38,
      1.12,
      2,
    )
  })
}
export function carbine(p) {
  stock(p)
  receiver(p)
  shroud(p)
  magazine(p)
}
