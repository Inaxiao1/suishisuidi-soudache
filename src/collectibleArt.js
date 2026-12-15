// Original Spillway props. These are decorative, static shells. All contours
// are authored as 2D illustrations in the local side plane, then layered in 3D.
import * as T from 'three'
import { bar, batch, box, cyl, group, label, mesh, project } from './render.js'

const u = 0.001
const tau = Math.PI * 2
const finishes = {
  sidearm: [
    [0xef5219, 0xffbe5a],
    [0x178880, 0x78ffe0],
    [0x5969b9, 0x9dcaff],
    [0xc08145, 0xffe798],
  ],
  melee: [
    [0x268d9c, 0x92fff2],
    [0x1d7872, 0x85ffba],
    [0xc8531a, 0xffc063],
    [0x693d91, 0xdcacff],
  ],
  special: [
    [0x337c9e, 0x69e8ff],
    [0x535aa3, 0xbfabff],
    [0xe48427, 0xffdf56],
    [0xd95243, 0xffbab0],
  ],
}
function studio(root, m, { family, index, code }) {
  const [tone, emission] = finishes[family][index]
  const paint = m.steel.clone()
  paint.color.setHex(tone)
  paint.metalness = 0.42
  paint.roughness = 0.44
  const light = new T.MeshBasicMaterial({ color: new T.Color(emission).multiplyScalar(1.8) })
  const side = group(root)
  // Shapes are batched by surface after sketching. Keep the supplied parent
  // free for the operator's pose, including any existing scene children.
  function facet(outline, depth, mat, offset = 0, r = 0.75, holes = []) {
    const trace = (path, points) => {
      points.forEach(([z, y], i) => (i ? path.lineTo(-z * u, y * u) : path.moveTo(-z * u, y * u)))
      path.closePath()
      return path
    }
    const shape = trace(new T.Shape(), outline)
    for (const hole of holes) shape.holes.push(trace(new T.Path(), hole))
    const geo = new T.ExtrudeGeometry(shape, {
      depth: depth * u,
      bevelEnabled: r > 0,
      bevelSize: r * u,
      bevelThickness: r * u,
      bevelSegments: 2,
      steps: 1,
    })
    geo.rotateY(Math.PI / 2)
    if (mat.userData.tile) project(geo, mat.userData.tile)
    return mesh(side, geo, mat, (offset - depth * 0.5) * u)
  }
  function plate(offset, outline, mat, r = 0.38, depth = 1.1) {
    for (const sign of [-1, 1]) facet(outline, depth, mat, offset * sign, r)
  }
  function block(z, y, x, l, h, w, mat, slope = 0, r = 0) {
    const o = box(side, x * u, y * u, z * u, w * u, h * u, l * u, mat, r * u)
    o.rotation.x = -slope
    return o
  }
  function path(offset, points, r, mat) {
    for (const x of offset === 0 ? [0] : [-offset, offset]) {
      for (let j = 1; j < points.length; j++) {
        const pt = (i) => [x * u, points[i][1] * u, points[i][0] * u]
        bar(side, pt(j - 1), pt(j), r * u, mat, 7)
      }
    }
  }
  function disc(z, y, offset, r, h, mat, n = 18) {
    for (const x of offset === 0 ? [0] : [-offset, offset])
      cyl(side, x * u, y * u, z * u, r * u, h * u, mat, 'x', n)
  }
  function stud(z, y, offset, rad = 2.55) {
    disc(z, y, offset, rad, 1.4, m.inner, 12)
    disc(z, y, offset + 0.52, rad * 0.69, 0.96, m.steel, 8)
    disc(z, y, offset + 1, rad * 0.31, 0.45, m.black, 6)
  }
  function ring(z, y, offset, r, s, mat, ang = 0, arc = tau, segments = 48) {
    for (const x of offset === 0 ? [0] : [-offset, offset]) {
      const geo = new T.TorusGeometry(r * u, s * u, 8, segments, arc)
      geo.rotateZ(ang)
      geo.rotateY(-Math.PI / 2)
      if (mat.userData.tile) project(geo, mat.userData.tile)
      mesh(side, geo, mat, x * u, y * u, z * u)
    }
  }
  function jewel(z, y, r, mat) {
    const geo = new T.IcosahedronGeometry(r * u, 1)
    mesh(side, geo, mat, 0, y * u, z * u)
  }
  function hatch(z, y, x, n, gap, h, mat, slope = 0.4, w = 2.2, depth = 1.1) {
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) block(z + gap * i, y, x * s, w, h, depth, mat, slope)
  }
  function serial(z, y, x, w, h, text = code) {
    if (typeof document === 'undefined' || !text) return
    for (const k of [-1, 1])
      label(side, x * k * u, y * u, z * u, w * u, h * u, text, '#deebef', '#182329', (k * Math.PI) / 2)
  }
  function dial(z, y, x, r) {
    disc(z, y, x, r, 4, m.black, 32)
    disc(z, y, x + 1.75, r * 0.88, 2, m.steel, 32)
    disc(z, y, x + 2.9, r * 0.75, 1, m.dark, 24)
    disc(z, y, x + 3.6, r * 0.42, 1.3, paint, 16)
    disc(z, y, x + 4.26, r * 0.2, 0.4, light, 12)
    if (r > 15) {
      disc(z, y, x + 4.5, r * 0.125, 0.44, m.black, 6)
      for (let k = 0; k < 3; k++) {
        const p = 4.77 + 0.4 * k
        for (const s of [-1, 1])
          block(
            z + Math.cos(p) * r * 0.64,
            y + Math.sin(p) * r * 0.64,
            (x + 3.9) * s,
            r * 0.22,
            r * 0.084,
            1.2,
            k === 1 ? light : m.steel,
            p,
          )
      }
    }
    ring(z, y, x + 3.45, r * 0.63, r * 0.051, light, 0.3, 3.91, 25)
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12
      for (const s of [-1, 1])
        block(
          z + r * 0.91 * Math.cos(a),
          y + r * 0.91 * Math.sin(a),
          s * (x + 2.6),
          r * 0.12,
          r * 0.05,
          1,
          i % 3 === 0 ? paint : m.steel,
          a,
        )
    }
  }
  return { side, m, paint, light, facet, plate, block, path, disc, stud, ring, jewel, hatch, serial, dial }
}

function loop({ facet, plate, m, hatch, stud, block, paint, path }, i) {
  // A woven inlay on each of the four silhouettes.
  const tilt = [0, 8, -4, 15][i]
  facet(
    [
      [-1, -18],
      [18, -41],
      [38 + tilt, -124],
      [84 + tilt, -124],
      [65, -52],
      [69, -18],
    ],
    37,
    m.black,
    0,
    2.5,
  )
  facet(
    [
      [34 + tilt, -114],
      [82 + tilt, -114],
      [88 + tilt, -125],
      [83 + tilt, -132],
      [37 + tilt, -132],
    ],
    43,
    m.dark,
    0,
    1.25,
  )
  plate(
    19,
    [
      [16, -34],
      [23, -33],
      [38, -44],
      [58, -41],
      [77 + tilt, -111],
      [41 + tilt, -111],
    ],
    m.band,
    0.85,
    2,
  )
  plate(
    20.6,
    [
      [17, -33],
      [32, -44],
      [50 + tilt, -111],
      [41 + tilt, -111],
    ],
    paint,
    0.55,
  )
  path(
    20.9,
    [
      [57, -48],
      [74 + tilt, -108],
    ],
    0.83,
    m.steel,
  )
  for (let k = 0; k < 9; k++) {
    const y = -101 + 6 * k
    for (const s of [-1, 1])
      block(61 + tilt - (k + 1) * (2 + tilt / 11), y, 21 * s, 14, 1.6, 1.7, m.rubber, 0.41)
  }
  stud(39, -47, 21, 3.5)
  stud(56 + tilt, -106, 21, 3.3)
  hatch(44 + tilt, -123, 22.8, 6, 6, 7, m.inner, 0.22, 2.9)
  for (let j = 0; j < 3; j++) block(52 + tilt + 8 * j, -132, 0, 4, 5, 39, j === 1 ? paint : m.black, 0, 0.7)
}

function smallArt(a, i) {
  const { facet, plate, block, disc, m, paint, light, hatch, path, dial, ring, stud, serial } = a
  loop(a, i)
  if (i === 0) {
    // Broken sunset. Floating, forward-swept terraces around the dial.
    facet(
      [
        [-182, 24],
        [-170, 34],
        [65, 34],
        [78, 23],
        [70, -24],
        [44, -40],
        [16, -35],
        [-7, -23],
        [-139, -23],
        [-182, 1],
      ],
      43,
      m.dark,
      0,
      2,
    )
    facet(
      [
        [-177, 14],
        [-170, 33],
        [-22, 33],
        [-35, 2],
        [-148, 2],
      ],
      48,
      m.slate,
      0,
      1.5,
    )
    facet(
      [
        [-32, 36],
        [59, 36],
        [78, 25],
        [76, 9],
        [-22, 9],
      ],
      49,
      m.oxide,
      0,
      1.3,
    )
    facet(
      [
        [-157, 0],
        [-140, -25],
        [-72, -25],
        [-54, -2],
      ],
      42,
      paint,
      0,
      1.6,
    )
    facet(
      [
        [-65, -24],
        [-53, -31],
        [-33, -31],
        [-24, -52],
        [12, -51],
        [17, -40],
        [-17, -43],
        [-28, -23],
      ],
      23,
      m.slate,
    )
    plate(
      25.6,
      [
        [-152, 30],
        [-130, 30],
        [-146, 6],
        [-167, 12],
      ],
      paint,
      0.52,
    )
    plate(
      25.6,
      [
        [-121, 30],
        [-114, 30],
        [-129, 6],
        [-137, 6],
      ],
      paint,
    )
    hatch(-62, 17, 26, 7, 5, 18, m.inner, -0.4, 2.3)
    hatch(30, 21, 26, 6, 6, 17, m.black, 0.45, 3.1)
    plate(
      24,
      [
        [-144, -5],
        [-68, -5],
        [-79, -24],
        [-132, -24],
      ],
      paint,
      0.6,
      2.2,
    )
    hatch(-123, -15, 26, 5, 9, 9, m.inner, 0.44, 4)
    dial(8, -1, 24, 22)
    path(
      23.7,
      [
        [-130, -3],
        [-62, -3],
        [-48, -18],
        [-10, -18],
      ],
      1.35,
      light,
    )
    serial(-92, 21, 26.3, 38, 6.6)
    for (const z of [-131, -78]) stud(z, -15, 25.8)
    plate(
      24,
      [
        [30, 4],
        [72, 4],
        [66, -21],
        [41, -32],
        [33, -21],
      ],
      m.slate,
      0.63,
      1.9,
    )
    hatch(40, -13, 25.9, 5, 5, 12, m.inner, -0.22, 3)
    path(
      26,
      [
        [37, 0],
        [67, 0],
      ],
      0.8,
      paint,
    )
    for (let j = 0; j < 13; j++) block(-125 + 7 * j, 36, 0, 3, 2.6, 41, m.oxide, -0.02, 0.43)
    path(
      26.6,
      [
        [-108, 11],
        [-77, 11],
      ],
      0.51,
      m.steel,
    )
    for (const [z, l] of [
      [-147, 25],
      [39, 44],
    ])
      block(z, 38, 0, l, 7, 34, m.black, 0, 1.3)
    for (const z of [-157, 32]) block(z, 42, 0, 5, 1.8, 21, light)
  } else if (i === 1) {
    // Tideline. A light panel wrapped around an elliptical window.
    facet(
      [
        [-158, 23],
        [-130, 32],
        [-19, 32],
        [37, 45],
        [65, 38],
        [73, 18],
        [66, -16],
        [39, -39],
        [10, -34],
        [-30, -20],
        [-72, -56],
        [-118, -47],
        [-160, -22],
      ],
      41,
      m.dark,
      0,
      2,
      [
        [
          [-114, -7],
          [-91, -31],
          [-72, -31],
          [-41, -7],
        ],
      ],
    )
    facet(
      [
        [-172, 4],
        [-157, 22],
        [-116, 39],
        [-44, 39],
        [-20, 27],
        [-124, 15],
      ],
      49,
      m.enamel,
      0,
      1.8,
    )
    facet(
      [
        [-38, 26],
        [35, 46],
        [58, 37],
        [45, 19],
        [-10, 5],
      ],
      50,
      paint,
      0,
      1.35,
    )
    plate(
      22,
      [
        [-162, -17],
        [-145, -11],
        [-110, -33],
        [-70, -45],
        [-27, -14],
        [-11, -20],
        [-66, -59],
        [-112, -51],
      ],
      m.tan,
      1,
      3,
    )
    plate(
      22,
      [
        [-128, 10],
        [-53, 17],
        [-31, 12],
        [-40, -1],
        [-144, -1],
      ],
      m.slate,
      0.7,
    )
    path(
      23.4,
      [
        [-157, -15],
        [-109, -45],
        [-70, -51],
        [-29, -20],
      ],
      1.55,
      light,
    )
    path(
      26.5,
      [
        [-145, 22],
        [-114, 35],
        [-73, 35],
      ],
      1.4,
      paint,
    )
    hatch(-98, 27, 26, 8, 5, 11, m.black, -0.55, 2)
    hatch(0, 24, 26.6, 5, 5, 12, m.oxide, 0.4)
    path(
      26.4,
      [
        [2, 36],
        [37, 42],
        [49, 36],
      ],
      0.72,
      light,
    )
    for (const z of [-146, -134, -122]) stud(z, 21, 26.4, 2.25)
    for (const z of [-84, -42]) block(z, 36, 0, 7, 5, 52, m.steel, 0.18, 1.1)
    hatch(-122, 4, 23.5, 5, 4, 6, paint, -0.44, 1.78)
    plate(
      23,
      [
        [-34, 3],
        [-20, 10],
        [1, -2],
        [0, -19],
        [-18, -20],
      ],
      m.slate,
      0.7,
      2.3,
    )
    path(
      25,
      [
        [-30, 2],
        [-18, 5],
        [-8, -3],
      ],
      0.87,
      m.steel,
    )
    stud(-12, -10, 24.8)
    dial(33, -2, 24, 21)
    serial(-81, 6, 23.7, 40, 6.7)
    for (const [z, y] of [
      [-136, -25],
      [-76, -51],
      [-23, 13],
      [58, 18],
    ])
      stud(z, y, z >= -23 ? 26 : 24)
  } else if (i === 2) {
    // Eclipse. The raised rotating-disc motif is purely a sculpted emblem.
    facet(
      [
        [-192, -4],
        [-173, 24],
        [-92, 24],
        [-61, 39],
        [15, 40],
        [69, 29],
        [81, 11],
        [52, -42],
        [19, -47],
        [-11, -28],
        [-184, -28],
      ],
      45,
      m.slate,
      0,
      1.6,
    )
    facet(
      [
        [-194, -19],
        [-186, -43],
        [-121, -43],
        [-86, -25],
      ],
      38,
      m.black,
      0,
      1.4,
    )
    facet(
      [
        [-194, -9],
        [-180, 31],
        [-79, 31],
        [-99, 7],
        [-174, -10],
      ],
      52,
      m.dark,
      0,
      1.6,
    )
    facet(
      [
        [-21, 35],
        [11, 48],
        [62, 38],
        [82, 21],
        [39, 19],
      ],
      43,
      m.enamel,
      0,
      1.1,
    )
    plate(
      24.4,
      [
        [-176, -20],
        [-167, -11],
        [-110, -1],
        [-12, -19],
        [22, -12],
        [64, 15],
        [51, -14],
        [15, -35],
        [-14, -25],
      ],
      paint,
      0.7,
      2,
    )
    disc(-45, 11, 0, 46, 57, m.black, 42)
    dial(-45, 11, 29, 42)
    ring(-45, 11, 30, 44, 2.4, paint, 0.4, 2.9, 43)
    hatch(-172, 17, 28, 9, 6, 18, m.steel, -0.36, 3)
    hatch(32, 28, 23, 6, 5, 9, m.dark, -0.24)
    hatch(-164, -33, 20.8, 7, 6, 8, m.steel, -0.22)
    plate(
      25,
      [
        [8, 14],
        [64, 14],
        [52, 4],
        [30, -5],
        [9, -10],
      ],
      m.oxide,
      0.5,
      2.3,
    )
    path(
      27,
      [
        [19, -1],
        [45, 7],
      ],
      1.17,
      light,
    )
    stud(15, 7, 27)
    path(
      27.4,
      [
        [-172, -3],
        [-105, 12],
        [-97, 21],
      ],
      1.05,
      light,
    )
    serial(-144, -15.5, 26.2, 46, 7.6)
    for (const z of [-179, -119]) stud(z, -33, 20)
    stud(32, -22, 26, 3.2)
  } else {
    // Nautilus. Offset sculpture with a ceramic top and ribbed spine.
    facet(
      [
        [-214, 4],
        [-187, 22],
        [-118, 27],
        [-74, 23],
        [-43, 33],
        [18, 40],
        [81, 23],
        [75, -8],
        [48, -40],
        [9, -39],
        [-38, -19],
        [-163, -24],
        [-206, -13],
      ],
      43,
      m.dark,
      0,
      2,
    )
    facet(
      [
        [-194, 27],
        [-126, 37],
        [-56, 32],
        [-22, 21],
        [-77, 9],
        [-211, 9],
      ],
      48,
      m.sand,
      0,
      1.4,
    )
    facet(
      [
        [-135, 0],
        [-124, -15],
        [-84, -32],
        [-14, -25],
        [-10, -4],
      ],
      40,
      m.bronze,
    )
    plate(
      23.5,
      [
        [-187, 3],
        [-153, 2],
        [-128, -15],
        [-77, -11],
        [-55, 2],
        [-22, -5],
        [-33, -13],
        [-162, -21],
      ],
      paint,
      0.6,
      2,
    )
    plate(
      23.4,
      [
        [2, 33],
        [23, 37],
        [77, 21],
        [69, 6],
        [23, 11],
      ],
      m.enamel,
      0.7,
      2,
    )
    hatch(-187, 19, 25.7, 9, 5.6, 13, m.dark, 0.38)
    hatch(33, 22, 25.2, 6, 5, 9, m.inner, -0.25)
    path(
      25.6,
      [
        [-186, 29],
        [-126, 34],
        [-79, 30],
      ],
      1.32,
      light,
    )
    for (let k = 0; k < 5; k++) block(-116 + k * 14, -1, 0, 6.8, 21, 48, m.black, 0.36, 1.1)
    dial(10, 0, 23, 17)
    plate(
      24.4,
      [
        [37, 3],
        [69, 1],
        [61, -15],
        [45, -28],
        [33, -14],
      ],
      m.bronze,
      0.8,
      2.1,
    )
    hatch(40, -9, 26.3, 4, 5, 11, m.black, -0.26, 2.8)
    path(
      24.7,
      [
        [-131, -14],
        [-94, -12],
        [-59, -7],
      ],
      0.8,
      light,
    )
    serial(-100, 20, 26, 48, 8)
    for (const z of [-171, -142, -29, 60]) stud(z, z === 60 ? -12 : -7, z === 60 ? 26.6 : 24.6)
  }
}

export function collectibleArt(root, m, style) {
  const kit = studio(root, m, style)
  if (style.family === 'sidearm') smallArt(kit, style.index)
  else if (style.family === 'melee') relicArt(kit, style.index)
  else specialArt(kit, style.index)
  kit.side.name = style.code
  batch(kit.side)
  return kit.side
}
function relicArt(a, i) {
  const { facet, plate, block, m, paint, light, stud, disc, hatch, dial, ring, serial, path } = a
  // Woven ribbon, medallions, engraved edges and a serial enamel panel.
  facet(
    [
      [-49, 18],
      [-18, 20],
      [-2, 16],
      [84, 16],
      [135, 21],
      [143, 12],
      [143, -11],
      [128, -19],
      [82, -16],
      [52, -19],
      [1, -16],
      [-21, -20],
      [-46, -16],
    ],
    26,
    m.dark,
    0,
    2,
  )
  plate(
    13.6,
    [
      [-28, 12],
      [72, 12],
      [121, 15],
      [130, 4],
      [115, -14],
      [51, -12],
      [-17, -13],
      [-30, -8],
    ],
    m.band,
    1,
    2.4,
  )
  for (const s of [-1, 1])
    for (let k = 0; k < 12; k++) {
      const z = -17 + 11 * k
      const slope = i === 0 ? 0.4 : i === 1 ? -0.24 : i === 2 ? (k % 2 ? 0.38 : -0.38) : 0.09
      block(z, 0, 15 * s, 7.4, 28, 3.6, k % 6 === 0 ? paint : m.black, slope, 1)
    }
  path(
    14.8,
    [
      [-22, 14],
      [55, 13],
      [111, 15],
    ],
    1.15,
    paint,
  )
  plate(
    16.3,
    [
      [0, -4],
      [55, -4],
      [58, 0],
      [55, 4],
      [0, 4],
    ],
    m.black,
    0.38,
  )
  serial(27, 0, 17.4, 44, 5.7)
  dial(118, 0, 16, 12)
  for (const z of [-28, 91]) stud(z, 2, 16, 3.1)
  if (i === 0) {
    facet(
      [
        [-58, 27],
        [-50, 41],
        [-38, 42],
        [-34, 28],
        [-35, -39],
        [-47, -48],
        [-55, -43],
      ],
      32,
      m.slate,
      0,
      1.5,
    )
    facet(
      [
        [-49, 21],
        [-153, 21],
        [-168, 14],
        [-196, 16],
        [-236, 25],
        [-335, -15],
        [-287, -25],
        [-101, -28],
        [-48, -22],
      ],
      7,
      m.chrome,
      0,
      1.15,
    )
    facet(
      [
        [-50, 19],
        [-149, 19],
        [-166, 12],
        [-202, 14],
        [-237, 23],
        [-326, -13],
        [-278, -12],
        [-52, -15],
      ],
      9,
      m.slate,
      0,
      0.65,
    )
    plate(
      5.6,
      [
        [-80, 7],
        [-144, 7],
        [-166, -4],
        [-215, -4],
        [-240, 10],
        [-274, 0],
        [-233, 16],
        [-185, 4],
        [-147, 15],
        [-75, 15],
      ],
      paint,
      0.5,
    )
    path(
      5.8,
      [
        [-61, -8],
        [-232, -8],
        [-279, -5],
      ],
      0.66,
      light,
    )
    hatch(-137, 6, 6.8, 8, 9, 10, m.inner, -0.49, 3.8)
    dial(-48, -1, 17, 11)
    for (const y of [29, -30]) stud(-46, y, 18)
  } else if (i === 1) {
    facet(
      [
        [-63, 27],
        [-60, 42],
        [-40, 38],
        [-27, 22],
        [-32, -19],
        [-46, -30],
        [-64, -26],
      ],
      34,
      m.sand,
      0,
      2,
    )
    const wave = [
      [-61, 24],
      [-98, 25],
      [-150, 34],
      [-198, 44],
      [-241, 57],
      [-278, 71],
      [-300, 86],
      [-284, 48],
      [-243, 13],
      [-182, -13],
      [-108, -24],
      [-51, -17],
    ]
    facet(wave, 7, m.chrome, 0, 1.1)
    facet(
      [
        [-57, 22],
        [-122, 26],
        [-202, 43],
        [-254, 59],
        [-294, 79],
        [-267, 44],
        [-226, 18],
        [-179, 1],
        [-108, -11],
        [-53, -9],
      ],
      9,
      m.bronze,
      0,
      0.5,
    )
    plate(
      5.5,
      [
        [-71, 9],
        [-108, 7],
        [-165, 21],
        [-214, 33],
        [-247, 48],
        [-274, 61],
        [-259, 44],
        [-189, 17],
        [-114, -3],
        [-73, -4],
      ],
      paint,
      0.32,
    )
    path(
      6.3,
      [
        [-73, 2],
        [-112, 1],
        [-189, 20],
        [-255, 46],
      ],
      0.8,
      light,
    )
    for (let k = 0; k < 5; k++) stud(-76 - 13 * k, 15 + k * 0.9, 6, 1.8)
    dial(-49, 1, 18, 16)
    ring(150, -1, 0, 21, 4, m.bronze)
    ring(150, -1, 0, 22, 1.65, paint, 0.22, 2.2)
  } else if (i === 2) {
    facet(
      [
        [-72, 26],
        [-82, 45],
        [-55, 42],
        [-30, 21],
        [-31, -26],
        [-48, -34],
        [-73, -33],
      ],
      34,
      m.dark,
      0,
      1.5,
    )
    facet(
      [
        [-62, 33],
        [-118, 41],
        [-192, 51],
        [-246, 49],
        [-288, 25],
        [-277, -34],
        [-250, -57],
        [-109, -39],
        [-72, -22],
      ],
      12,
      m.steel,
      0,
      1.6,
      [
        [
          [-234, 18],
          [-263, 12],
          [-263, -10],
          [-241, -12],
        ],
      ],
    )
    facet(
      [
        [-72, 33],
        [-188, 47],
        [-245, 45],
        [-281, 25],
        [-274, -26],
        [-248, -39],
        [-128, -24],
        [-71, -11],
      ],
      15,
      m.oxide,
      0,
      0.95,
      [
        [
          [-227, 25],
          [-270, 14],
          [-268, -15],
          [-237, -21],
        ],
      ],
    )
    plate(
      8.9,
      [
        [-76, 22],
        [-153, 40],
        [-228, 42],
        [-269, 26],
        [-221, 31],
        [-189, 31],
        [-140, 12],
        [-73, 12],
      ],
      paint,
      0.5,
    )
    plate(
      9,
      [
        [-83, 7],
        [-140, 8],
        [-188, 23],
        [-211, 20],
        [-222, -13],
        [-108, -16],
        [-76, -6],
      ],
      m.dark,
      0.56,
    )
    hatch(-198, 1, 10, 6, 9, 17, m.steel, -0.42, 4)
    serial(-119, -3, 10.7, 44, 7.2)
    path(
      9.1,
      [
        [-240, -28],
        [-122, -17],
      ],
      0.84,
      light,
    )
    dial(-57, 2, 17, 19)
    for (const [z, y] of [
      [-265, 23],
      [-216, 31],
      [-99, 14],
      [-245, -28],
    ])
      stud(z, y, 9.6)
  } else {
    facet(
      [
        [-38, 17],
        [-63, 41],
        [-96, 61],
        [-65, 14],
        [-62, -18],
        [-96, -59],
        [-60, -40],
        [-33, -12],
      ],
      32,
      m.bronze,
      0,
      1.3,
    )
    for (const k of [-1, 1]) {
      const sweep = (pts) => pts.map(([z, y]) => [z, k * y])
      facet(
        sweep([
          [-45, 5],
          [-85, 33],
          [-141, 38],
          [-212, 25],
          [-265, 9],
          [-327, 35],
          [-273, 0],
          [-214, 11],
          [-146, 18],
          [-91, 8],
          [-62, 0],
        ]),
        8,
        m.chrome,
        0,
        0.5,
      )
      facet(
        sweep([
          [-50, 9],
          [-95, 31],
          [-142, 34],
          [-214, 21],
          [-269, 5],
          [-309, 26],
          [-273, 3],
          [-210, 15],
          [-147, 22],
          [-92, 12],
        ]),
        10,
        m.dark,
        0,
        0.6,
      )
      plate(
        6,
        sweep([
          [-81, 19],
          [-129, 31],
          [-199, 21],
          [-153, 25],
          [-98, 18],
        ]),
        paint,
      )
      path(
        6.2,
        sweep([
          [-67, 13],
          [-96, 24],
          [-143, 29],
          [-204, 19],
          [-262, 7],
        ]),
        0.87,
        light,
      )
    }
    facet(
      [
        [-72, 6],
        [-197, 1],
        [-231, 0],
        [-196, -2],
        [-72, -6],
      ],
      5,
      paint,
    )
    dial(-54, 0, 16, 18)
    for (const y of [-31, 31]) stud(-65, y, 17)
  }
}

function specialArt(a, i) {
  const { facet, plate, block, m, paint, light, stud, disc, hatch, dial, ring, serial, path, jewel } = a
  // Their silhouettes echo local infrastructure, from the observatory's
  // paired orbital arcs to the illuminated fins of the pump hall.
  facet(
    [
      [-284, 34],
      [30, 34],
      [73, 4],
      [57, -42],
      [-250, -39],
      [-285, -20],
    ],
    62,
    m.dark,
    0,
    4,
  )
  facet(
    [
      [20, 24],
      [106, 15],
      [144, -2],
      [150, -33],
      [111, -63],
      [11, -48],
    ],
    48,
    m.black,
    0,
    3,
  )
  plate(
    26,
    [
      [61, 15],
      [112, 5],
      [139, -9],
      [131, -33],
      [117, -39],
      [55, -26],
      [34, -4],
    ],
    m.tan,
    2,
    4,
  )
  hatch(74, -7, 30.4, 5, 8, 16, m.inner, -0.32, 4)
  path(
    30,
    [
      [63, 9],
      [100, 4],
      [125, -6],
    ],
    1.45,
    paint,
  )
  path(
    30,
    [
      [105, -28],
      [117, -27],
      [126, -16],
    ],
    1.12,
    light,
  )
  for (let j = 0; j < 5; j++) block(61 + 11 * j, -46 - j, 0, 5, 18, 58, m.oxide, -0.22, 1.2)
  plate(
    33,
    [
      [-204, -22],
      [-60, -29],
      [-3, -28],
      [25, -51],
      [-168, -52],
    ],
    m.oxide,
    1.4,
    4,
  )
  if (i !== 2) serial(-62, -39, 36.6, 78, 11)
  for (const z of [-178, -147, -17]) stud(z, -40, 36, 4)
  for (const z of [70, 122]) stud(z, -22, 30.5, 3)
  plate(
    35,
    [
      [28, 34],
      [67, 10],
      [58, -22],
      [32, -38],
      [-27, -30],
      [-41, -1],
      [-29, 31],
    ],
    m.slate,
    1.1,
    4,
  )
  hatch(48, -9, 38.8, 3, 4, 13, m.inner, -0.3, 2)
  dial(10, 1, 38, 27)
  for (const z of [-24, 45]) stud(z, 17, 38.7, 4.6)
  for (let n = 0; n < 5; n++) block(-29 + n * 10, 36.5, 0, 6, 5, 56, n === 3 ? paint : m.black, 0, 1)
  if (i === 0) {
    // Star chart mounted between the split arcs.
    for (const s of [-1, 1]) {
      const reflect = (points) => points.map(([z, y]) => [z, y * s])
      facet(
        reflect([
          [-60, 29],
          [-168, 76],
          [-245, 91],
          [-362, 99],
          [-490, 57],
          [-454, 42],
          [-357, 63],
          [-255, 60],
          [-191, 36],
          [-103, 8],
        ]),
        45,
        m.slate,
        0,
        2.6,
      )
      plate(
        25,
        reflect([
          [-193, 71],
          [-244, 89],
          [-357, 95],
          [-463, 61],
          [-401, 65],
          [-327, 79],
          [-251, 69],
        ]),
        paint,
        1,
        3,
      )
      path(
        27,
        reflect([
          [-248, 79],
          [-360, 90],
          [-435, 64],
        ]),
        1.68,
        light,
      )
      for (const z of [-211, -285, -390]) stud(z, s * (z === -285 ? 86 : 71), 28, 4)
      hatch(-170, 48 * s, 25, 7, 8, 13, m.black, 0.55 * s, 4)
    }
    ring(-325, 0, 0, 100, 9, m.bronze)
    ring(-325, 0, 0, 84, 4, light)
    ring(-325, 0, 0, 57, 5, m.chrome)
    for (let j = 0; j < 12; j++) {
      const q = (j * tau) / 12
      block(-325 + Math.cos(q) * 102, Math.sin(q) * 102, 0, 17, 9, 33, j % 3 === 0 ? light : paint, q, 1.7)
    }
    path(
      0,
      [
        [-404, 65],
        [-325, 0],
        [-250, -62],
      ],
      2.8,
      m.steel,
    )
    path(
      0,
      [
        [-405, -67],
        [-325, 0],
        [-248, 57],
      ],
      2.6,
      m.black,
    )
    jewel(-325, 0, 27, light)
    dial(-199, 0, 36, 37)
    plate(
      36,
      [
        [-160, 17],
        [-132, 36],
        [-50, 35],
        [-34, 14],
        [-52, -25],
        [-149, -20],
      ],
      m.oxide,
      1.38,
      3.6,
    )
    hatch(-144, 11, 39.3, 8, 11, 21, paint, 0.3, 6)
    path(
      39.1,
      [
        [-139, 28],
        [-64, 28],
      ],
      1.8,
      m.chrome,
    )
    serial(-103, -9, 40, 77, 10, '随时随地搜打撤    /    ORBIT')
  } else if (i === 1) {
    // Braided arc sculpture with disconnected lightning strokes.
    facet(
      [
        [-91, 42],
        [-213, 60],
        [-371, 55],
        [-466, 94],
        [-502, 73],
        [-469, 48],
        [-383, 11],
        [-117, 13],
      ],
      64,
      m.oxide,
      0,
      3,
    )
    facet(
      [
        [-147, -34],
        [-273, -46],
        [-398, -38],
        [-507, -70],
        [-480, -96],
        [-393, -82],
        [-282, -93],
        [-243, -101],
      ],
      54,
      m.slate,
      0,
      3,
    )
    plate(
      34,
      [
        [-218, 53],
        [-375, 51],
        [-466, 85],
        [-493, 73],
        [-446, 47],
        [-377, 28],
        [-237, 26],
      ],
      paint,
      1.5,
      5,
    )
    plate(
      29,
      [
        [-247, -53],
        [-393, -50],
        [-476, -68],
        [-388, -66],
        [-283, -78],
        [-243, -94],
      ],
      paint,
      1.3,
      5,
    )
    path(
      38,
      [
        [-249, 36],
        [-382, 36],
        [-452, 62],
      ],
      1.7,
      light,
    )
    path(
      33,
      [
        [-276, -63],
        [-390, -57],
        [-454, -70],
      ],
      1.6,
      light,
    )
    for (const z of [-245, -325, -396]) {
      block(z, 34, 0, 14, 49, 82, m.black, 0.42, 3)
      block(z, -62, 0, 12, 39, 69, m.black, -0.26, 2)
      stud(z, 33, 42, 5)
      stud(z, -61, 36, 4)
    }
    for (let j = 0; j < 3; j++) {
      const c = 9 * j - 8
      path(
        c,
        [
          [-465, 53],
          [-414, 6 + c],
          [-385, -19],
          [-331, -13 - c],
          [-350, -32],
          [-300, -19 + c],
          [-269, 5],
        ],
        1.9,
        light,
      )
    }
    for (let j = 0; j < 4; j++) {
      const z = -205 + 40 * j
      disc(z, 0, 32, 19, 12, m.black)
      ring(z, 0, 39, 13, 2.8, paint, 0, tau, 22)
      disc(z, 0, 38, 7, 4, light)
    }
    facet(
      [
        [-161, 19],
        [-100, 63],
        [-25, 69],
        [23, 35],
        [24, 23],
      ],
      50,
      m.dark,
      0,
      2,
    )
    plate(
      29,
      [
        [-126, 34],
        [-94, 61],
        [-29, 62],
        [8, 36],
      ],
      m.tan,
      1.25,
      6,
    )
    hatch(-91, 48, 33, 10, 7, 16, m.inner, -0.3, 3)
    path(
      36.6,
      [
        [-238, 21],
        [-70, 21],
        [-56, 11],
      ],
      1.32,
      m.chrome,
    )
    path(
      37.1,
      [
        [-212, -23],
        [-99, -23],
      ],
      1.55,
      paint,
    )
  } else if (i === 2) {
    // A constellation of lanterns bundled inside a transport cage.
    facet(
      [
        [-273, 32],
        [-315, 61],
        [-408, 67],
        [-457, 37],
        [-466, -32],
        [-415, -54],
        [-319, -53],
        [-254, -25],
      ],
      80,
      m.slate,
      0,
      4,
    )
    for (let r = 0; r < 2; r++) {
      const y = -23 + r * 71
      for (let j = 0; j < 5; j++) {
        const z = -372 + j * 69 - r * 10
        disc(z, y, 0, 38, 98, m.dark, 24)
        disc(z, y, 48, 34, 7, m.bronze, 24)
        disc(z, y, 52, 29, 5, m.black, 18)
        disc(z, y, 55, 22, 6, paint, 12)
        ring(z, y, 59, 17, 2.5, light, 0, tau, 18)
        disc(z, y, 58, 11, 5, m.dark, 8)
        disc(z, y, 61, 5, 1, light, 6)
      }
    }
    facet(
      [
        [-414, 45],
        [-397, 99],
        [-77, 99],
        [-35, 49],
        [-53, 42],
        [-88, 83],
        [-373, 82],
      ],
      55,
      m.dark,
      0,
      2.2,
    )
    facet(
      [
        [-426, -22],
        [-371, -85],
        [-52, -81],
        [-35, -41],
        [-74, -59],
        [-375, -64],
      ],
      52,
      m.black,
      0,
      2.3,
    )
    for (const j of [0, 1, 2, 3]) {
      const z = -352 + j * 84
      block(z, 95, 0, 62, 16, 64, paint, 0, 3)
      block(z, -77, 0, 59, 15, 60, m.ochre, 0, 3)
      hatch(z - 21, 96, 33, 5, 9, 9, m.black, 0.39, 3.3)
    }
    plate(
      43,
      [
        [-452, 29],
        [-424, 42],
        [-405, 10],
        [-418, -33],
        [-451, -20],
      ],
      paint,
      1.5,
      4,
    )
    dial(-432, 0, 47, 18)
    plate(
      31,
      [
        [-230, -66],
        [-140, -66],
        [-130, -81],
        [-220, -83],
      ],
      m.oxide,
      1,
      5,
    )
    serial(-181, -74, 35, 68, 9)
    hatch(58, -49, 29, 5, 9, 14, m.ochre, 0.32, 3)
  } else {
    // Chasing rays with sunburst perforations and bright floating spines.
    for (let j = 0; j < 7; j++) {
      const s = j - 3
      const y = s * 34
      const length = 558 - 55 * Math.abs(s)
      const fan = (pts) => pts.map(([z, h]) => [z, h + y * (0.9 + (-z - 210) * 0.0033)])
      facet(
        fan([
          [-100, 0],
          [-252, 12],
          [-length + 36, 10],
          [-length, 0],
          [-length + 49, -10],
          [-251, -12],
        ]),
        24 - 2 * Math.abs(s),
        j % 2 ? m.bronze : m.slate,
        0,
        2,
      )
      path(
        14 - Math.abs(s),
        fan([
          [-273, 2],
          [-length + 47, 3],
        ]),
        1.9,
        j % 2 ? light : paint,
      )
      for (const x of [-1, 1])
        block(
          -length + 52,
          fan([[-length + 52, 0]])[0][1],
          x * (15 - Math.abs(s)),
          11,
          18,
          6,
          paint,
          -s * 0.11,
          1.1,
        )
    }
    facet(
      [
        [-65, 34],
        [-166, 93],
        [-223, 99],
        [-263, 76],
        [-233, 22],
        [-228, -34],
        [-257, -86],
        [-148, -76],
        [-46, -34],
      ],
      65,
      m.dark,
      0,
      3,
    )
    plate(
      35,
      [
        [-255, 66],
        [-207, 98],
        [-152, 80],
        [-207, 79],
        [-232, 42],
        [-206, -51],
        [-146, -72],
        [-244, -81],
        [-221, -37],
      ],
      paint,
      1.6,
      4,
    )
    disc(-174, 11, 0, 69, 78, m.slate, 32)
    dial(-174, 11, 40, 61)
    for (let j = 0; j < 15; j++) {
      const angle = (j * tau) / 15
      for (const s of [-1, 1])
        block(
          -174 + 69 * Math.cos(angle),
          11 + 69 * Math.sin(angle),
          s * 36,
          20,
          7,
          8,
          j % 3 === 2 ? light : paint,
          angle,
        )
    }
    hatch(-91, 9, 36, 5, 10, 39, m.tan, 0.32, 5)
    serial(-163, -66, 39, 53, 9, '随时随地搜打撤')
  }
}
