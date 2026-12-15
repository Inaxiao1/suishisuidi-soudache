import { ink as I } from './relief.mjs'
import { flutes, smallCrests, pad, punch, surface, drawBand, arc, brush, vanishing } from './decor.mjs'
import { kite, underlay } from './long-forms.mjs'

// Broad asymmetric studies. Each is a single illustration with a different
// exterior curve, interior cut-outs, and balance of dark and light masses.
function shadowBox(p, x, y, w, h, k, type) {
  p.ribbon(() => {
    const outline = [
      [x, y + 5],
      [x + w * 0.6, y],
      [x + w, y + 6],
      [x + w + 1, y + h - 22],
      [x + w - 6, y + h - 5],
      [x + w - 17, y + h],
      [x + 20, y + h + 2],
      [x + 5, y + h - 8],
      [x, y + h - 24],
    ]
    p.panel(k, outline, 76, 2.4, 3.38)
    p.panel(
      I.dark,
      [
        [x - 3, y],
        [x + w + 4, y],
        [x + w + 6, y + 17],
        [x - 3, y + 22],
      ],
      83,
      2.45,
      3,
    )
    p.inset(I.shade, x + 11, y + 28, w - 17, h - 43, 37.95, 4, 2)
    p.inset(k, x + 13, y + 30, w - 21, h - 47, 39.5, 4, 2)
    p.lines(I.shade, x + 18, y + 30, Math.floor((w - 22) / 13), 13, 1.5, h - 49, 41.1, 0, 0, 1)
    if (type === 0) {
      p.inset(I.dark, x + 26, y + 23, 18, h - 29, 41.8, 2, 2)
      p.inset(I.dark, x + w - 32, y + 23, 11, h - 31, 41.8, 1, 2)
      surface(p, x + 49, y + 49, 41.8, 32, 20)
      p.inset(I.shade, x + 11, y + h - 22, w - 20, 4, 40.7, 1.36, 1.2, -1)
      p.inset(I.dark, x + 7, y + 24, 4, h - 39, 37.9, 0.86, 1.6, 1.66)
      p.inset(I.dark, x + w - 11, y + 24, 3, h - 40, 40.6, 0.83, 1.36, -2.12)
    } else {
      p.panel(
        I.dark,
        [
          [x + 10, y + h - 14],
          [x + w - 3, y + h - 19],
          [x + w + 5, y + h],
          [x + 5, y + h + 4],
        ],
        84,
        2.8,
        3,
      )
      p.inset(I.rubber, x + 19, y + 49, w - 34, 22, 41.6, 2.6, 2)
      p.lines(I.dark, x + 29, y + 54, Math.floor((w - 52) / 8), 8, 4, 12, 43, 0)
    }
    for (const X of [x + 13, x + w - 13]) p.dot(X, y + 9, 41.5, 4.4, I.steel)
  })
}
function notchwork(p, x, y, w, h, plane, token) {
  const n = token ? 9 : 11
  const s = (w - 8) / n
  p.inset(I.shade, x, y, w, h, plane, 3, 1.53)
  p.inset(I.dark, x + 3, y + 2, w - 7, h - 6, plane + 1.28, 2, 1.62)
  flutes(p, x + 8, y + 5, n, s, s * 0.58, h - 11, plane + 2.6, -2)
}
function ridge(p, l, r, theme, j) {
  p.panel(
    theme,
    [
      [l, -36],
      [l + 31, -44],
      [l + 80, -43],
      [l + 107, j === 3 ? -39 : -42],
      [r - 24, j === 1 ? -43 : -39],
      [r, -15],
      [r, 27],
      [r - 21, 39],
      [l + 22, 46],
      [l + 2, 22],
    ],
    68,
    3.25,
    5,
  )
  p.relief(
    I.dark,
    [
      [l + 8, -33],
      [r - 22, -33],
      [r - 19, -7],
      [l + 13, -4],
    ],
    34,
    2.1,
    2,
    0.45,
  )
  p.inset(I.shade, l + 20, -25, r - l - 51, 10, 35.7, 1.55, 2)
  p.inset(I.steel, l + 122, -23, r - l - 152, 2.7, 37.36, 0.83, 0.74, 0, [-1])
  p.inset(I.steel, l + 26, -31, r - l - 56, 1.96, 35.87, 0.5, 0.67)
  p.relief(
    I.dark,
    [
      [l + 10, -29],
      [l + 15, -32],
      [l + 20, -27],
      [l + 18, 14],
      [l + 12, 12],
    ],
    35.1,
    2.57,
    1.2,
    0.56,
    [],
    [1],
  )
  p.inset(theme, l + 20, -24, 86, 7, 37.5, 2, 1.44)
  p.inset(I.dark, l + 20, 16, r - l - 37, 5, 34, 1.2, 2)
  p.inset(I.shade, l + 26, 27, 49, 7, 34, 2, 1.22)
  for (const x of [l + 16, l + 75, r - 40, r - 17]) punch(p, x, 6, 34, 4.2)
  p.sweep(
    I.shade,
    -40,
    [
      [l + 24, 10],
      [l + 32, 15],
      [l + 86, 16],
      [r - 17, 15],
      [r, 9],
    ],
    12,
    1.69,
  )
  if (j % 2 === 0) drawBand(p, l + 32, r - 22, -60, 25, 17)
}
function gold(p, x, y, plane, accent = I.tint) {
  // A narrow lacquered backing under the two ribbons of colour.
  p.relief(
    I.shade,
    [
      [x - 12, y - 5],
      [x + 46, y - 5],
      [x + 56, y + 14],
      [x + 46, y + 72],
      [x - 15, y + 75],
      [x - 19, y + 33],
    ],
    33.6,
    (plane - 33.1) / 0.87,
    3,
    0.85,
  )
  for (let i = 0; i < 6; i++) {
    const t = x - Math.sin(i * 0.45) * 14 + i * 0.45
    const a = y + i * 12.5
    p.inset(accent, t, a, 49, 9.16, plane, 2.15, 4.22, 0, [-1])
    p.inset(I.steel, t, a, 49, 9.16, plane, 2.15, 4.22, 0, [1])
    p.inset(I.shade, t + 10, a - 0.5, 6.8, 10.2, plane + 3.58, 1.1, 1.84)
    p.inset(I.steel, t + 42, a, 3, 9, plane + 3.56, 0.7, 1.2)
  }
}
function vaulted(p, x, y, w, h, k) {
  p.panel(
    k,
    [
      [x, y],
      [x + 3, y - h + 3],
      [x + 14, y - h - 3],
      [x + w - 9, y - h - 5],
      [x + w, y - h + 5],
      [x + w + 1, y + 5],
      [x + w - 12, y + 4],
      [x + w - 13, y - h + 13],
      [x + 18, y - h + 16],
      [x + 12, y + 4],
    ],
    22,
    1.46,
    3.2,
  )
  p.panel(
    I.black,
    [
      [x + 12, y - h - 7],
      [x + w - 8, y - h - 8],
      [x + w - 6, y - h + 11],
      [x + 13, y - h + 15],
    ],
    29,
    2.9,
    5,
  )
  p.lines(I.rubber, x + 22, y - h - 2, Math.max(1, Math.floor((w - 34) / 10)), 10, 4, 13, 14.5, -2, 0, 1.5, 1)
}
function first(p) {
  p.panel(
    I.rubber,
    [
      [7, -34],
      [98, -41],
      [192, -43],
      [246, -27],
      [265, -9],
      [258, 32],
      [165, 22],
      [83, 68],
      [37, 108],
      [12, 109],
    ],
    53,
    4.4,
    7,
    [
      [
        [41, 9, 4],
        [135, 2, 5],
        [151, 11, 3],
        [44, 72, 4],
      ],
    ],
  )
  pad(p, -7, -34, 26, 153, 61)
  p.relief(
    I.base,
    [
      [30, -32],
      [203, -30],
      [194, -11],
      [105, -7],
      [29, -8],
    ],
    26.5,
    3,
    4,
    0.66,
  )
  p.inset(I.dark, 49, -25, 134, 6, 29, 1.61, 1.21)
  p.dot(166, 5, 26.5, 4.8, I.steel)
  p.relief(
    I.shade,
    [
      [35, 86],
      [114, 34],
      [133, 27],
      [129, 34],
      [37, 95],
    ],
    26.34,
    1.79,
    1.5,
    0.52,
  )
  p.bead(I.black, 244, -6, 54, 28)
  p.bead(I.dark, 238, -6, 18, 36)
  ridge(p, 268, 556, I.steel, 0)
  p.box(I.base, 270, -9, 124, 65, 63, 6, 3.2)
  kite(p, 278, 46, 0.92, I.black, -0.04)
  arc(p, 339, 40, 74, 47, 5, 26, -1)
  p.panel(
    I.dark,
    [
      [384, 28],
      [555, 12],
      [559, 76],
      [449, 85],
      [383, 56],
    ],
    72,
    3.2,
    4,
  )
  shadowBox(p, 433, 63, 123, 134, I.olive, 0)
  gold(p, 472, -18, 45, I.tint)
  surface(p, 520, 16, 36, 33, 17)
  p.sweep(
    I.dark,
    2,
    [
      [519, 29],
      [588, 23],
      [749, 21],
      [812, 14],
      [965, 12],
    ],
    16,
  )
  p.panel(
    I.shade,
    [
      [558, -17],
      [747, -18],
      [788, -7],
      [781, 45],
      [577, 48],
      [559, 31],
    ],
    70,
    4,
    4,
  )
  p.inset(I.steel, 587, 0, 175, 9, 35, 2, 2)
  flutes(p, 581, 14, 10, 19, 11, 24, 35, -7)
  p.loft(
    I.dark,
    [
      [555, -38, -15, 28],
      [568, -50, -14, 32],
      [716, -56, -14, 31],
      [738, -36, -16, 28],
    ],
    12,
    0.54,
  )
  p.lines(I.black, 585, -38, 7, 19.45, 12, 12, 31, -2)
  p.inset(I.dark, 571, -12, 173, 3.1, 34.94, 0.85, 1.07)
  p.inset(I.dark, 575, 37, 161, 2.89, 35, 0.8, 1.22)
  p.portrait(() => {
    vaulted(p, 581, -32, 112, 61, I.steel)
  })
  for (let i = 0; i < 4; i++) p.bead(i === 1 ? I.steel : I.shade, 784 + i * 17, 0, 11, 23 - i * 1.8, 14, 1.25)
  smallCrests(p, 850, -5, 28, 48, 29)
  p.box(I.steel, 818, 8, 26, 21, 19, 3, 1.67)
  p.bead(I.dark, 817, 27, 98, 7, 12, 1)
  p.box(I.shade, 878, 7, 15, 20, 18, 3, 1.27)
  vanishing(p, 905, 1000, 2, 10, 2)
  p.label(386, 5.8, 78, 17)
}
function second(p) {
  // Low, open wedge and a long stepped spine. This design used to be
  // geometrically almost identical to entry 02 in the old import.
  p.panel(
    I.base,
    [
      [9, -35],
      [140, -43],
      [196, -37],
      [211, -19],
      [206, 6],
      [163, 14],
      [116, 52],
      [56, 119],
      [15, 118],
    ],
    46,
    3.3,
    6,
    [
      [
        [41, 0, 4],
        [136, -7, 4],
        [102, 36, 4],
        [48, 84, 4],
      ],
    ],
  )
  p.panel(
    I.dark,
    [
      [31, -47],
      [176, -44],
      [185, -33],
      [164, -15],
      [28, -13],
    ],
    51,
    2.6,
    3,
  )
  pad(p, -4, -42, 31, 169, 57, 5)
  p.inset(I.shade, 54, -36, 99, 11, 25.5, 2, 1.5)
  p.inset(I.base, 62, -33, 67, 4, 26.79, 0.9, 1)
  p.relief(
    I.dark,
    [
      [48, 93],
      [134, 11],
      [144, 13],
      [81, 74],
      [53, 104],
    ],
    23,
    1.97,
    2.25,
    0.41,
  )
  p.inset(I.shade, 148, -14, 12, 23, 23, 1.9, 1.45)
  p.bead(I.dark, 180, -15, 118, 18)
  p.bead(I.base, 210, -15, 21, 23)
  p.bead(I.shade, 259, -15, 39, 25)
  p.box(I.steel, 274, -40, 54, 66, 60, 5, 3)
  ridge(p, 287, 555, I.base, 1)
  p.panel(
    I.steel,
    [
      [311, 17],
      [528, 18],
      [525, 62],
      [438, 75],
      [404, 47],
      [331, 56],
    ],
    62,
    2.5,
    4,
  )
  drawBand(p, 312, 576, -58, 28, 19)
  smallCrests(p, 339, -59, 39, 15, 24)
  kite(p, 293, 40, 0.92, I.rubber, -0.11)
  arc(p, 354, 41, 69, 42, 5, 25)
  underlay(p, 428, 49, 4)
  p.relief(
    I.dark,
    [
      [428, 61],
      [520, 57],
      [532, 100],
      [472, 113],
      [443, 101],
    ],
    19.5,
    2.4,
    3,
    0.56,
  )
  p.sweep(
    I.dark,
    0,
    [
      [552, 21],
      [715, 16],
      [797, 11],
      [930, 10],
    ],
    16,
  )
  p.panel(
    I.tint,
    [
      [549, -39],
      [761, -40],
      [804, -22],
      [789, 24],
      [746, 30],
      [579, 41],
      [546, 25],
    ],
    61,
    3.6,
    4.5,
  )
  notchwork(p, 563, -30, 198, 18, 30.5, 1)
  p.lines(I.dark, 567, -5, 15, 14, 8, 28, 30.5, 6, 0, 1.7, 1)
  p.box(I.dark, 555, -47, 196, 11, 43, 2, 1.6)
  p.inset(I.dark, 576, -9, 190, 2.6, 30.48, 0.76, 1.07)
  p.dot(775, -14, 30.3, 4.7, I.steel)
  p.bead(I.shade, 781, -1, 21, 22)
  p.bead(I.base, 805, -1, 19, 18)
  p.panel(
    I.dark,
    [
      [772, 9],
      [799, 18],
      [875, 47],
      [858, 54],
      [757, 29],
    ],
    25,
    1.63,
    2,
  )
  p.box(I.black, 762, 27, 95, 9, 37, 3, 1.3)
  smallCrests(p, 835, -6, 33, 48, 25)
  vanishing(p, 885, 1000, 0, 10.5, 2)
  surface(p, 532, 5, 34, 32, 16)
  p.label(437, 7, 80, 18)
}
function third(p) {
  p.panel(
    I.dark,
    [
      [0, -35],
      [59, -38],
      [163, -48],
      [212, -46],
      [249, -27],
      [243, 20],
      [142, 38],
      [101, 54],
      [38, 119],
      [0, 119],
    ],
    64,
    4.6,
    8,
  )
  pad(p, 0, -38, 23, 162, 71, 6)
  p.panel(
    I.base,
    [
      [23, -33],
      [177, -51],
      [225, -43],
      [207, -2],
      [31, 16],
    ],
    70,
    3.3,
    6,
  )
  p.inset(I.shade, 42, -18, 136, 10, 35, 1.4, 2, -5)
  p.relief(
    I.rubber,
    [
      [39, 27],
      [135, 9],
      [95, 52],
      [44, 96],
    ],
    32,
    2.7,
    8,
    0.61,
  )
  ridge(p, 219, 520, I.steel, 3)
  p.panel(
    I.shade,
    [
      [228, 18],
      [520, 16],
      [511, 71],
      [350, 82],
      [314, 59],
      [246, 61],
    ],
    69,
    2.9,
    5,
  )
  kite(p, 280, 51, 0.9, I.rubber, -0.15)
  arc(p, 342, 59, 80, 42, 5, 27, 4)
  underlay(p, 416, 63, 3)
  p.panel(
    I.base,
    [
      [225, -38],
      [239, -55],
      [427, -57],
      [492, -54],
      [514, -41],
      [514, -12],
      [491, -8],
      [245, -8],
      [225, -15],
    ],
    78,
    2.5,
    2.37,
  )
  p.inset(I.steel, 46, -28, 107, 3.62, 35, 1.1, 1.02, -2)
  p.inset(I.dark, 361, -53, 91, 2.91, 39, 1, 0.95)
  p.inset(I.dark, 414, 43, 64, 4.3, 34.5, 1, 1.46)
  p.inset(I.dark, 253, -45, 219, 13, 39, 2, 1.6, -3)
  p.lines(I.shade, 257, -42, 13, 16, 8, 6, 40.2, 0, 0, 1.2)
  p.sweep(
    I.dark,
    0,
    [
      [507, 29],
      [652, 18],
      [679, 16],
      [939, 11],
    ],
    16,
  )
  p.panel(
    I.tint,
    [
      [510, -13],
      [714, -21],
      [754, -5],
      [743, 33],
      [564, 51],
      [533, 47],
      [510, 31],
    ],
    84,
    4.75,
    6,
  )
  p.relief(
    I.base,
    [
      [541, -1],
      [722, -13],
      [720, 30],
      [544, 41],
    ],
    42,
    2.25,
    5,
    0.69,
  )
  p.lines(I.shade, 547, 9, 12, 14, 6, 19, 43.9, 3, -0.68, 1.5, 2)
  p.inset(I.dark, 557, 34, 95, 3, 43.94, 1, 1)
  p.sweep(
    I.steel,
    -33,
    [
      [508, 19],
      [596, 19],
      [663, 16],
      [713, 14],
    ],
    14,
  )
  p.bead(I.black, 713, -30, 39, 17)
  p.box(I.dark, 725, -39, 18, 65, 48, 3, 2)
  p.bead(I.shade, 727, 15, 192, 10)
  p.bead(I.steel, 800, -1, 48, 17)
  p.bead(I.base, 883, -1, 23, 15)
  smallCrests(p, 812, -10, 28, 54, 23)
  smallCrests(p, 254, -56, 40, 32, 30)
  p.portrait(() => {
    p.panel(
      I.dark,
      [
        [397, -46],
        [394, -72],
        [349, -103],
        [347, -114],
        [456, -112],
        [460, -92],
        [421, -86],
        [418, -41],
      ],
      24,
      1.7,
      3,
    )
    p.box(I.rubber, 332, -123, 142, 30, 38, 5, 3)
    brush(p, 344, -117, 119, 17, 19, 3)
  })
  vanishing(p, 902, 1000, 0, 12, 0)
  p.label(324, -19, 94, 22)
}
function fourth(p) {
  p.panel(
    I.bark,
    [
      [11, -27],
      [170, -39],
      [242, -40],
      [275, -19],
      [272, 9],
      [227, 31],
      [210, 54],
      [160, 44],
      [113, 69],
      [77, 111],
      [47, 124],
      [2, 106],
    ],
    51,
    4.43,
    8,
    [
      [
        [56, -3, 10],
        [167, -13, 13],
        [201, 2, 8],
        [142, 14, 4],
        [73, 59, 12],
        [51, 48, 8],
      ],
    ],
  )
  pad(p, -6, -36, 25, 152, 56, -3)
  p.relief(
    I.oak,
    [
      [19, -24],
      [185, -44],
      [203, -23],
      [29, -4],
    ],
    25.5,
    2.3,
    4,
    0.5,
  )
  for (const x of [31, 225]) punch(p, x, 16, 25.5, 4.5)
  p.relief(
    I.oak,
    [
      [40, 68],
      [126, 31],
      [141, 28],
      [102, 51],
      [52, 87],
    ],
    25.5,
    1.15,
    2,
    0.36,
  )
  p.inset(I.dark, 213, -21, 7, 41, 25.48, 1, 1.64, 1.6)
  p.box(I.dark, 243, -32, 62, 62, 54, 4, 3)
  ridge(p, 273, 558, I.steel, 3)
  p.panel(
    I.dark,
    [
      [325, 29],
      [524, 31],
      [507, 65],
      [403, 81],
      [315, 56],
    ],
    74,
    2.9,
    5,
  )
  kite(p, 269, 43, 0.91, I.oak, -0.06)
  arc(p, 331, 42, 68, 39, 4.5, 26)
  shadowBox(p, 415, 66, 104, 128, I.olive, 1)
  gold(p, 512, -17, 42, I.dust)
  p.sweep(
    I.steel,
    -26,
    [
      [474, 19],
      [540, 17],
      [676, 12],
      [722, 8, 0],
    ],
    14,
  )
  p.sweep(
    I.dark,
    3,
    [
      [527, 21],
      [571, 21],
      [636, 13],
      [939, 11],
    ],
    14,
  )
  p.bead(I.shade, 582, -1, 34, 26)
  p.bead(I.dark, 619, 0, 33, 19)
  for (let i = 0; i < 4; i++) p.bead(I.shade, 671 + i * 11, 3, 5, 17, 12, 1)
  p.box(I.dark, 551, 26, 198, 8, 20, 1.6, 1.4)
  p.panel(
    I.dark,
    [
      [716, -8],
      [745, -1],
      [770, 36],
      [749, 49],
      [712, 27],
    ],
    38,
    2.1,
    4,
  )
  p.bead(I.shade, 733, 3, 35, 17, 14)
  p.bead(I.dark, 787, 3, 26, 14)
  p.bead(I.dark, 879, 3, 23, 12)
  p.bead(I.steel, 847, 3, 8, 13)
  smallCrests(p, 893, -6, 28, 49, 25)
  p.portrait(() => {
    p.panel(
      I.dark,
      [
        [420, -37],
        [432, -58],
        [536, -106],
        [569, -103],
        [567, -88],
        [473, -33],
      ],
      22,
      2.6,
      3,
    )
    p.panel(
      I.oak,
      [
        [474, -86],
        [566, -125],
        [578, -101],
        [485, -65],
      ],
      34,
      3,
      4.7,
    )
    for (const x of [499, 554]) punch(p, x, x === 499 ? -83 : -105, 17, 3.73)
  })
  vanishing(p, 897, 1000, 3, 10, 1)
  p.label(388, 4, 77, 18)
}
export const denseForms = { 20: first, 21: second, 22: third, 23: fourth }
