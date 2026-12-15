import { portraitPose } from './portraitPose.js'
import { mountGallery } from './galleryArt.js'
import { dressActor } from './actorSurface.js'
import { library } from './armory.js'
import { variantArt } from './collectionArt.js'
import { artwork, drawShell, drawBadge, previewDress } from './longArt.js'
import * as T from 'three'
import { PI, mesh, box, cyl, group, batch, label, project } from './render.js'

// Silhouette plates in the local yz plane let us chamfer an arbitrary drawn contour.
function plate(g, x, thick, outline, m, r = 0.001) {
  const shape = new T.Shape()
  outline.forEach(([z, y], i) => (i ? shape.lineTo(-z, y) : shape.moveTo(-z, y)))
  shape.closePath()
  const geo = new T.ExtrudeGeometry(shape, {
    depth: thick,
    bevelSize: r,
    bevelThickness: r,
    bevelSegments: 2,
    steps: 1,
  })
  geo.rotateY(PI / 2)
  if (m.userData.tile) project(geo, m.userData.tile)
  return mesh(g, geo, m, x - thick / 2)
}
function head(g, x, y, z, s, m, axis = 'x', angle = 0) {
  const sign = axis === 'x' ? Math.sign(x) : 1
  const place = (d, r, h, mat, sides = 18) =>
    cyl(
      g,
      x + (axis === 'x' ? sign * d : 0),
      y + (axis === 'y' ? d : 0),
      z + (axis === 'z' ? d : 0),
      r,
      h,
      mat,
      axis,
      sides,
    )
  place(0, s * 1.24, 0.0017, m.inner)
  place(0.0014, s, 0.0026, m.steel)
  place(0.0028, s * 0.55, 0.0004, m.inner, 6)
  const div = box(
    g,
    x + (axis === 'x' ? sign * 0.0031 : 0),
    y + (axis === 'y' ? 0.0031 : 0),
    z + (axis === 'z' ? 0.0031 : 0),
    axis === 'x' ? 0.0004 : s * 1.51,
    axis === 'y' ? 0.0003 : s * 0.21,
    axis === 'z' ? 0.0004 : axis === 'x' ? s * 1.51 : s * 0.18,
    m.dark,
  )
  div.rotation[axis] = angle
}
function arch(width, bottom, top, r) {
  const path = new T.Shape(),
    x = width / 2
  path.moveTo(-x, bottom)
  path.lineTo(-x, top - r)
  path.quadraticCurveTo(-x, top, -x + r, top)
  path.quadraticCurveTo(0, top + 0.004, x - r, top)
  path.quadraticCurveTo(x, top, x, top - r)
  path.lineTo(x, bottom)
  path.closePath()
  return path
}
export const EYE_LINE = 0.105
// The wardrobe and the player camera retain the inked illustration. Only
// the tiny animated glove interfaces are authored in the rig's coordinates.
// The view uses the same clothes and colours without imposing the wardrobe
// actor's (different) skeleton on the first-person animation.
function galleryPose(root, m, layer, gear, camera) {
  const { frame, ribbon } = layer
  const body = group(root)
  const cartridge = group(root, 0, -0.075, -0.1)
  const ink = m.slate.clone()
  ink.color.setHex(frame.grade[0])
  const shade = m.dark.clone()
  shade.color
    .setHex([0, 1, 8, 16].includes(frame.style.id) ? frame.grade[1] : frame.grade[0])
    .multiplyScalar(0.72)
  const B = (...args) => box(body, ...args)
  if (!camera) {
    plate(
      body,
      0,
      0.059,
      [
        [-0.043, -0.014],
        [0.098, -0.014],
        [0.098, -0.037],
        [-0.043, -0.037],
      ],
      ink,
      0.003,
    )
    plate(
      body,
      0,
      0.054,
      [
        [-0.033, -0.018],
        [-0.031, -0.044],
        [0.085, -0.042],
        [0.107, -0.021],
      ],
      m.dark,
      0.0027,
    )
    B(0, -0.084, 0.065, 0.043, 0.118, 0.049, m.black, 0.008).rotation.x = -0.3
    B(0, -0.067, 0.002, 0.015, 0.008, 0.082, m.dark, 0.003)
    B(0, -0.048, -0.03, 0.015, 0.046, 0.009, m.dark, 0.002).rotation.x = -0.27
    cyl(body, 0, 0.002, -0.248, 0.035, 0.145, shade, 'z', 32)
    const id = frame.style.id
    // On the lowered silhouettes the top fold crosses the wardrobe
    // glove mask. Extend the painted cuff up to its seam on the actor only.
    const cuffTop = [4, 6, 20].includes(id) ? 0.058 : 0.048
    B(0, (cuffTop + 0.032) / 2, -0.247, 0.039, cuffTop - 0.032, 0.161, ink, 0.002)
    if (gear?.frontGrip) shade.color.lerp(ink.color, 0.24 * gear.frontGrip)
    if (id === 6) B(0, -0.154, 0.087, 0.037, 0.025, 0.052, m.black, 0.002)
    if (id === 7) {
      B(0, -0.157, 0.087, 0.035, 0.023, 0.063, m.black, 0.002)
      B(0, -0.145, 0.083, 0.025, 0.021, 0.024, m.black, 0.002)
      plate(
        body,
        0,
        0.037,
        [
          [0.211, -0.106],
          [0.198, -0.107],
          [0.194, -0.146],
          [0.143, -0.161],
          [0.087, -0.155],
          [0.063, -0.159],
          [0.08, -0.174],
          [0.145, -0.177],
          [0.211, -0.155],
        ],
        ink,
        0.002,
      )
    }
    if (id === 12 || gear?.device || gear?.topRail) B(0, 0.052, -0.246, 0.022, 0.011, 0.147, ink, 0.001)
    if (id === 3) {
      plate(
        body,
        0,
        0.032,
        [
          [0.081, -0.158],
          [0.044, -0.174],
          [-0.024, -0.187],
          [-0.085, -0.172],
          [-0.101, -0.184],
          [-0.034, -0.203],
          [0.048, -0.191],
          [0.088, -0.174],
        ],
        ink,
        0.003,
      )
      B(0, -0.158, 0.074, 0.039, 0.025, 0.05, m.dark, 0.003)
      B(0, -0.145, 0.083, 0.025, 0.021, 0.024, m.black, 0.002)
    }
    if ([5, 8, 13].includes(id)) {
      plate(
        body,
        0,
        0.032,
        [
          [0.222, -0.115],
          [0.211, -0.055],
          [0.165, -0.029],
          [0.169, -0.013],
          [0.232, -0.038],
          [0.243, -0.122],
        ],
        ink,
        0.002,
      )
    }
    for (let i = 0; i < 10; i++) cyl(body, 0, 0.002, -0.196 - i * 0.014, 0.038, 0.009, shade, 'z', 36, 0.037)
    for (const k of [-1, 1]) {
      B(k * 0.033, 0.009, -0.251, 0.014, 0.023, 0.137, m.dark, 0.003)
      for (let i = 0; i < 7; i++) B(k * 0.041, 0.009, -0.203 - i * 0.017, 0.006, 0.026, 0.011, ink, 0.0016)
    }
  } else {
    if (ribbon.children.length) {
      ribbon.position.copy(cartridge.position).negate()
      cartridge.add(ribbon)
    } else {
      // The continuous silhouettes have no loose strip. Preserve their original
      // exchange animation without adding a permanent second silhouette.
      drawBadge(cartridge, m, frame.art)
      batch(cartridge)
      cartridge.userData.exchangeOnly = true
      cartridge.visible = false
    }
  }
  if (camera) {
    // The umber surface already has its own upper silhouette. Suppress the
    // duplicate generic ornament in its unpainted player view. The interface,
    // camera and selected wardrobe overlays are independent of this choice.
    const plain = frame.style.id === 1 && gear?.optic === 0
    previewDress(body, m, frame, gear, !plain)
    const { dot, lens } = displayWindow(root, body, m, gear, plain)
    return { body, cartridge, dot, lens, portrait: portraitPose(frame) }
  }
  batch(body)
  if (gear) {
    const dressing = group(root)
    // An ornament crossing the animated hand is represented by the visible
    // cuff surface. Keep both the studio and player view fully articulated.
    const outfit = gear.frontGrip ? { ...gear, frontGrip: 0 } : gear
    addStudioOverlays(dressing, m, frame.style, outfit, frame)
    dressActor(dressing, frame)
  }
  return { body, cartridge, dot: group(root), lens: null }
}

export function createVX(root, m, style, gear, camera = false) {
  const art = variantArt(artwork(style), gear)
  const layer = mountGallery(root, m, style, gear, camera ? 'view' : true)
  if (layer) return galleryPose(root, m, layer, gear, camera)
  const displaySpan = art.span
  const code = style?.code || library[0].code
  const body = group(root),
    { dark, slate, chrome, inner, steel, black, bronze, sand, tan, ochre, oxide } = m
  const B = (...a) => box(body, ...a),
    C = (...a) => cyl(body, ...a)
  // A stepped graphite shell with recessed panels, asymmetric castings and a contrasting serial plate.
  plate(
    body,
    0,
    0.059,
    [
      [-0.153, -0.019],
      [-0.154, 0.026],
      [-0.137, 0.037],
      [0.102, 0.037],
      [0.128, 0.025],
      [0.141, -0.015],
      [0.099, -0.037],
      [-0.115, -0.037],
    ],
    slate,
    0.003,
  )
  plate(
    body,
    0,
    0.054,
    [
      [-0.149, -0.014],
      [-0.143, -0.077],
      [-0.047, -0.075],
      [-0.031, -0.044],
      [0.085, -0.042],
      [0.111, -0.02],
      [0.113, -0.012],
    ],
    dark,
    0.0027,
  )
  C(0, 0.017, -0.009, 0.026, 0.316, slate, 'z', 36)
  const edge = displaySpan * 0.001 - 0.005
  B(0, 0.039, (0.133 - edge) / 2, 0.044, 0.011, 0.133 + edge, dark, 0.002)
  for (let i = 0; i < Math.floor((displaySpan + 125) / 12.4); i++) {
    const z = 0.128 - i * 0.0124
    B(0, 0.049, z, 0.042, 0.008, 0.0074, slate, 0.0014)
    if (i % 4 === 0) B(0, 0.05315, z, 0.007, 0.0003, 0.002, m.steel)
  }
  drawShell(body, m, art, gear)
  for (const side of [-1, 1]) {
    const k = side
    B(k * 0.03, 0.008, 0.022, 0.007, 0.032, 0.137, dark, 0.004)
    B(k * 0.034, 0.009, 0.026, 0.0025, 0.024, 0.125, oxide, 0.002)
    B(k * 0.035, 0.009, 0.024, 0.0019, 0.018, 0.117, inner, 0.001)
    B(k * 0.036, 0.01, 0.019, 0.001, 0.01, 0.103, slate, 0.0005)
    B(k * 0.031, -0.009, 0.003, 0.005, 0.004, 0.226, steel, 0.001)
    plate(
      body,
      k * 0.032,
      0.003,
      [
        [-0.138, -0.024],
        [-0.134, -0.068],
        [-0.056, -0.067],
        [-0.04, -0.025],
      ],
      slate,
      0.0013,
    )
    B(k * 0.032, -0.041, -0.055, 0.007, 0.031, 0.01, dark, 0.0012).rotation.x = 0.32
    B(k * 0.035, -0.023, -0.057, 0.006, 0.019, 0.025, black, 0.0015)
    for (let j = 0; j < 5; j++) B(k * 0.039, -0.03 + 0.0032 * j, -0.057, 0.002, 0.0016, 0.022, steel)
    for (let [y, z, r] of [
      [-0.029, -0.101, 0.0045],
      [-0.023, 0.065, 0.005],
      [0.018, 0.101, 0.004],
      [-0.002, -0.129, 0.0056],
      [0.022, -0.051, 0.0031],
      [0.022, 0.082, 0.0027],
    ])
      head(body, k * 0.034, y, z, r, m, 'x', z * 17)
    C(k * 0.033, -0.022, 0.022, 0.009, 0.007, inner, 'x', 22)
    C(k * 0.037, -0.022, 0.022, 0.007, 0.005, steel, 'x', 22)
    B(k * 0.04, -0.019, 0.009, 0.006, 0.007, 0.029, black, 0.002).rotation.x = 0.27
    B(k * 0.034, -0.034, 0.012, 0.0015, 0.002, 0.006, ochre)
    for (let i = 0; i < 4; i++) B(k * 0.036, 0.022, 0.042 + i * 0.004, 0.001, 0.002, 0.002, steel)
    B(k * 0.035, 0.032, 0.121, 0.014, 0.013, 0.036, inner, 0.003)
    B(k * 0.047, 0.035, 0.132, 0.027, 0.013, 0.019, slate, 0.003).rotation.y = k * 0.25
    B(k * 0.053, 0.036, 0.142, 0.018, 0.005, 0.006, steel, 0.001)
    for (let i = 0; i < 5; i++) B(k * (0.042 + i * 0.004), 0.034, 0.143, 0.0017, 0.009, 0.003, black)
    head(body, k * 0.039, 0.043, 0.131, 0.004, m, 'y', k * 0.48)
    B(k * 0.032, 0.026, -0.09, 0.002, 0.006, 0.05, dark, 0.001)
    B(k * 0.033, 0.026, -0.09, 0.0006, 0.003, 0.041, bronze)
  }
  label(body, -0.0347, -0.052, -0.097, 0.065, 0.011, code, '#c3c5bd', null, -PI / 2)
  label(body, -0.0347, -0.062, -0.097, 0.055, 0.004, '随时随地搜打撤', '#adaba3', null, -PI / 2)
  label(body, -0.0364, 0.01, 0.022, 0.067, 0.007, code, '#e1ded3', null, -PI / 2)
  label(body, 0.0365, 0.01, 0.02, 0.076, 0.008, code, '#dddacf', null, PI / 2)
  for (let k = 0; k < 3; k++)
    B(-0.035, -0.037, -0.129 + k * 0.007, 0.001, 0.011, 0.0038, k === 2 ? m.enamel : ochre).rotation.x = 0.36
  const trim = {
    rifle: [m.oxide, sand, slate, m.black],
    smg: [m.dark, slate, m.sand, m.oxide],
    marksman: [m.tan, m.bronze, m.oxide, m.dark],
    sniper: [slate, m.sand, m.dark, m.oxide],
    shotgun: [m.bronze, m.tan, m.sand, m.tan],
    lmg: [m.oxide, m.sand, m.dark, m.oxide],
  }[art.family][art.index]
  // The forward casing has a continuous ribbed silhouette, with actual gaps between the outer flanges.
  C(0, 0.002, -0.234, 0.024, 0.205, dark, 'z', 32)
  for (let [z, r, h, v] of [
    [-0.158, 0.037, 0.019, inner],
    [-0.17, 0.038, 0.009, steel],
    [-0.184, 0.036, 0.023, bronze],
    [-0.261, 0.035, 0.145, trim],
  ]) {
    C(0, 0.002, z, r, h, v, 'z', 32)
  }
  for (let i = 0; i < 10; i++) C(0, 0.002, -0.196 - i * 0.014, 0.038, 0.009, trim, 'z', 36, 0.037)
  for (let k of [-1, 1]) {
    B(k * 0.033, 0.009, -0.251, 0.014, 0.023, 0.137, dark, 0.003)
    for (let i = 0; i < 7; i++) B(k * 0.041, 0.009, -0.203 - i * 0.017, 0.006, 0.026, 0.011, slate, 0.0016)
    for (let z of [-0.183, -0.326]) head(body, k * 0.04, 0.009, z, 0.005, m)
    B(k * 0.026, 0.031, -0.246, 0.009, 0.009, 0.153, oxide, 0.0015)
    for (let i = 0; i < 8; i++) B(k * 0.03, 0.031, -0.205 - i * 0.016, 0.002, 0.005, 0.012, inner, 0.0008)
  }
  B(0, -0.084, 0.065, 0.043, 0.118, 0.049, black, 0.008).rotation.x = -0.3
  for (const k of [-1, 1])
    label(body, 0.02155 * k, -0.09, 0.067, 0.024, 0.008, code, '#867e6c', null, k * PI * 0.5).rotation.order =
      'YXZ'
  B(0, -0.067, 0.002, 0.015, 0.008, 0.082, dark, 0.003)
  B(0, -0.048, -0.03, 0.015, 0.046, 0.009, dark, 0.002).rotation.x = -0.27
  const { dot, lens } = displayWindow(root, body, m, gear)
  const cartridge = group(root, 0, -0.075, -0.1)
  drawBadge(cartridge, m, art)
  batch(cartridge)
  if (gear?.mag) cartridge.scale.set(1 + gear.mag * 0.045, 1 + gear.mag * 0.12, 1 + gear.mag * 0.04)
  return { body, cartridge, dot, lens }
}

export function addStudioOverlays(root, m, style, gear, frame) {
  if (!gear || frame.small) return
  const body = group(root)
  previewDress(body, m, frame, gear)
  if (gear.optic) {
    const { dot } = displayWindow(root, body, m, gear)
    dot.removeFromParent()
  } else batch(body)
}

function displayWindow(root, body, m, gear, plain = false) {
  const { black, dark, slate, steel, inner, ochre, oxide } = m
  const B = (...a) => box(body, ...a),
    C = (...a) => cyl(body, ...a)
  const optic = gear?.optic
  const bare = optic === 0
  const compact = optic === 1 || optic === 5
  const magnified = optic === 3 || optic === 4 || optic === 6
  const center = -0.012
  if (bare) {
    if (!plain) {
      B(0, 0.062, 0.05, 0.058, 0.012, 0.036, black, 0.002)
      for (const side of [-1, 1]) {
        B(side * 0.023, 0.074, 0.05, 0.011, 0.019, 0.026, slate, 0.002)
        B(side * 0.023, 0.078, 0.064, 0.006, 0.003, 0.002, steel)
      }
    }
  } else if (magnified) {
    B(0, 0.057, center, 0.062, 0.014, 0.13, black, 0.002)
    for (const side of [-1, 1]) {
      B(0.034 * side, 0.062, center, 0.012, 0.028, 0.106, steel, 0.003)
      B(0.043 * side, 0.083, center, 0.012, 0.03, 0.049, dark, 0.002)
    }
  } else {
    // Open, coated frame. Only the holographic variant uses the full hood.
    B(0, 0.058, center, 0.071, 0.013, 0.115, black, 0.002)
    B(0, 0.069, center - 0.012, 0.067, 0.018, 0.077, slate, 0.004)
    B(0, 0.075, center + 0.006, 0.061, 0.013, 0.057, dark, 0.002)
    B(0, 0.075, center + 0.024, 0.052, 0.012, 0.025, black, 0.004)
    B(0, 0.076, center + 0.036, 0.039, 0.005, 0.002, inner, 0.001)
    if (compact) {
      const wide = optic === 5
      const outer = arch(wide ? 0.089 : 0.072, 0.075, wide ? 0.142 : 0.135, wide ? 0.016 : 0.021)
      outer.holes.push(arch(wide ? 0.078 : 0.061, 0.081, wide ? 0.136 : 0.129, wide ? 0.014 : 0.018))
      const geo = new T.ExtrudeGeometry(outer, {
        depth: wide ? 0.021 : 0.014,
        bevelThickness: 0.00065,
        bevelSize: 0.00055,
        bevelSegments: 2,
        curveSegments: 16,
      })
      project(geo, 0.17)
      mesh(body, geo, black, 0, 0, center)
      for (const side of [-1, 1]) head(body, side * 0.031, 0.069, center + 0.033, 0.005, m, 'z', 0.45)
    } else {
      for (const [z, w, top, r, thick, material] of [
        [-0.013, 0.078, 0.137, 0.013, 0.024, slate],
        [-0.018, 0.08, 0.138, 0.014, 0.005, dark],
        [0.012, 0.077, 0.136, 0.013, 0.004, steel],
        [0.016, 0.074, 0.134, 0.012, 0.003, black],
      ]) {
        const edge = arch(w, 0.069, top, r)
        edge.holes.push(arch(0.064, 0.08, 0.13, 0.009))
        const geo = new T.ExtrudeGeometry(edge, {
          depth: thick,
          bevelSize: 0.00065,
          bevelThickness: 0.0007,
          bevelSegments: 2,
          curveSegments: 10,
        })
        project(geo, 0.185)
        mesh(body, geo, material, 0, 0, center + z)
      }
      for (const k of [-1, 1]) {
        B(k * 0.038, 0.064, center, 0.012, 0.027, 0.109, dark, 0.003)
        B(k * 0.041, 0.066, center, 0.009, 0.017, 0.1, slate, 0.002)
        for (const z of [-0.033, 0.031]) head(body, k * 0.046, 0.066, center + z, 0.0064, m, 'x', 0.8 * k)
        B(k * 0.032, 0.079, center - 0.005, 0.013, 0.025, 0.049, dark, 0.003)
        B(k * 0.025, 0.067, center + 0.048, 0.009, 0.015, 0.019, inner, 0.002)
        head(body, k * 0.023, 0.064, center + 0.057, 0.0037, m, 'z', 0.5)
        B(k * 0.022, 0.073, center + 0.046, 0.006, 0.002, 0.004, ochre)
        C(k * 0.041, 0.094, center, 0.008, 0.006, black, 'x', 20)
        C(k * 0.045, 0.094, center, 0.0068, 0.003, oxide, 'x', 20)
        B(k * 0.047, 0.094, center, 0.001, 0.002, 0.008, steel)
      }
      label(body, -0.046, 0.066, center, 0.039, 0.008, '随时随地搜打撤', '#deded9', null, -PI / 2)
      label(body, 0, 0.069, center + 0.044, 0.027, 0.005, '17', '#bcbdbb')
    }
  }
  if (!plain) {
    // Rear accents that remain legible when the camera is aligned.
    B(0, 0.053, 0.095, 0.051, 0.009, 0.043, dark, 0.002)
    B(0, 0.058, 0.095, 0.036, 0.006, 0.035, slate, 0.001)
    C(0, 0.062, 0.095, 0.013, 0.003, inner, 'y', 24)
    C(0, 0.064, 0.095, 0.01, 0.003, oxide, 'y', 24)
    head(body, 0, 0.065, 0.095, 0.0052, m, 'y', 0.49)
    for (const k of [-1, 1]) B(0.016 * k, 0.058, 0.111, 0.007, 0.002, 0.006, steel, 0.0004)
  }
  batch(body)
  let lens = null
  if (!bare) {
    const glass = new T.MeshPhysicalMaterial({
      color: 0x467381,
      transparent: true,
      opacity: 0.145,
      depthWrite: false,
      metalness: 0.31,
      roughness: 0.11,
      clearcoat: 1,
      clearcoatRoughness: 0.065,
      side: T.DoubleSide,
      envMapIntensity: 1.25,
    })
    const opening = magnified
      ? new T.CircleGeometry(0.035, 48)
      : new T.ShapeGeometry(
          arch(optic === 5 ? 0.078 : optic === 1 ? 0.061 : 0.065, 0.08, optic === 5 ? 0.136 : 0.13, 0.012),
          16,
        )
    lens = mesh(root, opening, glass, 0, magnified ? EYE_LINE : 0, center)
    lens.renderOrder = 2
  }
  const dot = group(root, 0, EYE_LINE, center + 0.01)
  const red = new T.MeshBasicMaterial({
    color: bare ? new T.Color(1.6, 1.64, 1.57) : new T.Color(6, 0.064, 0.009),
    transparent: true,
    depthWrite: false,
  })
  mesh(dot, new T.CircleGeometry(bare ? 0.00065 : compact ? 0.00118 : 0.00089, 24), red)
  if (!bare && !compact && !magnified)
    for (let i = 0; i < 4; i++) {
      const tick = mesh(
        dot,
        new T.RingGeometry(0.0058, 0.0063, 22, 1, (PI * i) / 2 + 0.34, PI * 0.5 - 0.68),
        red,
      )
      tick.renderOrder = 10
    }
  dot.children[0].renderOrder = 10
  return { dot, lens }
}
