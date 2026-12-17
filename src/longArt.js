// Visual language for the fictional 随时随地搜打撤 collection.
// Coordinates are local illustration units. The central figure's animated
// contact patches and the eye frame are inherited from the common pose.
import * as T from 'three'
import { ornaments } from './collectionArt.js'
import { outline } from './artOutline.js'
import { PI, box, cyl, mesh, project, group } from './render.js'

// Each row pairs a hand-drawn outline with a relief and a signature repeating
// motif. No shape, palette, or material affects gameplay.
const looks = {
  rifle: [
    ['delta', 405, 647, 460, 'line', 5, 'crown'],
    ['bridge', 382, 551, 519, 'scale', 7, 'arc'],
    ['veil', 438, 621, 418, 'facet', 4, 'plain'],
    ['loop', 374, 712, 548, 'lattice', 8, 'spine'],
  ],
  smg: [
    ['paper', 315, 402, 389, 'scale', 3, 'plain'],
    ['sail', 332, 448, 350, 'lattice', 3, 'arc'],
    ['fin', 274, 489, 388, 'facet', 3, 'plain'],
    ['bridge', 325, 372, 361, 'line', 2, 'crown'],
  ],
  sniper: [
    ['veil', 448, 899, 609, 'line', 11, 'arc'],
    ['loop', 483, 814, 565, 'lattice', 10, 'spine'],
    ['delta', 427, 949, 612, 'facet', 7, 'crest'],
    ['bridge', 463, 896, 741, 'scale', 11, 'arc'],
  ],
  marksman: [
    ['sail', 446, 768, 560, 'facet', 7, 'spine'],
    ['delta', 427, 695, 610, 'line', 10, 'arc'],
    ['fin', 405, 830, 522, 'scale', 7, 'crest'],
    ['veil', 407, 735, 628, 'lattice', 13, 'crown'],
  ],
  shotgun: [
    ['fin', 439, 716, 515, 'scale', 6, 'plain'],
    ['paper', 319, 578, 425, 'line', 5, 'plain'],
    ['sail', 419, 657, 596, 'facet', 7, 'crown'],
    ['veil', 454, 790, 483, 'lattice', 6, 'plain'],
  ],
  lmg: [
    ['bridge', 432, 745, 653, 'lattice', 13, 'crown'],
    ['sail', 426, 672, 533, 'scale', 8, 'crest'],
    ['loop', 407, 776, 714, 'line', 15, 'arc'],
    ['delta', 447, 687, 636, 'facet', 8, 'spine'],
  ],
}
export function artwork(style = {}) {
  const family = Object.hasOwn(looks, style?.family) ? style.family : 'rifle'
  const index = Number.isInteger(style?.index) && style.index >= 0 && style.index < 4 ? style.index : 0
  const [wing, tail, nose, span, motif, repeat, crown] = looks[family][index]
  return { family, index, wing, tail, nose, span, motif, repeat, crown }
}

function palette(model, m, art) {
  const root = group(model)
  root.scale.setScalar(0.001)
  const rect = (x, y, z, w, h, d, mat, r = 0) => box(root, x, y, z, w, h, d, mat, r)
  const ring = (z, r, d, mat, top = r, y = 2) => cyl(root, 0, y, z, r, d, mat, 'z', 24, top)
  function panel(x, width, path, mat, bevel = 1, holes = []) {
    const points = (arr) => arr.map(([z, y]) => new T.Vector2(-z, y))
    const face = new T.Shape(points(path))
    face.holes = holes.map((h) => new T.Path(points(h)))
    const geo = new T.ExtrudeGeometry(face, {
      depth: width,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 2,
      steps: 1,
    })
    geo.rotateY(PI / 2)
    if (mat.userData.tile) project(geo, mat.userData.tile * 1000)
    return mesh(root, geo, mat, x - width / 2, 0, 0)
  }
  function stud(x, y, z, r = 4) {
    const d = Math.sign(x)
    cyl(root, x, y, z, r, 2, m.inner, 'x', 12)
    cyl(root, x + d * 1.3, y, z, r * 0.73, 1.5, m.steel, 'x', 12)
    cyl(root, x + d * 2.2, y, z, r * 0.46, 0.55, m.black, 'x', 6)
  }
  // Keep world-projected grain aligned when the art is reduced to stage space.
  function finishUV() {
    root.traverse((o) => {
      if (!o.isMesh || !o.material.userData.tile || o.geometry.type === 'ExtrudeGeometry') return
      const uv = o.geometry.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.001, uv.getY(i) * 0.001)
    })
  }
  const bright = [m.steel, m.bronze, m.ochre, m.chrome][art.index]
  const accent = [m.ochre, m.ochre, m.enamel, m.bronze][art.index]
  const color =
    art.family === 'shotgun'
      ? [m.tan, m.bronze, m.oxide, m.sand][art.index]
      : [m.slate, m.tan, m.dark, m.oxide][art.index]
  return { root, rect, ring, panel, stud, bright, accent, color, finishUV }
}

function drawWing(m, a, p) {
  const { tail: t, wing: w, index } = a
  const { rect, panel, ring, stud, bright, accent, color } = p
  const { black, dark, slate, inner, steel, rubber, oxide } = m
  const low = { delta: 107, bridge: 97, fin: 109, loop: 115, veil: 112, sail: 101, paper: 72 }[w]
  const end = t - 22,
    base = w === 'paper' ? 153 : w === 'fin' ? 132 : w === 'veil' ? 144 : 178
  const span = end - base
  const at = (f) => base + span * f
  // Offset insets, fractured edges and negative space soften the old
  // uninterrupted block. The silhouette reads from either side of the actor.
  let outline,
    holes = []
  if (w === 'delta') {
    outline = [
      [base, 19],
      [at(0.18), 31],
      [at(0.92), 31],
      [end, 20],
      [end, -low + 3],
      [end - 14, -low],
      [at(0.52), -70],
      [at(0.38), -50],
      [at(0.13), -42],
      [base, -24],
    ]
    holes = [
      [
        [at(0.46), -26],
        [end - 17, -30],
        [end - 17, -low + 25],
        [at(0.58), -60],
      ],
    ]
  } else if (w === 'bridge') {
    outline = [
      [base, 16],
      [at(0.14), 30],
      [end - 14, 28],
      [end, 14],
      [end, -low + 7],
      [end - 21, -low],
      [at(0.08), -43],
      [base, -25],
    ]
    holes = [
      [
        [at(0.25), -19],
        [end - 24, -21],
        [end - 24, -low + 25],
        [at(0.25), -40],
      ],
    ]
  } else if (w === 'paper') {
    outline = [
      [base, 15],
      [base + 16, 19],
      [end, 18],
      [end, -low],
      [end - 21, -low + 9],
      [end - 32, -12],
      [base + 5, -13],
      [base, -6],
    ]
  } else if (w === 'loop') {
    outline = [
      [base, 26],
      [end - 27, 30],
      [end, 11],
      [end, -low],
      [end - 24, -low + 6],
      [at(0.51), -65],
      [at(0.08), -62],
      [base, -45],
    ]
    holes = [
      [
        [at(0.17), -12],
        [at(0.75), -12],
        [at(0.75), -45],
        [at(0.41), -47],
        [at(0.17), -43],
      ],
      [
        [at(0.83), -17],
        [end - 9, -17],
        [end - 9, -low + 28],
        [at(0.83), -75],
      ],
    ]
  } else if (w === 'veil') {
    outline = [
      [base, 14],
      [at(0.22), 36],
      [end - 17, 36],
      [end, 20],
      [end, -low],
      [end - 17, -low],
      [at(0.6), -70],
      [at(0.39), -48],
      [at(0.19), -38],
      [base, -23],
    ]
  } else if (w === 'fin') {
    outline = [
      [base, 24],
      [at(0.2), 31],
      [at(0.4), 22],
      [end - 18, 22],
      [end, 14],
      [end, -low + 4],
      [end - 14, -low + 2],
      [at(0.42), -64],
      [at(0.14), -49],
      [base, -25],
    ]
  } else {
    outline = [
      [base, 27],
      [at(0.24), 27],
      [at(0.3), 19],
      [end - 22, 20],
      [end, 10],
      [end, -low],
      [end - 24, -low + 14],
      [at(0.53), -24],
      [at(0.16), -26],
      [base, -15],
    ]
  }
  if (base > 143) {
    ring(166, 21, 83, black)
    ring(139, 29, 19, slate)
    ring(153, 26, 7, bright)
    ring(159, 24, 4, inner)
    for (let i = 0; i < 10; i++) ring(164 + i * 2, 22, 1.1, oxide)
  }
  panel(0, w === 'paper' ? 24 : 40, outline, w === 'paper' ? black : dark, 2.4, holes)
  const top = w === 'paper' ? 18 : w === 'fin' || w === 'sail' ? 21 : 30
  const thickness = w === 'paper' ? 30 : 47
  // Flexible dark border with a ribbon of inlaid ceramic at the silhouette.
  const border = [
    [end - 2, top - 17],
    [end + 7, top - 18],
    [end + 10, -low + 6],
    [end - 3, -low + 3],
  ]
  panel(0, thickness, border, bright, 1.3)
  panel(
    0,
    thickness + 3,
    [
      [end + 5, top - 15],
      [t - 8, top - 20],
      [t, top - 28],
      [t - 2, -low + 13],
      [t - 8, -low + 3],
      [end + 5, -low + 4],
    ],
    rubber,
    2,
  )
  for (let j = 0; j < 10; j++)
    rect(0, top - 32 - (j * (top + low - 46)) / 10, t - 1 - j * 0.2, thickness * 0.87, 2.1, 3.2, black)
  if (w !== 'paper') {
    const up = w === 'sail' || w === 'fin' ? 21 : w === 'veil' ? 37 : 32
    const forward = at(w === 'fin' ? 0.45 : w === 'sail' ? 0.34 : 0.15)
    panel(
      0,
      53,
      [
        [forward - 9, up - 9],
        [forward, up + 1],
        [end - 13, up + 1],
        [end + 1, up - 12],
        [end - 5, up - 19],
        [forward + 8, up - 22],
      ],
      black,
      2.5,
    )
    panel(
      0,
      47,
      [
        [forward, up + 1],
        [forward + 8, up + 5],
        [end - 17, up + 5],
        [end - 8, up + 1],
      ],
      oxide,
      1.5,
    )
  }
  for (const side of [-1, 1]) {
    if (w === 'paper') {
      rect(side * 13, 2, at(0.46), 3, 13, span * 0.78, color, 1.1)
      rect(side * 15, 4, at(0.44), 2, 2, span * 0.62, accent)
      stud(side * 15, 2, end - 23, 4)
      continue
    }
    const right = end - 10,
      left = at(0.11)
    const tag = [
      [left + 10, 12],
      [right, 10],
      [right - 6, -6],
      [left + 15, -8],
      [left, -2],
      [left, 5],
    ]
    panel(side * 22, 4, tag, black, 1)
    panel(
      side * 24,
      2,
      [
        [left + 12, 9],
        [right - 7, 7],
        [right - 13, -2],
        [left + 16, -4],
      ],
      color,
      1,
    )
    rect(side * 25, 1, at(0.61), 1.6, 2.2, span * 0.43, bright)
    for (let i = 0; i < index + 2; i++)
      rect(side * 26, 1, at(0.25) + i * 6, 1.5, 8, 2.5, i === 0 ? accent : steel).rotation.x = 0.37
    stud(side * 24, 1, at(0.14), 4)
    stud(side * 24, -4, end - 11, 4.2)
    if (w === 'delta' || w === 'bridge' || w === 'loop') {
      const triangle =
        w === 'delta'
          ? [
              [base + 11, -10],
              [at(0.42), -15],
              [at(0.52), -55],
              [at(0.37), -42],
              [base + 11, -33],
            ]
          : null
      if (triangle) panel(side * 21, 3, triangle, oxide, 1)
      const y = w === 'loop' ? -55 : -35
      for (let j = 0; j < 4; j++) rect(side * 23, y - j * 5.8, end - 8, 2, 2.3, 10, steel)
      stud(side * 21, -18, at(0.12), 5)
    } else if (w === 'veil' || w === 'fin') {
      panel(
        side * 21,
        3,
        [
          [at(0.28), -14],
          [end - 7, -13],
          [end - 8, -low + 14],
          [at(0.65), -55],
          [at(0.31), -35],
        ],
        black,
        1,
      )
      panel(
        side * 23,
        2,
        [
          [at(0.36), -18],
          [end - 11, -17],
          [end - 11, -low + 24],
          [at(0.67), -49],
          [at(0.42), -34],
        ],
        color,
        1,
      )
      for (let j = 0; j < 5; j++)
        rect(side * 25, -31 - j * 1.7, end - 22 - j * 5, 2, 18 - j * 2.2, 2.7, inner).rotation.x = -0.33
      stud(side * 24, -low + 30, end - 17, 4.5)
    } else {
      panel(
        side * 21,
        3,
        [
          [at(0.58), -8],
          [end - 9, -9],
          [end - 9, -low + 27],
          [at(0.78), -43],
        ],
        color,
        1.6,
      )
      stud(side * 24, -26, end - 19, 5.5)
    }
  }
}

function drawNose(m, a, p) {
  const { family, index, nose: end, span: reach, motif, repeat } = a
  const { panel, ring, rect, color, stud, bright, accent } = p
  const { dark, inner, black, slate, chrome, steel, bronze } = m
  const large = family === 'lmg'
  const elegant = family === 'sniper' || family === 'marksman'
  const wave = family === 'shotgun'
  const compact = family === 'smg'
  const edge = large ? 45 : wave ? 35 : elegant ? 31 : 36
  const top = large ? 51 : compact ? 35 : 45
  const bottom = large ? -60 : wave ? -55 : elegant ? -23 : -32
  const at = (f) => -(317 + (reach - 317) * f)
  const bevel = Math.min(23, (reach - 317) * 0.24)
  const tip = -reach
  ring(-(reach + end) / 2, elegant ? 14 : compact ? 25 : 18, end - reach + 30, black)
  const profile = [
    [-314, 23],
    [-329, top - 4],
    [tip + bevel, top - 5],
    [tip, top - 16],
    [tip, bottom + 16],
    [tip + bevel, bottom],
    [-341, bottom],
    [-314, -21],
  ]
  panel(0, edge * 2 - 8, profile, large ? slate : dark, 2)
  const nearBase = large ? -47 : wave ? -42 : elegant ? -12 : -21
  const sideHeight = top - 12 - nearBase
  const row = nearBase + sideHeight * 0.48
  for (const k of [-1, 1]) {
    const shield = [
      [at(0.04), top - 14],
      [at(0.1), top - 9],
      [tip + bevel, top - 10],
      [tip + 8, top - 18],
      [tip + 11, nearBase + 5],
      [at(0.18), nearBase],
      [at(0.06), nearBase + 6],
    ]
    panel(k * (edge - 3), 6, shield, color, 1.1)
    const cell = (reach - 339) / repeat
    for (let j = 0; j < repeat; j++) {
      const z = -328 - (j + 0.5) * cell,
        x = k * (edge + 1)
      const w = Math.max(3, cell * 0.67)
      if (motif === 'scale') {
        const h = (0.33 + 0.35 * Math.sin((PI * (j + 0.5)) / repeat)) * sideHeight
        rect(x, row, z, 5, h, w, m.black, 1.1).rotation.x = -0.2
        rect(x + k * 2.6, row, z - 1, 1, h * 0.75, w * 0.48, bright, 0).rotation.x = -0.2
      } else if (motif === 'line') {
        rect(x, row, z, 3, sideHeight * 0.51, w, inner, 1.1)
        rect(x + k * 1.4, row, z, 2, sideHeight * 0.32, w * 0.75, j === 0 ? accent : oxide(m, index), 0.8)
      } else if (motif === 'facet') {
        const h = sideHeight * 0.35
        const path = [
          [z + w * 0.62, row + h],
          [z - w * 0.17, row + h - 0.2],
          [z - w * 0.56, row - h],
          [z + w * 0.23, row - h],
        ]
        panel(x, 4, path, j % 2 === 0 ? black : bright, 0.7)
        rect(x + k * 2.25, row, z, 1.4, h * 1.6, 2.3, j === 0 ? accent : steel).rotation.x = -Math.atan(
          (w * 0.37) / (2 * h),
        )
      } else {
        for (const i of [-1, 1]) {
          const mark = rect(x, row + i * sideHeight * 0.13, z, 4, sideHeight * 0.21, w, inner, 1)
          mark.rotation.x = 0.08
        }
      }
    }
    if (!compact) {
      rect(k * edge, top - 13, at(0.54), 4, 2.6, (reach - 317) * 0.7, bright, 0.52)
      stud(k * (edge + 1), top - 15, at(0.1), 3.4)
      stud(k * (edge + 1), top - 15, tip + bevel, 3.4)
    }
  }
  if (large) {
    panel(
      0,
      69,
      [
        [-341, -37],
        [tip + 46, -46],
        [tip + 62, -78],
        [-394, -89],
        [-352, -69],
      ],
      black,
      3,
    )
    for (let i = 0; i < 9; i++) rect(0, -72, -402 - (i * (reach - 468)) / 9, 75, 19, 7, slate, 1.2)
  } else if (wave) {
    ring(-(end + 329) / 2, 17, end - 329 - 12, m.oxide, 17, -23)
    ring(-end + 13, 19, 11, black, 19, -23)
    ring(-end + 6, 14, 4, m.chrome, 13, -23)
    rect(0, -12, -end + 26, 29, 57, 12, inner, 3.5)
    for (let j = 0; j < 9; j++)
      rect(0, -48, -335 - ((reach - 353) * (j + 0.5)) / 9, 49, 16, 6.1, m.bronze, 1.4)
  }
  const shaft = end - reach
  const base = tip - 6
  const last = compact ? 29 : large ? 27 : elegant ? 19 : 23
  ring(base, edge - 2, 12, black, edge - 3)
  ring(base - 5, edge - 3, 4, bright)
  if (shaft > 40) {
    const count = index === 2 ? 6 : 3
    for (let i = 0; i < count; i++) ring(base - 14 - i * 3.5, last, 1.8, i === 1 ? accent : slate)
  }
  if (index === 0) {
    const n = shaft * (elegant ? 0.21 : 0.39)
    ring(-end + n / 2, last + 2, n, slate)
    ring(-end + n + 5, last, 10, steel)
    ring(-end + 2, last + 4, 5, black)
    ring(-end + 10, last + 3.4, 2, bright)
    if (elegant) for (let j = 0; j < 6; j++) ring(-end + n + 23 + j * 4, 17, 2, dark)
  } else if (index === 1) {
    const n = shaft * (compact ? 0.84 : 0.65)
    ring(-end + n / 2, last + 5, n, color)
    for (let i = 0; i < 6; i++) ring(-end + n * (0.1 + i * 0.16), last + 6, 2.4, i === 3 ? bright : dark)
    ring(-end + n, last + 7, 7, black)
  } else if (index === 2) {
    const d = shaft * 0.36
    ring(-end + d / 2, last + 1, d, inner)
    for (let i = 0; i < 5; i++) ring(-end + ((i + 0.6) * d) / 5, last + 4, d * 0.1, i === 1 ? bright : slate)
    if (elegant) ring(-reach - shaft * 0.36, 17, 6, steel)
  } else {
    const n = shaft * 0.69
    ring(-end + n / 2, last, n, slate)
    for (const k of [-1, 1]) rect(k * last, 2, -end + n * 0.56, 5, 16, n * 0.73, steel, 1)
    ring(-end + n, last + 5, 6, bronze)
    ring(-end + n * 0.94, last + 4, 4, inner)
    ring(-end + 6, last + 5, 12, black)
  }
  // Closed jewel medallions at the far end.
  ring(-end, last * 0.77, 3.8, inner)
  ring(-end - 2, last * 0.51, 1.8, steel)
  ring(-end - 3, last * 0.47, 1.2, black)
}

function oxide(m, index) {
  return [m.oxide, m.slate, m.black, m.steel][index]
}

function drawCrown(m, a, p) {
  const { crown: type, index, family } = a
  const { rect, ring, stud, bright, accent, panel } = p
  const { slate, oxide, steel, black, dark, inner } = m
  // Crests are ornamental masks around the inherited animated viewing frame.
  if (type === 'plain') return
  const r = type === 'crest' ? 53 : 45
  const span =
    a.zoomArt === 6 ? 272 : type === 'crest' ? 209 : type === 'arc' ? 116 : type === 'spine' ? 161 : 65
  const center = type === 'crest' ? -27 : -12
  if (type === 'crest' || type === 'arc') {
    // Hollow swept band in the yz-aligned object's display plane.
    for (const [offset, mat, width, s] of [
      [0, black, span, r],
      [-0.46, slate, 12, r + 4],
      [-0.37, bright, 5, r + 4],
      [0.42, oxide, 10, r + 2],
      [0.48, black, 7, r + 3],
    ]) {
      const shell = cyl(p.root, 0, 105, center + span * offset, s, width, mat, 'z', 36)
      shell.geometry.dispose()
      shell.geometry = new T.CylinderGeometry(s, s, width, 40, 1, true)
      const uv = shell.geometry.attributes.uv
      for (let i = 0; i < uv.count; i++)
        uv.setXY(i, (uv.getX(i) * 2 * PI * s) / 0.22, (uv.getY(i) * width) / 0.22)
    }
    for (const i of [-1, 1]) {
      const shape = new T.Shape()
      shape.absarc(0, 0, r + 3, 0, 2 * PI, false)
      const inside = new T.Path()
      inside.absarc(0, 0, 35, 0, 2 * PI, true)
      shape.holes.push(inside)
      const geo = new T.ExtrudeGeometry(shape, {
        steps: 1,
        depth: 4,
        bevelSize: 0.8,
        bevelThickness: 0.8,
        bevelSegments: 1,
        curveSegments: 22,
      })
      project(geo, 0.22)
      mesh(p.root, geo, black, 0, 105, center + i * span * 0.48)
    }
    for (let j = 0; j < 24; j++) {
      const angle = (j * PI) / 12
      rect(
        (r + 1) * Math.sin(angle),
        105 + (r + 1) * Math.cos(angle),
        center + span * 0.27,
        4,
        3.6,
        span * 0.14,
        slate,
      ).rotation.z = -angle
    }
    for (const k of [-1, 1]) {
      rect(k * r, 104, center, 12, 19, span * 0.39, dark, 2.5)
      stud(k * (r + 6), 104, center, 7)
    }
  } else if (type === 'spine') {
    for (const k of [-1, 1]) {
      panel(
        k * 39,
        7,
        [
          [72, 62],
          [58, 73],
          [12, 77],
          [0, 137],
          [-51, 137],
          [-101, 71],
          [-121, 56],
          [72, 56],
        ],
        dark,
        1,
        [
          [
            [-4, 88],
            [-23, 123],
            [-42, 123],
            [-72, 88],
          ],
        ],
      )
      rect(k * 42, 66, -23, 4, 6, 132, bright, 1)
      stud(k * 44, 76, -2, 5)
    }
    rect(0, 139, -25, 83, 6, 63, slate, 1.6)
    for (let i = 0; i < 4; i++) rect(0, 143, -11 - 10 * i, 66, 3, 6, black)
  } else {
    rect(0, 141, -15, 62, 5, 32, black, 2)
    for (const k of [-1, 1]) {
      rect(k * 39, 116, -14, 5, 33, 38, oxide, 1.5)
      rect(k * 42, 119, -14, 3, 8, 29, bright, 0.8)
      rect(k * 44, 119, -8, 1, 3, 7, accent)
    }
  }
  if (family === 'sniper' || family === 'marksman') {
    for (const k of [-1, 1]) rect(k * 38, 59, -55, 14, 10, 143, black, 2)
    rect(0, 56, -94, 49, 7, 107, dark, 1)
    for (let i = 0; i < index + 1; i++) rect(0, 60, -108 - i * 11, 59, 10, 5, i ? steel : accent)
  }
}

function drawSignature(m, a, p) {
  const { family, index } = a,
    { rect, panel, stud, accent, bright } = p
  // Independent sculpted side motifs help distinguish the family on closeups.
  const designs = {
    rifle: [
      [-149, 26],
      [-140, 33],
      [-68, 32],
      [-58, 18],
      [-130, 13],
    ],
    smg: [
      [-141, 2],
      [-121, 29],
      [-85, 28],
      [-81, 7],
      [-97, -6],
    ],
    shotgun: [
      [-151, 21],
      [-132, 34],
      [-75, 31],
      [-56, 13],
      [-69, 2],
      [-121, 5],
    ],
    lmg: [
      [-153, 33],
      [-117, 43],
      [-65, 39],
      [-41, 4],
      [-70, -16],
      [-144, -8],
    ],
    marksman: [
      [-136, 19],
      [-131, 38],
      [-81, 38],
      [-51, 25],
      [-64, 10],
      [-121, 7],
    ],
    sniper: [
      [-150, 28],
      [-141, 39],
      [-42, 36],
      [-54, 19],
      [-96, 5],
      [-142, 4],
    ],
  }
  const shape = designs[family]
  for (const k of [-1, 1]) {
    panel(k * 34, 5, shape, m.black, 1)
    panel(
      k * 37,
      2,
      shape.map(([z, y]) => [-105 + (z + 105) * 0.89, 19 + (y - 19) * 0.7]),
      m.oxide,
      0.7,
    )
    for (let i = 0; i < index + 2; i++)
      rect(k * 39.1, 19, -100 - i * 5, 1.7, 8, 3, i === 0 ? accent : bright).rotation.x = 0.42
    stud(k * 39, 20, -85, 3.6)
    if (family === 'lmg') {
      rect(k * 36, 20, 81, 11, 26, 62, m.oxide, 3)
      for (let j = 0; j < 4; j++) rect(k * 43, 23, 63 + j * 11, 4, 15, 7, m.black, 1.4)
    }
  }
}

// The contact patch is the centre of the original animated game rig.
export function drawShell(model, m, a, gear) {
  const p = palette(model, m, a)
  drawWing(m, a, p)
  drawNose(m, a, p)
  drawCrown(m, a, p)
  drawSignature(m, a, p)
  ornaments(m, a, p, gear)
  p.finishUV()
}

export function previewDress(model, m, frame, gear, camera = false) {
  const a = frame.art,
    p = palette(model, m, a)
  if (gear?.optic) drawCrown(m, a, p)
  const border = outline(frame)
  // Back the overlay with a small graded strip if the drawing is low here.
  // The shared view's transform and optical animation never move.
  if (camera || gear?.optic) {
    for (const [z, w] of [
      [95, 32],
      [gear?.optic ? -12 : 50, gear?.optic ? 74 : 31],
    ]) {
      const edge = border(z).high - 5
      const ceiling = z === 95 ? 51 : 57
      if (edge < ceiling) {
        p.rect(0, (edge + ceiling) * 0.5, z, 33, ceiling - edge + 2, w, m.dark, 2)
        p.rect(0, ceiling - 1, z, 44, 4, w + 3, m.slate, 1)
      }
    }
  }
  // On bullpups the magazine is behind the hand. Use its own centre
  // for the surround, including when a barrel swaps the preview length.
  const aft = frame.rig.id === 3 && frame.band
  const well = aft ? (frame.x - frame.band.cx * frame.width) * 1000 : undefined
  ornaments(m, a, p, gear, border, well)
  p.finishUV()
}

// A family-specific hanging badge on the shared animated node.
// The same origin is retained so existing animation data stays valid.
const badges = {
  rifle: [
    [130, 33, -13, 6],
    [150, 35, -25, 12],
    [137, 31, -4, 3],
    [161, 29, -30, 14],
  ],
  smg: [
    [153, 18, 1, 1],
    [159, 22, -30, 13],
    [148, 22, -5, 2],
    [141, 21, -36, 9],
  ],
  sniper: [
    [71, 37, 0, 0],
    [84, 35, -4, 3],
    [68, 34, -9, 1],
    [74, 35, -4, 2],
  ],
  marksman: [
    [97, 35, -7, 2],
    [87, 32, -12, 5],
    [107, 36, -6, 3],
    [103, 36, -19, 6],
  ],
  shotgun: [
    [61, 35, 0, 0],
    [49, 36, -1, 0],
    [100, 32, -16, 7],
    [54, 35, -1, 0],
  ],
  lmg: [
    [129, 47, -12, 0],
    [145, 50, -13, 0],
    [114, 55, -19, 0],
    [141, 53, -16, 0],
  ],
}
export function drawBadge(model, m, a) {
  const p = palette(model, m, a)
  const { panel, rect, stud, accent, bright } = p
  const { family, index } = a
  const { inner, dark, slate, steel, black } = m
  const [h, r, drift, curve] = badges[family][index]
  const large = family === 'lmg',
    short = h < 86
  const edge = large ? 39 : family === 'smg' ? 19 : 22
  const body = {
    rifle: [m.tan, dark, m.slate, m.oxide],
    smg: [m.oxide, m.slate, m.tan, black],
    shotgun: [m.oxide, black, m.tan, slate],
    marksman: [slate, m.oxide, m.tan, dark],
    sniper: [dark, slate, black, m.tan],
    lmg: [m.tan, slate, m.oxide, m.dark],
  }[family][index]
  const skirt = large ? -12 : -5
  const trace = (t) => [drift * t + curve * Math.sin(t * PI), skirt - (h + skirt) * t]
  const cap = [-1, 1].map((side) =>
    Array.from({ length: 8 }, (_, j) => {
      const [z, y] = trace(j / 7)
      return [z + side * r, y]
    }),
  )
  const shape = [[-32, 11], [34, 11], ...cap[1], ...cap[0].reverse()]
  panel(0, (edge - 2) * 2, shape, body, 1.8)
  const tag = [-1, 1].map((side) =>
    Array.from({ length: 5 }, (_, j) => {
      const [z, y] = trace(0.09 + 0.19 * j)
      return [z + side * (r - 6), y]
    }),
  )
  for (const k of [-1, 1]) {
    const plate = [...tag[1], ...tag[0].slice().reverse()]
    panel(k * edge, 2.5, plate, large ? slate : black, 1.2)
    if (large) {
      const z = drift * 0.5
      const center = -h * 0.57
      if (index === 1 || index === 3) {
        cyl(p.root, k * (edge + 3), center, z, r * 0.76, 6, dark, 'x', 24)
        cyl(p.root, k * (edge + 7), center, z, r * 0.63, 4, body, 'x', 24)
        cyl(p.root, k * (edge + 10), center, z, r * 0.26, 3, black, 'x', 20)
        stud(k * (edge + 13), center, z, 7)
        for (let i = 0; i < 18; i++) {
          const angle = (i * PI) / 9
          rect(
            k * (edge + 10),
            center + Math.sin(angle) * 0.52 * r,
            z + Math.cos(angle) * 0.52 * r,
            2,
            4,
            8,
            i % 3 ? steel : accent,
          ).rotation.x = -angle
        }
      } else {
        rect(k * (edge + 2), center, z, 5, h * 0.55, r * 1.6, body, 2)
        for (let i = 0; i < 5; i++)
          rect(k * (edge + 6), center, z + (i - 2) * 0.27 * r, 3, h * 0.48, 6, i === 2 ? accent : inner, 1)
        for (let d of [-1, 1]) stud(k * (edge + 4), -h * 0.26, z + d * (r - 13), 4)
      }
    } else {
      const n = short ? 3 : family === 'smg' ? 7 : 5
      for (let i = 0; i < n; i++) {
        const at = 0.1 + (i + 0.5) * (0.74 / n)
        const [z, y] = trace(at)
        rect(k * (edge + 1.4), y, z, 4, ((h + skirt) * 0.65) / n, (r - 7) * 1.85, body, 1.2)
      }
      const z = trace(0.44)[0]
      rect(k * (edge + 3.6), -h * 0.49, z, 1, h * 0.55, short ? 15 : 7, inner, 0.4).rotation.x = -Math.atan(
        drift / h,
      )
      const nicks = short ? 3 : 5
      for (let j = 0; j < nicks; j++) {
        const t = (j + 0.5) / nicks - 0.5
        rect(
          k * (edge + 4.3),
          -h * (0.49 + t * 0.49),
          z + drift * t * 0.49,
          1.1,
          3.5,
          short ? 10 : 4,
          j % 3 === 1 ? accent : bright,
          0.4,
        )
      }
    }
  }
  rect(0, -h + 6, drift, edge * 2 + 9, 6, 2 * r + 11, bright, 1.5)
  rect(0, -h, drift, edge * 2 + 10, 10, 2 * r + 10, black, 2)
  rect(0, -4, 0, Math.max(55, edge * 2 + 5), 11, 78, m.oxide, 1.8)
  p.finishUV()
}
