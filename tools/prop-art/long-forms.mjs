import { umber } from './umber.mjs'
import { ink as I } from './relief.mjs'
import { flutes, smallCrests, shadows, disc, pad, punch, drawBand, vanishing, arc, facets } from './decor.mjs'

// The words used here refer to graphic forms on an illustration canvas.
// The page has no conversion to physical units. Contour + light rhythm,
// not material substitutions, differentiate the entries in the catalogue.
export function kite(p, x, y, s = 1, k = I.black, angle = 0) {
  const at = (a, b) => [x + (a + angle * b) * s, y + b * s]
  p.panel(
    k,
    [
      at(0, 0),
      at(70, -1),
      at(53, 33),
      at(30, 89),
      at(28, 112),
      at(36, 122),
      at(32, 131),
      at(-26, 139),
      at(-41, 134),
      at(-42, 123),
      at(-9, 40),
    ],
    46 * s,
    3.1 * s,
    4 * s,
  )
  p.relief(
    I.rubber,
    [at(2, 27), at(47, 26), at(21, 91), at(17, 116), at(-28, 123)],
    23 * s,
    1.86 * s,
    4 * s,
    0.44 * s,
  )
  for (let i = 0; i < 7; i++) {
    const u = 43 + i * 10
    const mark = [
      at((43 - u) * 0.38, u),
      at(34 + (43 - u) * 0.38, u - 2),
      at(34 + (43 - u) * 0.38, u + 1),
      at(-1 + (43 - u) * 0.38, u + 3),
    ]
    p.relief(I.shade, mark, 24.4 * s, s, 0, 0.14 * s)
  }
  p.relief(I.dark, [at(-40, 123), at(28, 115), at(32, 129), at(-38, 136)], 22.7 * s, 1.9, 2, 0.48)
}
function sail(p) {
  if (p.id === 0) {
    p.bead(I.shade, 73, -5, 225, 16, 18, 1)
    p.bead(I.dark, 243, -5, 25, 18, 18, 1.53)
    p.bead(I.steel, 267, -5, 29, 23, 16, 1.63)
    for (const i of [201, 215, 228]) p.bead(I.dark, i, -5, 3, 17, 16, 0.82)
    p.loft(
      I.black,
      [
        [1, -36, 127, 24, 6],
        [6, -38, 127, 27, 6],
        [15, -38, 128, 28, 5],
        [24, -35, 123, 23, 5],
      ],
      14,
      0.38,
    )
    p.panel(
      I.tint,
      [
        [15, -32],
        [64, -38],
        [175, -33],
        [212, -24],
        [216, 12],
        [185, 28],
        [145, 28],
        [102, 62],
        [65, 80],
        [43, 122],
        [17, 123],
      ],
      52,
      2.12,
      2.25,
      [
        [
          [47, 26, 4],
          [113, 22, 2],
          [44, 68, 2],
        ],
      ],
    )
    p.panel(
      I.base,
      [
        [26, 20],
        [91, 17],
        [150, 16],
        [145, 24],
        [117, 31],
        [109, 28],
        [32, 33],
      ],
      54,
      1.3,
      1.5,
    )
    p.relief(
      I.tint,
      [
        [28, -28],
        [120, -35],
        [195, -28],
        [205, -19],
        [203, 2],
        [157, 12],
        [33, 15],
      ],
      26,
      2.64,
      2,
      0.61,
    )
    p.inset(I.dark, 36, -26, 138, 9, 28, 1.5, 1.2, 3)
    p.inset(I.tint, 41, -24, 127, 5, 29, 1, 0.82, 2)
    p.inset(I.tint, 25, 32, 10, 68, 26, 2, 1.4, 1.5)
    p.inset(I.dark, 28, 70, 3.7, 26, 27, 1.2, 1.13, 1.3)
    p.relief(
      I.dark,
      [
        [100, 56],
        [138, 25],
        [165, 27],
        [165, 40],
        [131, 55],
      ],
      26,
      4,
      2,
      0.91,
    )
    p.dot(151, 37, 29, 6, I.steel)
    p.dot(181, -13, 28.15, 4.63, I.steel)
    return
  }
  if (p.id === 2) {
    // Low tapered shoulder in silhouette. The interrupted folds on the
    // reverse stay visible above its one thin diagonal support.
    p.loft(
      I.black,
      [
        [0, -28, 127, 19, 5],
        [5, -36, 129, 22, 5],
        [19, -37, 127, 23, 4],
        [25, -28, 122, 20, 3],
      ],
      12,
      0.3,
    )
    p.panel(
      I.base,
      [
        [18, -29],
        [63, -38],
        [152, -40],
        [232, -33],
        [252, -19],
        [250, 7],
        [209, 18],
        [140, 18],
        [47, 37],
        [26, 82],
        [18, 115],
      ],
      51,
      2.1,
      2.9,
    )
    p.panel(
      I.dark,
      [
        [16, 23],
        [52, 21],
        [46, 91],
        [132, 39],
        [169, 17],
        [201, 16],
        [64, 108],
        [31, 123],
        [15, 122],
      ],
      41,
      1.6,
      3,
    )
    p.panel(
      I.steel,
      [
        [24, -22],
        [105, -41],
        [191, -41],
        [224, -34],
        [226, -8],
        [213, -4],
        [32, 4],
      ],
      56,
      1.7,
      2.2,
    )
    p.inset(I.shade, 38, -20, 159, 10, 28, 3, 1.2, -5)
    p.inset(I.tint, 53, -18, 98, 4, 28.9, 1, 0.89, -2)
    p.inset(I.rubber, 63, 3, 95, 4, 25.5, 1, 1.4, -2)
    p.inset(I.dark, 192, -29, 23, 37, 28.5, 2, 1.5, -3)
    p.dot(200, -14, 29, 5, I.steel)
    p.dot(32, 15, 25.5, 4.7, I.dark)
    p.bead(I.shade, 220, -6, 98, 15, 18, 1.5)
    p.bead(I.dark, 246, -6, 17, 22, 16, 1.3)
    p.bead(I.steel, 265, -6, 18, 24, 16, 1.1)
    return
  }
  const color = I.rubber
  const n = -34
  p.bead(I.dark, 79 + n, -5, 255, 15, 16, 2)
  p.bead(I.shade, 237 + n, -5, 12, 19, 16, 1.3)
  p.bead(I.dark, 267 + n, -5, 26, 23, 16, 1.4)
  p.bead(I.steel, 289 + n, -5, 7, 24, 16, 1.2)
  const points = [
    [3, -26],
    [36, -29],
    [165 + n, -31],
    [195 + n, -20],
    [199 + n, 17],
    [176 + n, 23],
    [157 + n, 23],
    [122 + n, 51],
    [102 + n, 52],
    [52, 94],
    [25, 125],
    [4, 124],
  ]
  const neg = [
    [
      [37, 25, 3],
      [104 + n * 0.55, 17, 3],
      [37, 76, 3],
    ],
  ]
  p.panel(color, points, 53, 3.2, 4.8, neg)
  const a = 175 + n
  p.panel(
    I.base,
    [
      [22, -29],
      [a - 13, -33],
      [a, -26],
      [a + 5, -16],
      [a + 4, 4],
      [26, 12],
      [16, 5],
    ],
    58,
    2.5,
    4,
  )
  p.relief(
    I.dark,
    [
      [30, -22],
      [a - 7, -24],
      [a - 2, -14],
      [a - 6, -9],
      [40, -5],
    ],
    29,
    1.56,
    2,
    0.38,
  )
  p.inset(color, 45, -18, (a - 48) * 0.82, 6.6, 30.32, 2, 1.05, -2)
  pad(p, -5, -34, 25, 164, 62, 4)
  p.inset(I.shade, 24, -12, 5, 75, 26.5, 1.7)
  p.panel(
    I.dark,
    [
      [95 + n, 44],
      [129 + n, 20],
      [162 + n, 26],
      [151 + n, 39],
      [129 + n, 51],
    ],
    60,
    1.5,
    3,
  )
  disc(p, 128 + n, 38, 30, 5)
  for (const x of [167 + n, 209 + n, 250 + n]) p.bead(I.shade, x, -5, 5, 16, 14, 1)
}
function underlay(p, x, y, variant = 0) {
  p.ribbon(() => {
    const theme = variant === 2 ? I.tint : variant === 3 ? I.dark : I.steel
    // Eased bands follow a common set of low-order paths.
    const paths = {
      0: [
        [0, 0],
        [86, 0],
        [89, 67],
        [108, 115],
        [135, 159],
        [58, 191],
        [32, 151],
        [13, 102],
      ],
      2: [
        [0, 0],
        [85, 0],
        [95, 116],
        [101, 170],
        [11, 181],
        [4, 84],
      ],
      3: [
        [0, 0],
        [94, 0],
        [101, 110],
        [6, 123],
      ],
      4: [
        [0, 0],
        [91, 0],
        [95, 42],
        [109, 92],
        [129, 126],
        [49, 161],
        [26, 126],
        [7, 74],
      ],
    }[variant]
    const ab = (pt, off = 0) => [pt[0] + x, pt[1] + y + off]
    const shape = paths.map((pt) => ab(pt))
    p.panel(theme, shape, 39, 2.45, 3.8)
    const n = variant === 3 ? 3 : 4
    for (let i = 0; i < n; i++) {
      const l = 9 + i * 18
      const t = i / (n - 1)
      const path =
        variant === 2 || variant === 3
          ? [
              [l, 21],
              [l + 11, 20],
              [l + 19, (variant === 3 ? 98 : 154) - 9 * t],
              [l + 9, (variant === 3 ? 99 : 155) - 9 * t],
            ]
          : variant === 4
            ? [
                [l, 12],
                [l + 10, 11],
                [l + 16, 58],
                [l + 43, 143 - 27 * t],
                [l + 34, 146 - 27 * t],
                [l + 7, 60],
              ]
            : [
                [l, 18],
                [l + 10, 17],
                [l + 16, 76 - 11 * t],
                [l + 30, 121 - 19 * t],
                [l + 54, 172 - 22 * t],
                [l + 44, 176 - 22 * t],
                [l + 20, 125 - 19 * t],
                [l + 6, 78 - 11 * t],
              ]
      p.relief(
        I.dark,
        path.map((v) => ab(v)),
        19.5,
        1.95,
        3,
        0.52,
      )
    }
    const at = variant === 3 ? 3 : variant === 2 ? 4 : 5
    const [u, v] = [paths[at], paths[at - 1]]
    p.panel(
      I.shade,
      [ab([u[0] - 6, u[1] - 7]), ab([v[0], v[1] - 9]), ab([v[0] + 7, v[1] + 2]), ab([u[0] + 2, u[1] + 7])],
      47,
      1.32,
      2,
    )
  })
}
function spine(p, l, r, c = I.steel) {
  p.panel(
    c,
    [
      [l, -32],
      [l + 16, -44],
      [r - 18, -44],
      [r, -28],
      [r, 29],
      [r - 9, 33],
      [l + 11, 35],
      [l, 16],
    ],
    60,
    2.38,
    2,
  )
  p.box(I.dark, l + 8, -11, r - l - 10, 12, 64, 3, 1)
  p.inset(I.shade, l + 5, 26, r - l - 16, 4, 30, 0.8, 1)
  p.inset(I.shade, l + 30, -28, r - l - 73, 9, 30, 2, 1.4)
  p.inset(I.dark, l + 41, -26, r - l - 128, 5, 31.23, 1.4, 1.17)
  shadows(p, r - 113, -5, 92, 24, 32, 1)
  shadows(p, l + 81, -8, 97, 21, 32, -1)
  for (const x of [l + 20, r - 14]) punch(p, x, 15, 30, 4.1)
}
function ribbed(p, x, r, variant) {
  const n = variant === 2 ? 12 : 13
  const d = r - x
  const color = variant === 0 ? I.tint : I.base
  p.loft(
    color,
    [
      [x, -29, 30, 23],
      [x + 8, -37, 38, 30],
      [x + 19, -33, 37, 31],
      [r - 22, -30, 31, 27],
      [r - 9, -30, 30, 27],
      [r, -23, 24, 24],
    ],
    24,
    0.65,
  )
  if (variant === 0) {
    for (let i = 0; i < n; i++) {
      const f = i / n
      p.bead(color, x + 11 + f * (d - 21), 1, 9, 37 - 4 * f, 24, 1.8, 0.945)
    }
  } else {
    p.panel(
      color,
      [
        [x + 9, -28],
        [x + 31, -37],
        [r - 20, -35],
        [r, -27],
        [r, 22],
        [r - 14, 32],
        [x + 22, 37],
        [x + 8, 27],
      ],
      64,
      1.9,
      5,
    )
    p.inset(I.shade, x + 14, -2, d - 31, 7, 32, 2)
    flutes(p, x + 21, -24, n, (d - 31) / n, ((d - 49) / n) * 0.78, 13, 32, -4)
    flutes(p, x + 25, 13, n - 1, (d - 31) / n, ((d - 49) / n) * 0.76, 10, 32, -4)
    p.box(I.dark, x + 14, -43, d - 27, 9, 45, 1.4, 1.1)
    facets(p, x + 15, -47, Math.floor((d - 38) / 12), 12, 5, 9, 40, I.tint)
  }
  p.bead(I.shade, x - 6, 0, 13, 40, 24, 1.3, 0.93)
  p.bead(I.dark, r - 5, 0, 10, 31, 16, 2)
}
function angular(p, form) {
  const p0 = form === 0,
    p2 = form === 2
  const left = p0 ? 288 : 273
  const end = p0 ? 572 : 566
  const r = p0 ? 793 : 868
  sail(p)
  const theme = p0 ? I.steel : I.base
  spine(p, left, end, theme)
  p.panel(
    theme,
    [
      [left + 19, 20],
      [end - 14, 20],
      [end + 3, 36],
      [end - 5, 85],
      [end - 100, 105],
      [end - 117, 63],
      [left + 104, 58],
      [left + 79, 83],
      [left + 17, 57],
    ],
    62,
    2.8,
    3,
  )
  p.relief(
    p2 ? I.tint : I.dark,
    [
      [left + 26, 27],
      [left + 85, 26],
      [left + 74, 55],
      [left + 33, 57],
    ],
    31,
    1.92,
    3,
    0.51,
  )
  p.inset(I.shade, end - 99, 41, 85, 8, 31, 1.7, 1.55)
  p.relief(
    I.steel,
    [
      [end - 94, 63],
      [end - 13, 52],
      [end - 14, 73],
      [end - 90, 89],
    ],
    31,
    2,
    2,
    0.4,
  )
  p.dot(left + 53, 41, 32.6, 5)
  p.dot(end - 111, 33, 31, 5)
  p.dot(end - 15, 32, 31, 4.4)
  kite(p, left + 24, 63, 1, p2 ? I.tint : I.black, p2 ? 0.03 : 0)
  arc(p, left + 85, 54, end - left - 186, 48, 5.6, 21, -4)
  underlay(p, end - 97, 68, p0 ? 0 : 2)
  ribbed(p, end, r, p0 ? 0 : 2)
  drawBand(p, left + 12, end - 12, -51, 28, p0 ? 20 : 18)
  smallCrests(p, left + 30, -50, 39, 21)
  if (p0) {
    p.panel(
      I.dark,
      [
        [785, 5],
        [798, -29],
        [824, -75],
        [840, -75],
        [841, -24],
        [850, 15],
        [828, 15],
        [822, -31],
        [804, 1],
      ],
      23,
      1.47,
      2,
    )
    p.bead(I.dark, 805, 0, 167, 10, 18, 1)
    p.bead(I.steel, 835, 0, 21, 18, 16, 1.38)
    p.bead(I.dark, 867, 0, 24, 12, 16, 1.45)
  } else {
    smallCrests(p, r - 26, -43, 30, 27, 28)
    p.bead(I.black, r + 4, -1, 33, 18, 16, 1.1)
  }
  vanishing(p, p0 ? 851 : 882, 1000, 0, p0 ? 10.5 : 13.4, p2 ? 1 : 0)
  p.label(end - 53, 70, 46, 14)
}
export const mainForms = { 0: (p) => angular(p, 0), 1: umber, 2: (p) => angular(p, 2) }
export { underlay, sail, spine }
