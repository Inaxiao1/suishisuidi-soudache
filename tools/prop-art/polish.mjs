import { ink as I, rect, ellipse } from './relief.mjs'
import { disc, flutes, brush } from './decor.mjs'

// A second pass of asymmetric highlights, stamped plates, edging and
// identity motifs. Kept separate from the primary silhouette drawings.
function signature(p, x, y, z, width) {
  p.relief(I.shade, rect(x - 1, y - 1, width + 2, 16, 3), z, 1.4, 0, 0.36)
  p.inset(I.steel, x, y, width, 14, z + 1.09, 2, 1.6)
  for (let j = 0; j < 3; j++) {
    p.inset(j === 0 ? I.silver : I.dark, x + 6 + j * 3.8, y + 3.8, 2.4, 6.2, z + 2.31, 0.38, 0.96, -2)
  }
  p.inset(I.shade, x + 19, y + 5, width - 25, 1.33, z + 2.33, 0.1, 0.53)
  p.inset(I.dark, x + 19, y + 8, width - 31, 1.21, z + 2.33, 0.2, 0.54)
}
function coin(p, x, y, z, r = 6) {
  p.relief(I.dark, ellipse(x, y, r, r, 20), z, 2, 0, 0.51)
  p.relief(I.steel, ellipse(x, y, r * 0.88, r * 0.88, 20), z + 1.56, 2.22, 0, 0.6)
  p.relief(I.shade, ellipse(x, y, r * 0.48, r * 0.48, 8), z + 3.23, 1.8, 0, 0.5)
  p.relief(I.dark, ellipse(x + 0.5, y, r * 0.25, r * 0.25, 10), z + 4.63, 1, 0, 0.19)
}
function closeup(p, offset, variant) {
  const x = offset
  // Thin stepped castings are visible edge-on from the player camera.
  p.panel(
    I.dark,
    [
      [x - 5, -27],
      [x + 5, -41],
      [x + 27, -42],
      [x + 38, -33],
      [x + 31, 15],
      [x + 17, 25],
      [x - 6, 19],
    ],
    65,
    2.5,
    4,
  )
  p.panel(
    I.steel,
    [
      [x - 7, -26],
      [x + 1, -33],
      [x + 8, -25],
      [x + 9, 16],
      [x + 3, 19],
      [x - 6, 16],
    ],
    69,
    2,
    3,
  )
  p.relief(
    I.base,
    [
      [x - 6, -14],
      [x + 22, -20],
      [x + 44, -14],
      [x + 42, 2],
      [x + 18, 9],
      [x - 3, 5],
    ],
    34.3,
    6,
    3,
    1.34,
  )
  coin(p, x + 14, -5, 39.36, 6)
  p.inset(I.steel, x + 24, -12, 13, 8, 39.4, 1, 1.41)
  p.inset(I.shade, x + 29, -10, 7, 3.5, 40.5, 0.6, 1.09)
  p.panel(
    I.dark,
    [
      [x - 16, -42],
      [x + 1, -46],
      [x + 23, -46],
      [x + 31, -37],
      [x + 32, -29],
      [x + 5, -28],
      [x - 14, -33],
    ],
    82,
    2.05,
    3,
  )
  p.box(I.steel, x - 12, -46, 29, 7, 91, 2, 1.5)
  for (let i = 0; i < 5; i++) {
    p.box(I.rubber, x - 11 + i * 5, -47, 2.65, 3.9, 89, 1, 0.89)
  }
  p.box(I.shade, x + 37, -40, 149, 12, 64, 3.1, 1.65)
  p.inset(I.steel, x + 40, -37, 131, 6, 32, 2, 1.46)
  p.relief(
    I.dark,
    [
      [x + 22, 16],
      [x + 76, 13],
      [x + 88, 22],
      [x + 74, 26],
      [x + 21, 23],
    ],
    31.3,
    3.3,
    2,
    0.88,
  )
  p.relief(
    I.steel,
    [
      [x + 23, 18],
      [x + 56, 15],
      [x + 62, 19],
      [x + 56, 23],
      [x + 24, 20],
    ],
    34,
    2.3,
    1,
    0.62,
  )
  coin(p, x + 64, 19, 34, 6.3)
  p.dot(x + 26, 20, 35.8, 3.72)
  coin(p, x + 103, 38, 31, 6.6)
  p.inset(I.black, x + 123, 30, 25, 12, 31, 2, 1.73)
  p.inset(I.steel, x + 126, 31.6, 19, 8.6, 32.36, 1, 2.17)
  brush(p, x + 129, 33, 13, 6.2, 34.1, 3)
  if (variant === 0) {
    const shape = [
      [x + 153, 14],
      [x + 166, 14],
      [x + 177, 38],
      [x + 171, 64],
      [x + 157, 67],
      [x + 149, 56],
    ]
    p.relief(I.dark, shape, 31, 3, 3, 0.71)
    coin(p, x + 163, 25, 33.3, 5.5)
    p.inset(I.rubber, x + 155, 39, 16, 15, 33.4, 2, 3, -2)
    p.lines(I.steel, x + 158, 41, 4, 3.1, 1, 11, 35.92, -1.25)
  } else {
    p.relief(
      I.tint,
      [
        [x + 146, 12],
        [x + 174, 12],
        [x + 186, 35],
        [x + 175, 51],
        [x + 155, 49],
        [x + 147, 31],
      ],
      31.1,
      4,
      4,
      1.25,
    )
    disc(p, x + 168, 29, 34.42, 8.2)
  }
}
function first(p) {
  closeup(p, 288, 0)
  // A narrow band of graphite keeps the long warm expanse grounded.
  p.panel(
    I.dark,
    [
      [585, -7],
      [598, -15],
      [779, -14],
      [791, -7],
      [790, 9],
      [777, 16],
      [599, 16],
      [585, 10],
    ],
    67,
    3,
    3,
  )
  p.inset(I.tint, 594, -9, 187, 19, 33.5, 2, 2.3)
  flutes(p, 602, -5, 10, 17, 12, 10, 35.35)
  p.inset(I.dark, 591, -10, 193, 2.7, 35.25, 0.83, 1, 0, [1])
  p.inset(I.shade, 593, 8.3, 189, 2, 35.3, 0.87, 0.77)
  p.relief(
    I.base,
    [
      [25, -26],
      [151, -29],
      [175, -22],
      [176, -6],
      [48, -4],
      [28, 1],
    ],
    29,
    2.1,
    2,
    0.54,
    [],
    [-1],
  )
  p.inset(I.shade, 37, -20, 101, 8, 30.9, 2, 1.23, -4, [-1])
  p.inset(I.dark, 42, -18, 84, 3, 31.81, 1, 0.84, -2, [-1])
  p.box(I.dark, 575, 32, 212, 5, 25, 1, 1.4)
  p.bead(I.dark, 583, 0, 9, 38, 24, 1.3)
  p.bead(I.black, 779, 0, 12, 35, 24, 1.71)
  p.bead(I.dark, 810, 0, 9, 16, 20, 1.3)
  p.bead(I.steel, 780, 1, 3, 35.7, 24, 0.62)
  p.inset(I.shade, 50, 4, 110, 5, 29, 1, 1.4)
  p.inset(I.base, 42, 6, 34, 3, 29, 1, 1)
  p.dot(161, 6, 28, 4.4, I.dark)
  p.relief(
    I.steel,
    [
      [495, 92],
      [568, 75],
      [572, 84],
      [490, 104],
    ],
    31,
    2.5,
    1,
    0.6,
  )
  p.bead(I.dark, 255, -5, 13, 17, 22, 1)
  for (let k = 0; k < 5; k++) p.bead(I.steel, 253 + k * 2.5, -5, 1.61, 18.5, 22, 0.54)
}
function second(p) {
  closeup(p, 273, 2)
  p.panel(
    I.base,
    [
      [286, -48],
      [313, -61],
      [487, -60],
      [539, -49],
      [562, -25],
      [542, -29],
      [402, -36],
      [290, -32],
    ],
    56,
    2.2,
    4,
  )
  p.box(I.steel, 291, -62, 240, 8, 38, 1.6, 1.6)
  for (let i = 0; i < 18; i++) p.box(I.dark, 296 + i * 13, -66, 8, 5, 41, 0.4, 0.81)
  p.bead(I.dark, 565, -1, 9, 45, 16, 1.5, 0.93)
  p.inset(I.tint, 606, -0.5, 184, 4, 32.65, 0.71, 2)
  coin(p, 585, 23, 32, 5.81)
  coin(p, 850, 21, 32, 4.82)
  p.inset(I.dark, 584, 3.4, 252, 3.6, 32.35, 0.85, 1.01)
  signature(p, 76, -28.8, 28.1, 75)
}
export function polish(p) {
  switch (p.id) {
    case 0:
      first(p)
      break
    case 2:
      second(p)
      break
    case 4:
      p.inset(I.steel, 321, 31, 108, 10, 35, 3, 2)
      p.inset(I.shade, 338, 34, 61, 5, 36.5, 1.2, 1.8)
      coin(p, 407, 61, 35, 7.75)
      p.inset(I.dark, 357, 55, 55, 9, 35, 2.5, 2.6, -7)
      p.dot(468, 41, 35, 6.27)
      p.bead(I.steel, 589, -26, 6, 35.4, 18, 1)
      break
    case 7:
      p.inset(I.steel, 321, -111, 63, 28, 32, 3.2, 2)
      p.inset(I.black, 330, -106, 48, 17, 33.6, 3, 2)
      p.lines(I.steel, 341, -102, 6, 4.9, 1.9, 9, 35.2, -2.7)
      p.inset(I.tint, 95, -77, 128, 18, 45.3, 6, 2)
      coin(p, 45, -52, 43.4, 7.3)
      p.inset(I.black, 55, -52, 117, 7, 45.5, 2)
      coin(p, 575, 3, 41, 7.7)
      break
    case 9:
      p.relief(
        I.rubber,
        [
          [49, 7],
          [197, 6],
          [172, 25],
          [73, 57],
          [50, 51],
        ],
        26.5,
        1.8,
        7,
        0.6,
      )
      p.inset(I.dark, 61, 14, 95, 7, 28, 3, 1.3)
      coin(p, 213, 13, 23.3, 4.67)
      p.relief(
        I.tint,
        [
          [468, -8],
          [616, -10],
          [634, -1],
          [601, 10],
          [474, 17],
        ],
        24.2,
        2.7,
        4,
        0.9,
      )
      flutes(p, 489, -4, 8, 15.2, 9.4, 9, 26.4, -3)
      break
    case 14:
      p.inset(I.dark, 307, 16, 91, 5, 26, 1, 2)
      p.inset(I.steel, 442, -18, 18, 38, 25, 3, 2)
      p.bead(I.dark, 733, -16, 7, 29, 19, 1.1, 0.76)
      break
    case 16:
    case 19: {
      const x = p.id === 16 ? 343 : 289
      coin(p, x + 15, -9, 29.5, 6.65)
      p.inset(I.black, x + 36, 18, 86, 8, 28.45, 4, 1.9)
      p.inset(I.steel, x + 48, 19.4, 62, 4, 30, 2, 2.1)
      p.inset(I.shade, x + 138, 5, 16, 17, 28.6, 3, 1.5)
      p.bead(I.steel, x + 178, -18, 10, 24, 22, 1)
      p.label(x + 89, -7, 82, 21)
      break
    }
  }
}
