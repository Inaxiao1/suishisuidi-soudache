// Authored silhouettes for the enlarged game gallery. Only the static painted
// shell is cut. Movable meshes and glove registration stay in the rig frame.
import { ink as C, rect, ellipse } from './relief.mjs'
import { furniture } from './refit.mjs'

function cut(p, axis, plane, sign, regions = [0, 2], after = -Infinity) {
  for (const [key, data] of p.layers) {
    if (!regions.includes(data.region)) continue
    const { positions: v, indices } = data,
      out = [],
      tri = [],
      remap = new Map()
    const keep = (i) => {
      if (!remap.has(i)) {
        remap.set(i, out.length / 3)
        out.push(...v.slice(3 * i, 3 * i + 3))
      }
      return remap.get(i)
    }
    const distance = (i) => (v[3 * i] < after ? 1 : (v[3 * i + axis] - plane) * sign)
    for (let i = 0; i < indices.length; i += 3) {
      let a = indices[i + 2],
        u = distance(a)
      const face = []
      for (let k = 0; k < 3; k++) {
        const b = indices[i + k],
          w = distance(b)
        if (u * w < 0) {
          const t = u / (u - w)
          face.push(out.length / 3)
          for (let j = 0; j < 3; j++) out.push(v[3 * a + j] * (1 - t) + v[3 * b + j] * t)
        }
        if (w >= 0) face.push(keep(b))
        a = b
        u = w
      }
      for (let j = 2; j < face.length; j++) tri.push(face[0], face[j - 1], face[j])
    }
    if (!tri.length) p.layers.delete(key)
    else {
      data.indices = tri
      data.positions = out
    }
  }
}

function shoulder(p, end, type, high, low) {
  cut(p, 0, end, 1)
  const open = type === 'wire' || type === 'skeleton'
  const wood = type === 'wood'
  const solid = type === 'fixed' || wood
  const rear = type === 'wire' ? 10 : 19
  const upper = high + 6
  const tip = type === 'wire' ? 16 : 27
  const shell = wood ? C.bark : open ? C.dark : C.base
  const outline = !open
    ? [
        [4, upper],
        [31, high],
        [end * 0.48, high],
        [end * 0.68, upper],
        [end + 9, -17],
        [end + 12, 19],
        [end * 0.72, 28],
        [end * 0.52, 32],
        [end * 0.31, low - 17],
        [26, low],
        [3, low - 1],
      ]
    : [
        [5, upper + 6],
        [23, high],
        [end * 0.7, upper],
        [end + 9, -18],
        [end + 12, 18],
        [end * 0.65, 27],
        [42, low - 12],
        [18, low],
        [5, low - 1],
      ]
  const hole = [
    [rear + 8, upper + 16],
    [end * 0.67, upper + 15],
    [end * 0.74, 6],
    [43, low - 33],
    [rear + 8, low - 38],
  ]
  p.panel(shell, outline, open ? 24 : 42, open ? 2 : 4, 5, open ? [hole] : [])
  p.box(C.rubber, 0, upper + 2, rear, low - upper + 1, open ? 32 : 48, 5, 1.6)
  p.box(C.steel, end - 20, -16, 36, 39, 40, 5, 2)
  p.dot(end - 2, 3, 20, 5)
  if (open) {
    p.box(C.shade, 13, upper - 2, end * 0.5, 13, 32, 3, 1.4)
  } else {
    p.relief(
      wood ? C.oak : C.shade,
      [
        [23, upper + 4],
        [end * 0.67, upper + 8],
        [end * 0.76, 0],
        [end * 0.5, 11],
        [28, 24],
      ],
      21,
      2.7,
      3,
      1,
    )
    if (!solid) {
      p.box(C.tint, 29, high - 8, end * 0.54, 24, 48, 6, 2)
      p.inset(C.dark, 25, low * 0.33, 35, 10, 21, 4, 1.8)
    }
    p.dot(36, low - 26, 21, 4.5)
    p.dot(end * 0.52, upper + 14, 22, 3.7)
  }
  for (let y = upper + 9; y < low - 6; y += 7) p.box(C.black, 1, y, rear * 0.55, 2, open ? 33 : 49, 0, 0.4)
}
function can(p, x, end, cy, r, shade = C.dark) {
  p.sweep(
    shade,
    cy,
    [
      [x, r * 0.72],
      [x + 5, r * 0.94],
      [x + 12, r],
      [end - 9, r],
      [end - 5, r * 0.93],
      [end, r * 0.91],
    ],
    28,
  )
  for (const a of [x + 8, x + 14, end - 17, end - 11]) p.bead(C.shade, a, cy, 3, r + 1.3, 24, 0.54)
  p.bead(C.black, end - 2, cy, 3, r * 0.63, 20, 0.4)
}
function handle(p, x, y, span, h) {
  p.panel(
    C.dark,
    [
      [x, y + 5],
      [x + 6, y - h + 5],
      [x + 15, y - h],
      [x + span - 12, y - h],
      [x + span, y + 4],
    ],
    25,
    1.4,
    3,
    [
      [
        [x + 16, y - 3],
        [x + 22, y - h + 12],
        [x + span - 25, y - h + 12],
        [x + span - 16, y - 3],
      ],
    ],
  )
  p.box(C.steel, x + 6, y - h - 4, span - 16, 8, 31, 1.6, 1)
  for (const u of [x + 10, x + span - 9]) p.dot(u, y - 6, 12, 4.7)
}
function shroud(p, x, end, y, r, n) {
  const w = end - x
  p.box(C.shade, x, y - r + 3, w, 2 * r - 7, r * 1.41, 4, 1.8)
  const gaps = Array.from({ length: n }, (_, i) => {
    const a = (w - 24) / n
    return rect(x + 12 + (i + 0.12) * a, y - r * 0.34, a * 0.68, r * 0.63, 3, -3)
  })
  for (const sign of [1, -1]) {
    p.panel(C.tint, rect(x, y - r, w, r * 2, 5), 7, 1.2, 0, gaps, sign * (r * 0.8))
    for (const u of [x + 6, end - 6]) p.dot(u, y + 3, r * 0.8 + 3.5, 2.9)
  }
  p.box(C.black, x, y - r - 3, w, 8, 18, 2, 0.6)
  for (let i = x + 3; i < end - 6; i += 12) p.box(C.steel, i, y - r - 7, 7, 6, 22, 1, 0.6)
}
function trim(p, x, y, w, h, d, n) {
  p.box(C.dark, x, y, w, h, d, 3, 1.5)
  p.inset(C.tint, x + 4, y + 4, w - 8, h - 8, d / 2, 3, 1.5)
  for (let i = 0; i < n; i++)
    p.inset(C.black, x + 11 + (i * (w - 17)) / n, y + 7, ((w - 17) / n) * 0.58, h - 14, d / 2 + 1, 2, 1.8, -2)
}
function drum(p, x, y, r) {
  p.panel(C.rubber, ellipse(x, y, r, r, 48), 51, 2, 0)
  for (const [a, k, z] of [
    [0.92, C.steel, 26],
    [0.87, C.shade, 28],
    [0.45, C.dark, 30],
    [0.24, C.steel, 32],
  ]) {
    p.relief(k, ellipse(x, y, r * a, r * a, 40), z, 2.4, 0, 0.8)
  }
  for (let i = 0; i < 14; i++) {
    const a = (Math.PI * i) / 7
    p.dot(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, 29, 3.8)
  }
}
function revolver(p) {
  p.layers.clear()
  p.label(656, -8, 114, 27)
  p.stretch = [1, 0.94, 1]
  p.panel(
    C.steel,
    [
      [2, 361],
      [23, 281],
      [106, 131],
      [130, 15],
      [202, -50],
      [466, -68],
      [553, -57],
      [560, 70],
      [487, 136],
      [243, 148],
      [204, 184],
      [161, 307],
      [128, 374],
      [26, 385],
    ],
    101,
    7,
    13,
  )
  const grip = [
    [3, 372],
    [13, 287],
    [48, 219],
    [69, 155],
    [140, 101],
    [224, 169],
    [189, 215],
    [161, 277],
    [151, 338],
    [126, 391],
    [43, 394],
  ]
  p.panel(C.rubber, grip, 137, 8, 13)
  p.relief(
    C.oak,
    [
      [20, 353],
      [31, 271],
      [94, 176],
      [140, 137],
      [183, 166],
      [120, 361],
      [58, 378],
    ],
    68,
    6,
    8,
    2,
  )
  p.panel(C.steel, ellipse(108, 242, 16, 16, 20), 151, 1, 0)
  p.dot(108, 242, 74, 15)
  for (let i = 0; i < 14; i++) p.box(C.oak, 44 + i * 3, 340 - i * 10, 65, 5, 144, 1.4, 1.1)
  p.panel(C.dark, rect(200, 87, 242, 158, 56), 46, 4, 0, [rect(219, 102, 204, 125, 51)])
  p.panel(
    C.steel,
    [
      [290, 116],
      [316, 116],
      [299, 171],
      [327, 201],
      [302, 198],
      [282, 166],
    ],
    21,
    3,
    3,
  )
  p.box(C.dark, 132, -76, 415, 30, 97, 5, 3)
  p.box(C.black, 147, -88, 69, 17, 67, 3, 1)
  p.panel(
    C.dark,
    [
      [92, -38],
      [102, -65],
      [167, -46],
      [190, 31],
      [126, 10],
    ],
    45,
    3,
    2,
  )
  p.sweep(
    C.steel,
    -16,
    [
      [475, 57],
      [550, 62],
      [962, 50],
      [996, 48],
      [1000, 42],
    ],
    32,
  )
  p.box(C.steel, 500, -70, 488, 40, 66, 7, 3)
  p.box(C.dark, 539, 6, 455, 61, 83, 6, 4)
  p.inset(C.steel, 557, 21, 396, 18, 42, 4, 3)
  p.box(C.black, 916, -88, 50, 21, 29, 4, 2)
  p.bead(C.dark, 997, -16, 3, 30, 28, 0.8)
  p.sweep(
    C.dark,
    28,
    [
      [235, 77],
      [245, 99],
      [260, 105],
      [465, 105],
      [478, 99],
      [490, 92],
    ],
    40,
    0.9,
  )
  for (const a of [250, 269, 467]) p.bead(C.steel, a, 28, 6, 106, 40, 1)
  for (let k = -1; k <= 1; k++) {
    const b = 28 + k * 62,
      r = k ? 70 : 94
    p.inset(C.black, 308, b - 13, 133, 26, r, 9, 3)
    p.inset(C.shade, 312, b - 9, 123, 16, r + 1, 6, 2)
  }
  for (const [x, y] of [
    [174, 20],
    [193, 98],
    [510, 87],
  ])
    p.dot(x, y, 51, 10)
}
function pistols(p, id) {
  if (id === 37) return revolver(p)
  if (id === 36) {
    cut(p, 1, 66, -1)
    p.box(C.dark, 54, -76, 897, 114, 141, 11, 4)
    p.panel(
      C.rubber,
      [
        [54, 264],
        [248, 381],
        [194, 595],
        [3, 565],
      ],
      143,
      7,
      8,
    )
    p.box(C.black, 0, 558, 211, 46, 162, 9, 4)
    p.inset(C.dark, 110, 387, 71, 143, 72, 8, 4, -26)
    p.inset(C.steel, 387, -68, 420, 13, 70.5, 3, 2)
    p.lines(C.shade, 131, -63, 13, 12, 7, 81, 71, -9)
    p.box(C.black, 611, 69, 295, 55, 143, 4, 3)
    for (let i = 0; i < 5; i++) p.box(C.steel, 657 + i * 47, 111, 25, 18, 144, 2, 1)
  }
  if (id === 38) {
    p.box(C.steel, 58, -88, 885, 119, 136, 8, 3)
    p.lines(C.shade, 100, -78, 8, 16, 8, 92, 69, -5)
    p.box(C.dark, 44, 581, 250, 198, 137, 7, 4)
    p.box(C.rubber, 26, 747, 290, 45, 149, 7, 4)
    for (let k = 0; k < 4; k++) p.dot(117, 637 + 27 * k, 68, 7)
    p.inset(C.black, 306, -57, 89, 34, 69, 8, 3)
    for (let j = 0; j < 4; j++) p.box(C.black, 704 + j * 54, -93, 31, 9, 85, 3, 1)
  }
  if (id === 39) {
    p.box(C.steel, 416, 61, 484, 53, 142, 4, 3)
    p.panel(
      C.black,
      [
        [614, 110],
        [757, 92],
        [899, 278],
        [841, 319],
      ],
      99,
      5,
      6,
    )
    p.panel(
      C.bark,
      [
        [590, 108],
        [707, 95],
        [855, 287],
        [802, 314],
      ],
      105,
      5,
      6,
    )
    p.dot(677, 137, 54, 14)
    p.box(C.shade, 23, 450, 230, 140, 142, 8, 4)
    p.box(C.black, 12, 562, 255, 34, 165, 7, 3)
    p.box(C.dark, 673, -87, 279, 59, 104, 5, 4)
  }
}

// Distinct length of pull, comb, cheekpiece and negative spaces per stock.
// Central grip and the moving strip stay registered to the parent rig.
const heels = {
  40: [253, 'wood', -12, 114],
  42: [249, 'wire', -31, 113],
  44: [264, 'fixed', -27, 113],
  45: [223, 'cheek', -43, 96],
  46: [243, 'wire', -17, 132],
  47: [246, 'cheek', -39, 98],
  48: [226, 'fixed', -38, 91],
  49: [180, 'fixed', -14, 126],
  50: [232, 'fixed', -18, 108],
  51: [243, 'skeleton', -21, 91],
  52: [262, 'wire', 6, 138],
  53: [246, 'cheek', -31, 85],
  54: [240, 'wire', -14, 113],
  55: [244, 'skeleton', -24, 88],
  56: [235, 'cheek', -39, 121],
  57: [241, 'skeleton', -28, 105],
  58: [241, 'cheek', -18, 92],
  61: [240, 'fixed', -34, 126],

  64: [257, 'skeleton', -39, 119],
  65: [259, 'cheek', -46, 119],
  66: [248, 'wire', -28, 118],
  67: [248, 'wire', -33, 136],
  68: [254, 'skeleton', -24, 92],
  69: [259, 'cheek', -26, 124],

  71: [243, 'wire', -27, 141],
  73: [217, 'fixed', -26, 99],
  74: [236, 'cheek', -46, 133],
  75: [239, 'fixed', -26, 117],
  78: [214, 'fixed', -24, 122],
  79: [204, 'cheek', -39, 126],
  81: [230, 'wire', -29, 95],
  82: [193, 'cheek', -32, 100],
  83: [224, 'wood', -9, 104],
}
// Graphic rhythm of the magazine region. The joint at the top is invariant.
const bands = {
  40: [0.91, 0.6],
  41: [0.82, 0.21],
  42: [1.14, 0.27],
  43: [0.7, -0.24],
  44: [1, -0.21],
  45: [0.86, 0.1],
  46: [1.04, 0.42],
  47: [1.17, -0.29],
  48: [0.97, -0.29],
  49: [1.31, 0.13],
  50: [1.11, 0.34],
  51: [0.83, 0.11],
  52: [0.69, 0.45],
  53: [1.17, 0.12],
  54: [1.1, -0.4],
  55: [1.21, -0.32],
  56: [1.1, 0.4],
  57: [1.09, 0.47],
  58: [0.49, 0],
  59: [0.93, -0.25],
  60: [1.1, 0.15],
  61: [1.03, 0.22],
  62: [1.16, 0.45],
  63: [1.23, -0.08],
  64: [1, 0],
  65: [1.17, 0.26],
  66: [0.84, 0.25],
  67: [1.05, 0.35],
  68: [0.89, -0.06],
  69: [0.91, -0.14],
  70: [0.74, 0.12],
  71: [1.07, -0.13],
  74: [1.4, 0.03],
  75: [0.97, 0.13],
  76: [1.21, 0.21],
  77: [0.72, 0.11],
  78: [1.13, 0.06],
  79: [0.75, 0.14],
  80: [0.22, 0.05],
  81: [0.94, 0.19],
  82: [0.75, 0.1],
  83: [0.5, 0],
}
function strip(p, id) {
  if (!bands[id]) return
  const [size, skew] = bands[id]
  for (const { positions: v, region } of p.layers.values()) {
    if (region !== 1) continue
    for (let i = 0; i < v.length; i += 3) {
      const dy = Math.max(0, -v[i + 1] - 65)
      v[i] += dy * skew
      v[i + 1] -= dy * (size - 1)
    }
  }
}
function bullpup(p, id) {
  // Re-sculpt the rear receiver and clear the old carry loop. The front
  // seam stays at the same spot on the glove.
  // Positions in the buffer use Y up. Leave only the centre band,
  // including the separate moving layer behind the grip.
  cut(p, 1, -42, 1)
  cut(p, 1, 46, -1)
  const long = id === 43 || id === 59
  const high = id === 41 ? -34 : long ? -52 : -42
  p.panel(
    C.tint,
    [
      [4, high + 3],
      [56, high],
      [389, high],
      [442, -32],
      [695, -31],
      [736, 6],
      [520, 31],
      [361, 54],
      [55, 44],
      [12, 86],
    ],
    58,
    3,
    6,
  )
  p.box(C.rubber, 0, high + 2, 19, 154, 64, 5, 3)
  p.panel(
    C.base,
    [
      [9, high + 11],
      [73, high + 5],
      [170, high + 8],
      [172, 38],
      [108, 46],
      [41, 112],
      [14, 113],
    ],
    59,
    5,
    5,
  )
  p.inset(C.dark, 20, high + 15, 15, 113, 30, 4, 1.6)
  for (let i = 0; i < 6; i++) p.inset(C.shade, 43 + i * 13, -18, 7, 41 - i * 1.8, 30, 2, 1.6, -7)
  p.inset(C.shade, 179, high + 14, 201, 20, 30, 4, 2)
  for (let i = 0; i < 5; i++) p.inset(C.dark, 52 + 16 * i, -20, 9, 37, 30, 2, 2, -5)
  {
    p.panel(
      C.rubber,
      [
        [463, 29],
        [515, 35],
        [510, 86],
        [497, 158],
        [504, 168],
        [442, 165],
        [437, 150],
        [451, 106],
        [458, 64],
      ],
      48,
      5,
      6,
    )
    p.inset(C.dark, 451, 83, 41, 67, 24, 6, 2, -8)
    for (let j = 0; j < 8; j++) p.inset(C.black, 458 - j, 90 + j * 7, 30, 3.5, 26, 1, 1)
    p.dot(482, 62, 26, 4.6)
    p.inset(C.black, 577, -30, 118, 30, 34, 5, 2)
    for (let j = 0; j < 6; j++) p.inset(C.steel, 583 + j * 18, -28, 12, 25, 36, 3, 1, -4)
    p.panel(
      C.dark,
      [
        [480, 40],
        [607, 40],
        [589, 90],
        [516, 90],
      ],
      24,
      2,
      3,
      [
        [
          [495, 50],
          [592, 50],
          [581, 80],
          [514, 80],
        ],
      ],
    )
    p.panel(
      C.steel,
      [
        [544, 39],
        [554, 36],
        [549, 63],
        [541, 68],
      ],
      13,
      1,
      2,
    )
    p.box(C.shade, 637, 23, 150, 41, 64, 6, 2)
  }
  if (id === 41) {
    p.portrait(() => handle(p, 292, -40, 398, 58))
    p.panel(
      C.tint,
      [
        [522, 15],
        [622, 23],
        [598, 101],
        [560, 113],
        [563, 81],
        [574, 64],
        [520, 42],
      ],
      42,
      3,
      5,
    )
    p.box(C.rubber, 34, -47, 323, 17, 61, 4, 2)
    p.box(C.dark, 121, 18, 132, 45, 66, 5, 2)
    p.box(C.steel, 705, -69, 19, 70, 25, 3, 2)
    p.bead(C.dark, 698, -65, 34, 10, 24, 1)
    p.box(C.base, 559, -30, 196, 57, 73, 7, 3)
    for (let j = 0; j < 8; j++) p.inset(C.shade, 575 + j * 21, -19, 12, 25, 37, 3, 1.5, -4)
  }
  if (id === 43) {
    p.portrait(() => handle(p, 298, -51, 385, 44))
    p.box(C.black, 129, 31, 136, 33, 69, 4, 2)
    p.inset(C.steel, 211, -37, 107, 18, 31, 3, 1.6)
    can(p, 873, 996, 0, 30)
    shroud(p, 701, 853, -2, 35, 5)
  }
  if (id === 59) {
    shroud(p, 434, 859, -18, 34, 14)
    can(p, 879, 997, 0, 17)
    p.box(C.rubber, 0, -48, 86, 199, 69, 7, 3)
    p.inset(C.shade, 14, -29, 54, 148, 35, 6, 2.3)
    trim(p, 95, 7, 218, 46, 65, 5)
    p.box(C.shade, 99, 36, 193, 72, 63, 8, 2)
  }
  if (id === 60) {
    p.box(C.tint, 152, 29, 161, 42, 69, 4, 2)
    p.box(C.tint, 491, -38, 311, 69, 76, 7, 3)
    for (let i = 0; i < 6; i++) p.inset(C.dark, 592 + i * 33, -19, 26, 11, 38, 3, 2)
    shroud(p, 331, 798, -12, 32, 10)
    p.box(C.steel, 286, 20, 170, 45, 61, 4, 2)
    p.inset(C.black, 304, 31, 107, 17, 31, 3, 2)
  }
}
export function expand(p, id) {
  if (id < 40) return pistols(p, id)
  if (heels[id]) shoulder(p, ...heels[id])
  strip(p, id)
  if ([41, 43, 59, 60].includes(id)) bullpup(p, id)
  switch (id) {
    case 40:
      furniture(p, 557, 717, -10, 38, 27, 'wood', 1)
      p.loft(
        C.oak,
        [
          [49, -4, 72, 18],
          [95, -1, 70, 21],
          [177, 5, 43, 15],
          [244, 3, 19, 15],
        ],
        24,
      )
      break
    case 42:
      can(p, 824, 1000, 4, 19)
      furniture(p, 555, 734, -14, 43, 28, 'walnut', 7)
      break
    case 44:
      furniture(p, 564, 768, -37, 32, 32, 'rib', 18)
      handle(p, 279, -35, 241, 36)
      break
    case 45:
      shroud(p, 421, 800, -6, 35, 13)
      can(p, 817, 996, 0, 24)
      break
    case 46:
      furniture(p, 544, 807, -32, 29, 32, 'vent', 8)
      p.inset(C.dark, 369, -16, 124, 18, 26, 2, 2)
      break
    case 47:
      shroud(p, 587, 773, -3, 36, 6)
      trim(p, 292, -49, 214, 24, 36, 12)
      break
    case 48:
      p.panel(
        C.base,
        [
          [240, -41],
          [713, -41],
          [771, -18],
          [752, 18],
          [452, 25],
          [247, 6],
        ],
        54,
        3,
        3,
      )
      trim(p, 524, -16, 223, 38, 62, 7)
      p.inset(C.black, 295, -26, 163, 15, 27, 2, 1.9)
      break
    case 49:
      furniture(p, 439, 739, -22, 25, 28, 'rib', 22)
      p.panel(
        C.black,
        [
          [186, 21],
          [255, 14],
          [216, 140],
          [166, 149],
        ],
        40,
        3,
        5,
      )
      trim(p, 283, -26, 159, 36, 50, 5)
      break
    case 50:
      furniture(p, 536, 837, -34, 23, 31, 'rib', 19)
      p.box(C.steel, 270, -32, 253, 33, 62, 6, 2)
      break
    case 51:
      handle(p, 287, -35, 209, 33)
      furniture(p, 572, 771, -34, 33, 34, 'rib', 12)
      break
    case 52:
      can(p, 680, 999, 1, 27)
      furniture(p, 552, 698, -18, 32, 28, 'rib', 7)
      break
    case 53:
      shroud(p, 490, 745, -17, 29, 8)
      trim(p, 284, 3, 123, 33, 55, 4)
      break
    case 54:
      shroud(p, 516, 767, -6, 32, 9)
      can(p, 849, 993, 0, 25)
      break
    case 55:
      shroud(p, 518, 821, -8, 32, 8)
      can(p, 857, 999, 1, 21)
      break
    case 56:
      shroud(p, 577, 782, -8, 31, 7)
      trim(p, 298, -34, 172, 30, 55, 4)
      break
    case 57:
      shroud(p, 485, 862, -8, 36, 14)
      can(p, 869, 997, -2, 22)
      break
    case 58:
      p.box(C.shade, 357, -58, 385, 31, 52, 6, 2)
      p.inset(C.dark, 398, -52, 300, 15, 26, 4, 2)
      for (let k = 0; k < 16; k++) p.inset(C.steel, 416 + k * 17, -49, 9, 10, 27, 2, 1.2, -3)
      break
    case 61:
      trim(p, 499, -29, 216, 58, 55, 8)
      can(p, 918, 996, -2, 17)
      break
    case 62:
      cut(p, 0, 311, 1)
      cut(p, 1, -55, 1, [0], 641)
      cut(p, 1, 43, -1, [0], 642)
      p.panel(
        C.tint,
        [
          [7, -42],
          [187, -39],
          [281, -18],
          [339, -36],
          [351, 15],
          [292, 21],
          [244, 61],
          [117, 76],
          [38, 128],
          [8, 128],
        ],
        52,
        5,
        6,
        [
          [
            [56, -5],
            [225, -3],
            [184, 22],
            [62, 44],
          ],
        ],
      )
      p.box(C.steel, 374, -56, 401, 20, 31, 2, 1)
      p.box(C.rubber, 0, -46, 32, 181, 62, 7, 3)
      for (let i = 0; i < 8; i++) p.inset(C.black, 9, -19 + i * 17, 19, 6, 31, 1, 1)
      p.box(C.dark, 267, -33, 47, 63, 63, 4, 2)
      p.dot(284, 0, 32, 10)
      p.box(C.black, 641, -49, 170, 102, 75, 6, 2)
      p.box(C.tint, 693, 31, 60, 47, 57, 6, 3)
      for (let j = 0; j < 4; j++) p.inset(C.dark, 694 + j * 23, -22, 16, 26, 38, 3, 1)
      p.bead(C.dark, 814, 4, 110, 19, 24, 1)
      p.panel(
        C.base,
        [
          [344, -46],
          [714, -42],
          [778, 19],
          [701, 76],
          [598, 209],
          [515, 235],
          [462, 224],
          [508, 67],
          [336, 9],
        ],
        73,
        3,
        5,
      )
      p.relief(
        C.shade,
        [
          [547, 58],
          [629, 55],
          [565, 191],
          [504, 204],
        ],
        37,
        2,
        3,
      )
      for (let i = 0; i < 5; i++) p.inset(C.rubber, 554 - i * 7, 70 + i * 22, 52, 10, 39, 2, 2, -4)
      p.box(C.tint, 357, -54, 357, 62, 80, 6, 3)
      p.inset(C.dark, 409, -38, 161, 19, 39, 4, 2.1)
      p.inset(C.steel, 529, -34, 35, 11, 41, 2, 2)
      for (const x of [376, 393, 585, 635, 698]) p.dot(x, -9, 40, 5.7)
      for (const [x, y] of [
        [467, 38],
        [528, 45],
        [647, 33],
        [596, 161],
        [506, 216],
      ])
        p.dot(x, y, 37, 5.6)
      for (let x = 385; x < 753; x += 15) p.box(C.steel, x, -61, 9, 9, 34, 1, 0.6)
      break
    case 63:
      cut(p, 0, 289, 1)
      cut(p, 1, 44, -1, [0], 625)
      cut(p, 1, -64, 1, [0], 631)
      p.panel(
        C.bark,
        [
          [8, -9],
          [48, -12],
          [229, 3],
          [330, -23],
          [336, 38],
          [272, 41],
          [205, 68],
          [162, 112],
          [36, 162],
          [0, 152],
        ],
        64,
        5,
        6,
      )
      p.box(C.black, 0, -10, 16, 171, 69, 4, 2)
      p.box(C.steel, 300, -52, 493, 104, 84, 6, 2)
      p.inset(C.shade, 365, -34, 243, 37, 42, 4, 2)
      p.inset(C.steel, 374, -26, 128, 17, 44, 4, 1)
      p.box(C.steel, 305, -60, 448, 22, 39, 3, 1)
      p.box(C.rubber, 405, -86, 80, 36, 37, 5, 2)
      for (const x of [323, 418, 616, 736]) p.dot(x, 17, 42, 7)
      p.box(C.rubber, 648, -7, 165, 77, 87, 9, 3)
      furniture(p, 643, 828, -2, 84, 41, 'rib', 9)
      break
    case 64:
      can(p, 475, 857, 92, 57)
      for (let i = 0; i < 9; i++) p.bead(C.rubber, 511 + i * 36, 92, 6, 59, 24, 0.9)
      p.box(C.black, 601, 28, 223, 30, 54, 3)
      break
    case 65:
      shroud(p, 498, 833, -12, 43, 8)
      can(p, 859, 996, 0, 29)
      break
    case 66:
      can(p, 789, 991, 0, 34)
      trim(p, 564, -19, 189, 65, 73, 6)
      break
    case 67:
      furniture(p, 552, 792, -28, 38, 37, 'rib', 9)
      p.box(C.shade, 302, -63, 288, 57, 66, 8, 3)
      break
    case 68:
      shroud(p, 486, 826, -6, 43, 10)
      trim(p, 308, -12, 170, 59, 70, 6)
      break
    case 69:
      shroud(p, 528, 803, -3, 44, 6)
      trim(p, 258, -41, 149, 65, 69, 4)
      break
    case 70:
      cut(p, 0, 266, 1)
      cut(p, 1, 38, -1, [0], 572)
      cut(p, 1, -65, 1, [0], 258)
      // The original donor artwork has a box illustration below the
      // drum. Replace that layer outright so it never sticks through.
      for (const [key, layer] of p.layers) if (layer.region === 1) p.layers.delete(key)
      p.panel(
        C.bark,
        [
          [2, 37],
          [27, 23],
          [147, 30],
          [271, -3],
          [321, 18],
          [289, 68],
          [229, 80],
          [196, 123],
          [130, 144],
          [12, 173],
        ],
        59,
        6,
        9,
      )
      p.box(C.rubber, 0, 39, 14, 133, 62, 4, 2)
      p.panel(
        C.bark,
        [
          [329, 39],
          [406, 35],
          [390, 85],
          [359, 129],
          [352, 174],
          [291, 166],
          [305, 126],
          [330, 81],
        ],
        66,
        7,
        8,
      )
      p.inset(C.oak, 350, 68, 34, 79, 33, 7, 2, -40)
      p.dot(348, 108, 35, 5)
      p.panel(
        C.black,
        [
          [386, 45],
          [471, 43],
          [459, 92],
          [371, 92],
        ],
        25,
        2,
        3,
        [
          [
            [395, 52],
            [459, 52],
            [454, 83],
            [384, 83],
          ],
        ],
      )
      furniture(p, 549, 796, -17, 47, 38, 'wood', 1)
      p.box(C.dark, 266, -29, 362, 81, 62, 7, 2)
      p.box(C.rubber, 405, 31, 78, 12, 39, 2, 1)
      p.inset(C.steel, 292, -5, 191, 19, 31, 4, 2)
      p.ribbon(() => {
        p.box(C.steel, 459, 31, 72, 71, 41, 3, 2)
        drum(p, 495, 133, 71)
      })
      p.box(C.dark, 262, -53, 475, 35, 73, 4, 2)
      p.box(C.steel, 275, -63, 284, 14, 27, 3, 1.5)
      p.box(C.steel, 595, -48, 217, 29, 48, 3, 1.5)
      p.box(C.steel, 911, -56, 19, 58, 22, 2, 1)
      p.box(C.rubber, 905, -62, 33, 12, 26, 2, 1.5)
      break
    case 71:
      p.ribbon(() => p.box(C.black, 436, 61, 98, 119, 42, 5, 2))
      furniture(p, 553, 765, -17, 30, 29, 'rib', 14)
      break
    case 72:
      cut(p, 0, 510, -1)
      p.box(C.silver, 359, -22, 148, 65, 56, 5, 3)
      p.inset(C.steel, 374, -13, 111, 42, 28, 6, 2)
      p.bead(C.dark, 497, -16, 503, 14, 28, 1.4)
      p.bead(C.steel, 497, 10, 503, 13, 28, 1.4)
      p.box(C.black, 496, -32, 503, 5, 15, 1, 0.5)
      furniture(p, 499, 698, -4, 36, 23, 'wood', 1)
      break
    case 73:
      shroud(p, 502, 831, -3, 34, 10)
      p.box(C.dark, 297, -38, 302, 76, 59, 8, 3)
      p.inset(C.black, 331, -25, 133, 26, 30, 5, 2)
      p.inset(C.steel, 339, -22, 92, 19, 31, 4, 1.6)
      p.bead(C.dark, 776, 17, 149, 13, 24, 1.4)
      break
    case 74:
      shroud(p, 476, 797, -11, 38, 11)
      can(p, 861, 998, -4, 21)
      break
    case 75:
      handle(p, 345, -39, 206, 27)
      shroud(p, 506, 802, -9, 33, 9)
      trim(p, 254, -32, 177, 47, 70, 4)
      break
    case 76:
      cut(p, 1, 49, -1, [0, 2])
      shoulder(p, 162, 'wood', -6, 110)
      furniture(p, 422, 628, -15, 25, 27, 'wood', 1)
      p.loft(
        C.bark,
        [
          [13, -17, 85, 24],
          [122, -8, 58, 24],
          [178, 11, 47, 19],
          [276, 9, 28, 21],
        ],
        32,
      )
      break
    case 77:
      can(p, 587, 999, -6, 26)
      furniture(p, 456, 620, -17, 25, 27, 'rib', 7)
      break
    case 78:
      furniture(p, 492, 774, -27, 24, 28, 'vent', 7)
      trim(p, 274, -29, 178, 33, 53, 4)
      break
    case 79:
      furniture(p, 445, 700, -26, 31, 30, 'rib', 18)
      p.box(C.oak, 228, 62, 69, 74, 46, 5)
      break
    case 80:
      p.bead(C.dark, 506, 10, 461, 11, 24)
      furniture(p, 441, 686, -17, 28, 26, 'wood', 1)
      p.panel(C.steel, rect(190, 32, 199, 70, 26), 14, 1.1, 0, [rect(201, 41, 177, 52, 21)])
      break
    case 81:
      shroud(p, 503, 769, -5, 32, 11)
      can(p, 865, 998, 0, 19)
      break
    case 82:
      trim(p, 398, -21, 237, 52, 56, 10)
      p.box(C.shade, 23, -47, 137, 29, 48, 5, 2)
      break
    case 83:
      furniture(p, 428, 696, -23, 32, 26, 'wood', 2)
      p.box(C.oak, 191, 29, 97, 64, 44, 9, 3)
      break
    case 84:
      shoulder(p, 198, 'wood', -13, 107)
      can(p, 837, 996, -19, 19)
      furniture(p, 428, 691, -16, 31, 23, 'wood', 1)
      break
  }
}
