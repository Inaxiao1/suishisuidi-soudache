import { rigId } from './content/armoryExpansion.js'
import { equipment } from './content/equipment.js'
// Nonfunctional game artwork. Every shape is in a unit box. Its placement
// uses only Spillway's art frame and never consumes simulation parameters.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { actorSurface, trimFurniture } from './actorSurface.js'
import { surfaceCharts } from './surfaceCharts.js'
import { galleryMesh } from './galleryArchive.js'
import { stockSeam } from './attachments/stockProfile.js'
import { gripSeat, variantArt } from './collectionArt.js'
import { artwork } from './longArt.js'

const V = T.Vector3
// Art direction. Vertical alignment and colour grade are independent of IDs
// used by commerce. The off-white neutral is kept for studio reflections.
const graphite = 0x424448
const swatches = [
  [0x393c41, 0x33373b, 0.71],
  [0x3b3c3d, 0x754733, 0.77],
  [0x3b3f3d, 0x56564d, 0.69],
  [0x383b36, 0x353932, 0.76],
  [0x292c2d, 0x282b2e, 0.75],
  [0x2c3033, 0x393838, 0.72],
  [0x303338, 0x42433f, 0.71],
  [0x29292b, 0x353638, 0.74],
  [0x444740, 0x515241, 0.57],
  [0x323737, 0x3e4036, 0.59],
  [0x34383b, 0x5c5445, 0.55],
  [0x585859, 0x3b4041, 0.65],
  [0x333639, 0x484949, 0.72],
  [0x393b3c, 0x653825, 0.74],
  [0x383b3e, 0x684330, 0.54],
  [0x38393a, 0x414434, 0.56],
  [0x34373c, 0x583824, 0.75],
  [0x393d3f, 0x414343, 0.74],
  [0x373b3b, 0x4a4842, 0.78],
  [0x313536, 0x77462e, 0.79],
  [0x393a3d, 0x6c5c46, 0.69],
  [0x383a3c, 0x4c493f, 0.77],
  [0x444644, 0x434340, 0.72],
  [0x3d4144, 0x5e3526, 0.75],
  null,
  null,
  null,
  null,
  [0x353637, 0x2e302e, 0.78],
  [0x38393b, 0x654028, 0.78],
  [0x525451, 0x2b2c2a, 0.73],
  [0x777774, 0x4a2c22, 0.71],
]
// Independent surface finishes for designs sharing an animation rig.
// Coated alloys, polymer furniture and stained wood receive different grades.
const finishes = {
  36: [0x34383c, 0x292a2c],
  37: [0x757478, 0x713d28],
  38: [0x323438, 0x242626],
  39: [0x444446, 0x7b482d],
  41: [0x292d31, 0x282b2a],
  42: [0x353336, 0x804328],
  43: [0x383a40, 0x2b2d31],
  45: [0x6c6250, 0x8b7a5d],
  47: [0x303438, 0x383b3d],
  48: [0x887b66, 0x73644f],
  49: [0x383c3b, 0x414235],
  50: [0x3b403f, 0x292d2c],
  52: [0x363636, 0x312e2a],
  53: [0x3b3e40, 0x393a39],
  55: [0x373839, 0x393737],
  57: [0x786957, 0x857259],
  59: [0x7c725f, 0x9a876e],
  60: [0x907f61, 0x766345],
  61: [0x393c3e, 0x292b2c],
  62: [0x333639, 0x26292d],
  63: [0x404449, 0x684630],
  64: [0x333637, 0x2c2d2e],
  70: [0x383b3f, 0x79432b],
  71: [0x35393e, 0x27292b],
  74: [0x706653, 0x695f4f],
  76: [0x404344, 0x77422f],
  77: [0x3b3937, 0x81462c],
  79: [0x35383b, 0x26292a],
  80: [0x595b5c, 0x834c30],
  82: [0x383b39, 0x434d3c],
  83: [0x393e42, 0x454442],
  84: [0x303438, 0x494f45],
}
const frames = new Map()
const ribbons = new WeakMap()
function motionBounds(shape) {
  if (!ribbons.has(shape)) {
    let top = -1,
      min = 65535,
      max = 0
    for (const { region, points } of shape.layers) {
      if (region !== 1) continue
      for (let i = 0; i < points.length; i += 4) {
        top = Math.max(top, points[i + 1])
        min = Math.min(min, points[i])
        max = Math.max(max, points[i])
      }
    }
    ribbons.set(shape, top < 0 ? null : { top: top / 65535, cx: (min + max) / 131070 })
  }
  return ribbons.get(shape)
}
export function studioFrame(style, gear, actor = false) {
  const rig = equipment.library[rigId(style?.id)] ?? style
  const shape = galleryMesh(style?.id),
    grade = finishes[style?.id] ? [...finishes[style.id], swatches[rig.id][2]] : swatches[rig?.id]
  if (!shape || !grade) return null
  const mark = shape.mark
  const small = style.slot === 'sidearm'
  const base = artwork(rig)
  const art = variantArt(base, gear)
  if (actor) {
    // A costume follows the wrist animation without stretching either arm.
    art.nose = base.nose
    art.tail = base.tail
  }
  const width = small ? [0.222, 0.254, 0.245, 0.303][rig.index] : (art.nose + base.tail) * 0.001
  // Replacing the heel must never stretch the receiver or move the hand.
  const x = small ? width * 0.5 : base.tail * 0.001
  const height = small || mark ? width * shape.h : T.MathUtils.clamp(width * shape.h, 0.19, 0.334)
  const depth = small ? width * shape.depth : T.MathUtils.clamp(width * shape.depth, 0.045, 0.105)
  // Register the moving band at its upper seam before any camera or
  // character transforms. The draft, thumbnails and animated view agree.
  const band = gear?.mag || gear?.magwell ? motionBounds(shape) : null
  const variant = band && gear?.mag ? Math.max(0, Math.min(3, gear.mag)) : 0
  const stretch = small ? 1 : width / ((base.nose + base.tail) * 0.001)
  const stockCut = gear?.stock && !small ? Math.max(0.066, x - width * stockSeam(style, rig)) : undefined
  const frame = {
    stockCut,
    shape,
    style,
    rig,
    grade,
    mark,
    art,
    base,
    width,
    height,
    x,
    depth,
    small,
    band,
    variant,
    stretch,
  }
  if (gear?.frontGrip && !small && !actor) frame.gripSeat = gripSeat(base, gear, frame)
  return frame
}

function paintedMaterial(m, { style, grade, small, mark }, pigment) {
  const [main, trim] = grade
  const wood = pigment === 'Wood' || pigment === 'DarkWood'
  const glass = pigment === 'Glass'
  const soft = pigment === 'Black' || pigment === 'Black2'
  const accent = pigment === 'LightMetal' || pigment === 'Grey'
  const grain = style.id !== 0 && (pigment === 'MainLight' || pigment === 'Main' || pigment === 'Green')
  const base = wood
    ? trim
    : ({
        Black: 0x1f2225,
        Black2: 0x2b2d30,
        MainLight: main,
        MainDark: 0x17191b,
        Main: trim,
        DarkMetal: 0x292d31,
        Green: 0x48513c,
        Grey: 0x787672,
        Metal: main,
        LightMetal: 0x777777,
        Glass: 0x1d3438,
      }[pigment] ?? graphite)
  const mat = m.slate.clone()
  mat.color.setHex(base).multiplyScalar(wood ? (pigment === 'DarkWood' ? 0.77 : 1.01) : soft ? 1.1 : 1.125)
  mat.side = T.DoubleSide
  mat.roughness = glass ? 0.15 : wood ? 0.5 : soft ? 0.74 : grain ? 0.63 : accent ? 0.36 : 0.46
  mat.metalness = glass ? 0.58 : wood ? 0.045 : soft ? 0.025 : grain ? 0.11 : accent ? 0.8 : 0.68
  mat.bumpScale = glass ? 0 : soft ? 0.000068 : wood ? 0.000025 : 0.000019
  mat.userData.foil = wood ? 1.3 : soft ? 3.15 : accent ? 1.88 : 1
  mat.userData.surface = wood ? 'wood' : glass ? 'glass' : soft ? 'rubber' : grain ? 'resin' : 'alloy'
  mat.userData.artMatte = mat.roughness
  mat.userData.studioId = style.id
  mat.userData.studioSmall = small
  mat.userData.stamp = mark
    ? mark.slice(1)
    : small
      ? [0.52, 0.835, 0.48, 0.142]
      : [0.436, grade[2], 0.116, 0.086]
  return mat
}
// Triangle-space edge distance. Ignore diagonals between coplanar faces so the
// brushed highlight follows the contour, even on a low resolution display.
function surfaceGeometry(layer, frame) {
  const { points, indices } = layer
  const { width, x, height, depth, grade, small } = frame
  const ribbon = layer.region === 1 && frame.band
  const dy = frame.variant * (frame.rig.id === 7 ? 0.033 : 0.085)
  const vertex = [],
    keys = [],
    joined = new Map(),
    faces = [],
    edges = new Map()
  const normal = new V(),
    aux = new V()
  for (let i = 0; i < points.length; i += 4) {
    const u = points[i] / 65535,
      v = points[i + 1] / 65535,
      w = points[i + 2] / 65535
    const px = ribbon ? u + (u - ribbon.cx) * frame.variant * 0.028 : u
    const py = ribbon ? v + (v - ribbon.top) * dy : v
    const coordinate = new V(
      (w - 0.5) * depth * (ribbon ? 1 + frame.variant * 0.034 : 1),
      (py - (frame.mark?.[0] ?? grade[2])) * height,
      x - px * width,
    )
    vertex.push(coordinate)
    // A numeric key preserves the three 16-bit page coordinates exactly.
    const key = points[i] * 4294967296 + points[i + 1] * 65536 + points[i + 2]
    if (!joined.has(key)) joined.set(key, joined.size)
    keys.push(joined.get(key))
  }
  const edgeKey = (a, b) => Math.min(a, b) * 65536 + Math.max(a, b)
  for (let j = 0; j < indices.length; j += 3) {
    const order = [indices[j], indices[j + 1], indices[j + 2]]
    const a = vertex[order[0]],
      b = vertex[order[1]],
      c = vertex[order[2]]
    normal.subVectors(b, a).cross(aux.subVectors(c, a))
    const area = normal.length()
    if (area < 1e-13) continue
    const face = { order, normal: normal.clone().normalize(), area, sides: [] }
    faces.push(face)
    for (let n = 0; n < 3; n++) {
      const i = order[(n + 1) % 3],
        k = order[(n + 2) % 3]
      const key = edgeKey(keys[i], keys[k])
      let shared = edges.get(key)
      if (!shared) {
        shared = []
        edges.set(key, shared)
      }
      shared.push(face)
      face.sides.push({ shared, len: vertex[i].distanceTo(vertex[k]) })
    }
  }
  // Authored hardware already includes all the recesses and pin heads.
  // A generic panel chart would print spurious cutouts under controls.
  if (frame.style.id !== 0 && frame.style.id !== 1) surfaceCharts(faces, vertex, small)
  // Size the output once. Positions and UVs stay full precision. Unit vectors,
  // edge weights and print coordinates use normalized attributes on WebGL 2.
  const count = faces.length * 3
  const pos = new Float32Array(count * 3),
    normals = new Int16Array(count * 3)
  const edge = new Uint16Array(count * 3),
    uv = new Float32Array(count * 2)
  const shade = new Uint8Array(count),
    layout = new Uint16Array(count * 2)
  const panels = new Int16Array(count * 4)
  const sectors = Array.from({ length: joined.size }, () => [])
  for (const face of faces) {
    face.weight = Math.min(0.003, Math.sqrt(face.area))
    for (const i of face.order) sectors[keys[i]].push(face)
  }
  let cursor = 0
  const grain = small ? 10.5 : 5.1
  // Keep turned facets continuous, but preserve narrow planar highlights.
  // Broad curve strips in the wood and cloth have a gentler transition.
  const crease = /Wood|Black/.test(layer.pigment) ? 0.808 : 0.878
  for (const face of faces) {
    const n = face.normal
    const xx = Math.abs(n.x),
      yy = Math.abs(n.y),
      zz = Math.abs(n.z)
    const threshold = Math.max(xx, yy, zz) > 0.99997 ? 0.999 : crease
    const top = yy > Math.max(xx, zz)
    const flat = face.sides.map(({ shared }) =>
      shared.some((other) => other !== face && n.dot(other.normal) > 0.955),
    )
    for (let t = 0; t < 3; t++) {
      const index = face.order[t],
        p = vertex[index]
      const i = cursor++,
        o = i * 3,
        u = i * 2
      pos[o] = p.x
      pos[o + 1] = p.y
      pos[o + 2] = p.z
      const smooth = aux.set(0, 0, 0)
      for (const other of sectors[keys[index]])
        if (other.normal.dot(n) > threshold) smooth.addScaledVector(other.normal, other.weight)
      smooth.normalize()
      normals[o] = Math.round(32767 * smooth.x)
      normals[o + 1] = Math.round(32767 * smooth.y)
      normals[o + 2] = Math.round(32767 * smooth.z)
      if (face.chart) {
        const coords = face.chart.coords(p)
        for (let j = 0; j < 4; j++) panels[i * 4 + j] = Math.round(coords[j] * 32)
      }
      uv[u] = (top || xx > zz ? -p.z : p.x) * grain
      uv[u + 1] = (top ? p.x : p.y) * grain
      shade[i] = Math.round(points[index * 4 + 3] / 257)
      layout[u] = points[index * 4]
      layout[u + 1] = points[index * 4 + 1]
      for (let j = 0; j < 3; j++)
        edge[o + j] = flat[j]
          ? 65535
          : j === t
            ? Math.min(65535, Math.round((65535 * face.area) / face.sides[j].len))
            : 0
    }
  }
  const geo = new T.BufferGeometry()
  for (const [k, arr, length, normalized = false] of [
    ['position', pos, 3],
    ['normal', normals, 3, true],
    ['uv', uv, 2],
    ['artOcclusion', shade, 1, true],
    ['artEdge', edge, 3, true],
    ['artLayout', layout, 2, true],
    ['artChart', panels, 4],
  ])
    geo.setAttribute(k, new T.BufferAttribute(arr, length, normalized))
  geo.computeBoundingBox()
  return geo
}
// Costume registration for the common animation skeleton. All values are
// art offsets measured on our actor. The studio and camera keep the original.
const costumeFit = new Map([
  [3, [0.156, 0.896]],
  [5, [-0.052, 1]],
  [6, [0.122, 1]],
  [7, [0.17, 1.402]],
  [8, [0.015, 1]],
  [10, [-0.021, 1]],
  [11, [-0.03, 1]],
  [12, [-0.047, 1]],
  [13, [-0.102, 1]],
  [14, [-0.054, 1]],
  [15, [-0.069, 1]],
  [16, [-0.046, 1]],
  [18, [-0.039, 1]],
  [19, [-0.046, 1]],
  [20, [-0.038, 1]],
  [22, [-0.042, 1]],
])
function geometryFor(frame, posed) {
  let seam = frame.stockCut
  if (posed && costumeFit.has(frame.rig.id)) {
    const [bias, scale] = costumeFit.get(frame.rig.id)
    frame.registration = { offset: bias + frame.x * (1 - scale), scale }
    if (seam !== undefined) seam = seam * scale + frame.registration.offset
    frame = { ...frame, x: frame.x + bias, width: frame.width * scale }
  }
  const cutGrip = frame.gripSeat?.replaces
  const grip = cutGrip
    ? { start: -(frame.gripSeat.z - 27) * 0.001, height: -frame.gripSeat.depth * 0.001 }
    : undefined
  const key =
    frame.style.id +
    ':' +
    frame.x +
    ':' +
    frame.width +
    ':' +
    frame.variant +
    ':' +
    posed +
    ':' +
    seam +
    ':' +
    cutGrip
  const cached = frames.get(key)
  if (cached?.source === frame.shape) {
    frames.delete(key)
    frames.set(key, cached)
    return cached.data
  }
  const data = frame.shape.layers.map((l) => {
    let raw = surfaceGeometry(l, frame)
    const overlapsStock = seam !== undefined && raw.boundingBox.max.z > seam
    const overlapsGrip = grip && raw.boundingBox.min.z < grip.start && raw.boundingBox.min.y < grip.height
    if ((overlapsStock || overlapsGrip) && l.region !== 1) {
      const trimmed = trimFurniture(raw, seam, grip)
      raw.dispose()
      raw = trimmed
    }
    if (!posed) return raw
    const ends = actorSurface(raw, l.region, frame.rig.id)
    raw.dispose()
    return ends
  })
  if (frames.size >= 7) frames.delete(frames.keys().next().value)
  frames.set(key, { source: frame.shape, data })
  return data
}
export function mountGallery(root, m, style, gear, posed = false) {
  const frame = studioFrame(style, gear, posed === true)
  if (!frame) return null
  const body = new T.Group()
  body.name = 'GalleryProp-' + style.id
  root.add(body)
  const shapes = geometryFor(frame, posed === true)
  const ribbon = new T.Group()
  ribbon.name = 'GalleryMotion-' + style.id
  const batches = new Map()
  for (const [i, layer] of frame.shape.layers.entries()) {
    const carryHandle = style.id === 41 || style.id === 43
    if (layer.region === 2 && (gear?.optic || (posed === 'view' && !carryHandle))) continue
    if (!shapes[i].attributes.position.count) continue
    const animated = layer.region === 1 && posed === 'view'
    const key = layer.pigment + (animated ? '/animated' : '')
    if (!batches.has(key))
      batches.set(key, { pigment: layer.pigment, owner: animated ? ribbon : body, parts: [] })
    batches.get(key).parts.push(shapes[i])
  }
  // Merge static paint of the same colour. Each instance still owns its
  // buffers and shader so disposal in one view cannot affect another.
  for (const { pigment, owner, parts } of batches.values()) {
    const geometry = parts.length === 1 ? parts[0].clone() : mergeGeometries(parts)
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    const object = new T.Mesh(geometry, paintedMaterial(m, frame, pigment))
    object.castShadow = object.receiveShadow = true
    owner.add(object)
  }
  return { body, frame, ribbon }
}
