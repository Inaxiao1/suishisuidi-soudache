// Local-space lofts for the collectible designs. Each row is
// a station along the artwork with its upper and lower silhouette. Sloped
// facets catch the room's reflections as the display turns.
import * as T from 'three'
import { mesh, project } from './render.js'

const profiles = [
  [
    [-58, 16, -14],
    [-77, 18, -19],
    [-115, 18, -21],
    [-183, 18, -22],
    [-205, 17, -22],
    [-218, 15, -15],
    [-258, 10, 9.6],
  ],
  [
    [-57, 13, -15],
    [-85, 16, -18],
    [-125, 17, -16],
    [-151, 18, -13],
    [-177, 21, -9],
    [-204, 26, -2],
    [-223, 30, 6],
    [-243, 34, 16],
    [-258, 37, 26],
    [-271, 39, 38.6],
  ],
  [
    [-58, 16, -13],
    [-76, 20, -16],
    [-90, 20, -23],
    [-119, 23, -25],
    [-147, 29, -28],
    [-188, 32, -30],
    [-207, 32, -30],
    [-225, 13, -29],
    [-230, 7, -26],
    [-234, 2, 1.6],
  ],
  [
    [-55, 14, -17],
    [-75, 19, -19],
    [-97, 20, -18],
    [-123, 18, -20],
    [-141, 13, -24],
    [-160, 6, -31],
    [-177, -4, -40],
    [-189, -16, -50],
    [-199, -31, -63],
    [-205, -45, -78],
    [-209, -63, -91],
    [-211, -80, -104],
    [-212, -111, -111.4],
  ],
  [
    [-58, 14, -13],
    [-90, 18, -21],
    [-191, 18, -20],
    [-215, 14, -16],
    [-233, 8, -8],
    [-257, 3, 2.7],
  ],
  [
    [-58, 14, -14],
    [-90, 14, -18],
    [-123, 6, -28],
    [-153, -9, -46],
    [-193, -17, -77],
    [-221, -24, -86],
    [-249, -34, -83],
    [-278, -49, -72],
    [-291, -60, -60.4],
  ],
  [
    [-61, 12, -12],
    [-111, 12, -11],
    [-157, 12, -10],
    [-186, 15, -11],
    [-201, 14, -10],
    [-206, 10, 9.6],
  ],
  [
    [-61, 14, -14],
    [-93, 16, -18],
    [-203, 16, -18],
    [-217, 15, -17],
    [-243, 12, 11.5],
  ],
]
const paints = [0xe96c37, 0x3ac4c3, 0xec9928, 0x9a80df, 0x855134, 0xb9914a, 0x97ac8b, 0x677887]
const faces = [0x4a5057, 0x93b9cb, 0x796d5d, 0x454261, 0x333941, 0x929599, 0x4f5a50, 0x4e5966]

function skin(template, color, metalness, roughness) {
  const paint = template.clone()
  paint.color.setHex(color)
  paint.metalness = metalness
  paint.roughness = roughness
  return paint
}

function surface({ side, m }, index, field, ice) {
  const contours = profiles[index]
  const bands = [
    [0, 0],
    [0.045, 0.81],
    [0.13, 1],
    [0.55, 1],
    [0.93, 0.23],
    [1, 0],
  ]
  const layers = [m.chrome, ice, field, index === 1 ? m.chrome : m.steel, ice]
  const edge = contours.map(([z, top, bottom], k) => {
    const depth = k === contours.length - 1 ? 0.06 : 3.8
    return bands.map(([v, x]) => [x * depth, top + (bottom - top) * v, z])
  })
  for (let i = 0; i < layers.length; i++) {
    const points = []
    for (let n = 1; n < edge.length; n++) {
      const a = edge[n - 1],
        b = edge[n]
      for (const sign of [-1, 1]) {
        const patch = [a[i], a[i + 1], b[i + 1], b[i + 1], b[i], a[i]]
        if (sign < 0) patch.reverse()
        for (const [x, y, z] of patch) points.push(sign * x * 0.001, y * 0.001, z * 0.001)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.setAttribute('uv', new T.BufferAttribute(new Float32Array((points.length / 3) * 2), 2))
    g.computeVertexNormals()
    project(g, 0.087)
    mesh(side, g, layers[i])
  }
}

export function meleeArt(a, index) {
  const { facet, plate, stud, ring, path, m, disc, hatch } = a
  const accent = skin(m.steel, paints[index], 0.27, 0.34)
  const field = skin(m.steel, faces[index], 0.47, 0.35)
  const ice = skin(m.chrome, 0xe0e7eb, 0.62, 0.24)
  const dark = skin(
    m.band,
    [0x373e43, 0x194750, 0x5b5041, 0x302941, 0x493023, 0x43362c, 0x293e37, 0x232632][index],
    0.08,
    0.72,
  )
  surface(a, index, field, ice)
  const rim = index === 2 ? m.bronze : m.slate
  const outline = [
    [-69, 17],
    [-48, 18],
    [-32, 15],
    [31, 15],
    [60, 19],
    [73, 14],
    [76, -13],
    [64, -20],
    [44, -18],
    [27, -14],
    [-26, -15],
    [-48, -13],
    [-59, -18],
    [-69, -15],
  ]
  facet(outline, 14, rim, 0, 1.15)
  plate(7.8, outline, accent, 0.24, 0.8)
  const shell = [
    [-57, 14],
    [-42, 16],
    [-27, 13],
    [30, 13],
    [58, 17],
    [69, 12],
    [70, -11],
    [59, -16],
    [45, -15],
    [25, -12],
    [-33, -12],
    [-49, -10],
    [-57, -12],
  ]
  plate(10.1, shell, m.black, 1.6, 3.9)
  plate(13, shell, dark, 0.92, 1.24)
  // Inlaid textile panels with recessed stitching, a contrasting seam and
  // small nested metal medallions. No emissive surfaces or floating labels.
  path(
    14.5,
    [
      [-48, 10],
      [-27, 9],
      [27, 9],
      [48, 12],
    ],
    0.6,
    rim,
  )
  for (let j = 0; j < 13; j++) {
    const z = -34 + j * 5.7
    path(
      14.5,
      [
        [z, -8],
        [z + 3, -8],
      ],
      0.39,
      index === 1 ? ice : m.stitch,
    )
    const lean = index === 0 ? 6 : index === 1 ? (j % 2 ? 3 : -3) : index === 2 ? -6 : 0
    path(
      14.4,
      [
        [z, -5],
        [z + lean, 6],
      ],
      index === 3 ? 1.45 : 0.97,
      index === 1 ? field : m.rubber,
    )
  }
  for (const z of [-45, 48]) {
    disc(z, 1, 14.8, 5.4, 1.1, m.inner, 24)
    ring(z, 1, 15.6, 4.25, 0.73, accent)
    stud(z, 1, 15.6, 3.48)
  }
  facet(
    [
      [-72, 18],
      [-66, 21],
      [-59, 20],
      [-57, 11],
      [-56, -12],
      [-52, -24],
      [-60, -27],
      [-69, -21],
    ],
    23,
    m.dark,
    0,
    1.3,
  )
  plate(
    13,
    [
      [-68, 16],
      [-64, 18],
      [-61, 14],
      [-60, -12],
      [-58, -22],
      [-64, -20],
    ],
    accent,
    0.42,
  )
  for (const z of [-79, -84, -89])
    path(
      4.04,
      [
        [z, 11],
        [z - 3, 5],
      ],
      0.52,
      ice,
    )
  if (index < 4) {
    // Polished guard shoulder and recessed lock pin, visible on both faces.
    path(
      13.55,
      [
        [-67, 15],
        [-64, 17],
        [-62, 14],
        [-61, -11],
        [-59, -20],
      ],
      0.45,
      ice,
    )
    disc(-64, -5, 13.6, 2.4, 0.54, m.inner, 20)
    stud(-64, -5, 14, 1.73)
    const land = profiles[index].slice(2, -2)
    for (const [t, width, color] of [
      [0.21, 1.05, m.inner],
      [0.248, 0.32, ice],
    ])
      path(
        3.88,
        land.map(([z, y, b]) => [z, y + (b - y) * t]),
        width,
        color,
      )
  }
  if (index === 4) {
    // Dark recessed fuller, stacked leather grip and oval guard.
    facet(
      [
        [-67, 32],
        [-61, 31],
        [-56, 12],
        [-56, -15],
        [-60, -33],
        [-67, -34],
      ],
      26,
      m.slate,
      0,
      1,
    )
    path(
      4,
      [
        [-96, 7],
        [-177, 7],
        [-193, 5],
      ],
      2.1,
      m.inner,
    )
    path(
      4.1,
      [
        [-97, 4],
        [-174, 4],
        [-189, 3],
      ],
      0.48,
      m.steel,
    )
    for (let i = 0; i < 8; i++)
      facet(
        [
          [-52 + i * 15, 15],
          [-49 + i * 15, 16],
          [-49 + i * 15, -16],
          [-52 + i * 15, -16],
        ],
        28,
        dark,
        0,
        0.7,
      )
    facet(
      [
        [65, 17],
        [80, 18],
        [80, -18],
        [65, -17],
      ],
      29,
      m.black,
    )
  } else if (index === 5) {
    for (const t of [0.15, 0.26])
      path(
        4,
        profiles[index].slice(1, -2).map(([z, y, b]) => [z, y + (b - y) * t]),
        0.74,
        m.slate,
      )
    facet(
      [
        [50, 17],
        [79, 23],
        [78, -21],
        [56, -16],
      ],
      26,
      dark,
    )
    ring(77, -1, 0, 8, 2.4, m.bronze)
    plate(
      4,
      [
        [-85, 11],
        [-110, 8],
        [-137, 0],
        [-110, 2],
        [-85, 6],
      ],
      m.slate,
    )
  } else if (index === 6) {
    const head = [
      [-164, 61],
      [-211, 67],
      [-223, 18],
      [-240, -37],
      [-265, -100],
      [-211, -86],
      [-178, -61],
      [-154, -33],
      [-162, 8],
    ]
    facet(head, 16, m.slate, 0, 1.3, [
      [
        [-188, -13],
        [-203, -32],
        [-215, -59],
        [-180, -38],
      ],
    ])
    plate(
      8.4,
      [
        [-258, -91],
        [-210, -81],
        [-181, -58],
        [-156, -32],
        [-164, -50],
        [-199, -84],
        [-265, -100],
      ],
      ice,
    )
    facet(
      [
        [-204, 23],
        [-167, 23],
        [-152, 6],
        [-158, -12],
        [-206, -10],
      ],
      25,
      dark,
    )
    stud(-178, 6, 13, 6)
    for (let k = 0; k < 6; k++)
      path(
        4,
        [
          [-93 - k * 10, 9],
          [-99 - k * 10, -9],
        ],
        1.5,
        m.black,
      )
  } else if (index === 7) {
    plate(
      4,
      [
        [-86, 11],
        [-210, 11],
        [-234, 10],
        [-218, 5],
        [-94, 6],
      ],
      m.slate,
    )
    path(
      4.2,
      [
        [-216, -14],
        [-215, 13],
      ],
      0.72,
      ice,
    )
    for (let k = 0; k < 6; k++) {
      const z = -52 + k * 18
      path(
        14,
        [
          [z, 12],
          [z + 14, -12],
        ],
        1.12,
        m.black,
      )
      path(
        14,
        [
          [z, -12],
          [z + 14, 12],
        ],
        1.12,
        m.slate,
      )
    }
    facet(
      [
        [-67, 21],
        [-61, 22],
        [-60, -22],
        [-68, -23],
      ],
      28,
      m.steel,
    )
  } else if (index === 0) {
    plate(
      3.94,
      [
        [-97, 11],
        [-196, 11],
        [-215, 7],
        [-111, 5],
      ],
      m.inner,
      0.18,
      0.45,
    )
    path(
      4.36,
      [
        [-102, 9],
        [-171, 9],
        [-191, 8],
      ],
      0.54,
      accent,
    )
    for (const z of [-97, -105, -113])
      plate(
        4,
        [
          [z, 1],
          [z - 4, 1],
          [z - 8, -4],
          [z - 4, -4],
        ],
        accent,
        0.09,
        0.28,
      )
    hatch(63, 0, 14.6, 3, 2.2, 12, m.slate, 0.09, 1)
  } else if (index === 1) {
    for (let j = 0; j < 3; j++) {
      const wave = profiles[index]
        .slice(2, -1)
        .map(([z, y, b], n) => [z, y + (b - y) * (0.21 + 0.12 * j + 0.04 * Math.sin(1.4 * n + j))])
      path(4, wave, 0.65, [accent, m.inner, ice][j])
    }
    plate(
      4,
      [
        [-91, 6],
        [-102, 13],
        [-117, 6],
        [-102, 0],
      ],
      dark,
      0.12,
      0.35,
    )
    path(
      4.39,
      [
        [-95, 6],
        [-103, 10],
        [-110, 6],
        [-103, 3],
        [-95, 6],
      ],
      0.62,
      accent,
    )
    ring(80, 0, 0, 12, 4.4, field)
    ring(80, 0, 3.9, 12, 0.72, accent)
  } else if (index === 2) {
    plate(
      4,
      [
        [-106, 14],
        [-186, 22],
        [-212, 21],
        [-206, 9],
        [-126, 7],
      ],
      m.inner,
      0.18,
      0.43,
    )
    for (let j = 0; j < 7; j++) {
      const z = -130 - j * 10
      plate(
        4.4,
        [
          [z, 10],
          [z - 5, 10],
          [z - 9, 13 + j],
          [z - 4, 13 + j],
        ],
        j < 3 ? accent : rim,
        0.1,
        0.27,
      )
    }
    path(
      4,
      [
        [-104, 0],
        [-193, -4],
        [-216, 0],
      ],
      0.86,
      ice,
    )
    facet(
      [
        [60, 17],
        [83, 12],
        [89, 5],
        [88, -14],
        [69, -22],
        [56, -17],
      ],
      17,
      m.slate,
    )
    stud(78, 0, 10, 6)
  } else {
    const curve = profiles[index].slice(2, -1)
    for (const t of [0.23, 0.38, 0.48])
      path(
        4,
        curve.map(([z, y, b]) => [z, y + (b - y) * t]),
        t === 0.38 ? 1.25 : 0.43,
        t === 0.38 ? accent : ice,
      )
    ring(90, -3, 0, 21, 6.4, m.dark)
    ring(90, -3, 0, 16, 2, ice)
    ring(90, -3, 5.85, 21, 1, accent)
    ring(90, -3, 5.85, 23, 0.8, m.chrome, 0.18, 2.3)
  }
}
