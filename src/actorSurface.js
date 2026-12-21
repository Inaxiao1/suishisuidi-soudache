// Preserve the wardrobe artwork everywhere except the two small contact
// regions occupied by animated gloves. A clip vertex carries barycentric
// weights in its source triangle, so UVs, grain and AO stay aligned. Loose
// illustration layers are registered as rigid pieces before this pass.
import * as T from 'three'

const gloveL = [
  [-1, 2, -0.31],
  [1, 2, -0.179],
  [-1, 1, -0.093],
  [1, 1, 0.056],
]
const drape = [
  [-1, 2, -0.32],
  [1, 2, -0.166],
  [1, 1, 0.056],
]
const gloveR = [
  [-1, 2, -0.057],
  [1, 2, 0.19],
  [1, 1, -0.019],
  [1, 1, -0.017, 0.22],
]
const below = [...gloveR, [-1, 1, -0.154]]
function distance(v, [sign, axis, limit, slope = 0]) {
  return sign * (v[axis] - limit + slope * v[2])
}
function clip(poly, region, emit) {
  for (const plane of region) {
    const inside = [],
      outside = []
    let a = poly.at(-1),
      da = distance(a, plane)
    for (const b of poly) {
      const db = distance(b, plane)
      if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
        const t = da / (da - db)
        const split = a.map((c, j) => c + t * (b[j] - c))
        outside.push(split)
        inside.push(split)
      }
      if (db <= 0) inside.push(b)
      if (db >= 0) outside.push(b)
      a = b
      da = db
    }
    if (outside.length >= 3) emit(outside)
    if (inside.length < 3) return
    poly = inside
  }
}
// A replacement stock is clipped at its own seam before either glove is
// considered. Use the same interpolator for normals, AO and all UV charts.
export function trimFurniture(geometry, seam, grip) {
  const stock = seam === undefined ? null : [[-1, 2, seam]]
  const front = grip && [
    [1, 2, grip.start],
    [1, 1, grip.height],
  ]
  return actorSurface(geometry, 0, 0, { stock, front, seam, grip })
}
export function actorSurface(geometry, region, style, cuts) {
  const attrs = Object.entries(geometry.attributes),
    p = geometry.attributes.position
  const outputs = attrs.map(() => [])
  const leftCuff = region === 3 ? drape : style === 3 ? gloveL.filter((_, i) => i !== 2) : gloveL
  const rightCuff = style === 7 || (style === 6 && region === 1) ? below : gloveR
  const v = (i, u, w) => [p.getX(i), p.getY(i), p.getZ(i), u, w]
  const write = (i, [x, y, z, b, c]) => {
    for (let j = 0; j < attrs.length; j++) {
      const [key, { array, itemSize: n }] = attrs[j],
        out = outputs[j]
      if (key === 'position') {
        out.push(x, y, z)
        continue
      }
      for (let k = 0; k < n; k++) {
        const a = i * n + k
        out.push(array[a] * (1 - b - c) + array[a + n] * b + array[a + 2 * n] * c)
      }
    }
  }
  const copy = (i) => {
    for (let j = 0; j < attrs.length; j++) {
      const { array, itemSize: n } = attrs[j][1],
        out = outputs[j]
      for (let a = i * n; a < (i + 3) * n; a++) out.push(array[a])
    }
  }
  for (let i = 0; i < p.count; i += 3) {
    const a = p.getZ(i),
      b = p.getZ(i + 1),
      c = p.getZ(i + 2)
    const min = Math.min(a, b, c),
      max = Math.max(a, b, c)
    const lo = Math.min(p.getY(i), p.getY(i + 1), p.getY(i + 2))
    const hi = Math.max(p.getY(i), p.getY(i + 1), p.getY(i + 2))
    if (cuts) {
      const { stock, front, seam, grip } = cuts
      const rearCut = stock && max > seam
      const frontCut = front && min < grip.start && lo < grip.height
      if (!rearCut && !frontCut) copy(i)
      else {
        const poly = [v(i, 0, 0), v(i + 1, 1, 0), v(i + 2, 0, 1)]
        if (rearCut && frontCut) clip(poly, stock, (part) => clip(part, front, emit))
        else clip(poly, rearCut ? stock : front, emit)
      }
      continue
    }
    const left =
      min < (region === 3 ? -0.166 : -0.179) &&
      max > (region === 3 ? -0.32 : -0.31) &&
      (hi > -0.093 || style === 3 || region === 3) &&
      lo < 0.056
    const right = min < 0.19 && max > -0.057 && lo < -0.019
    if (!left && !right) {
      copy(i)
      continue
    }
    function emit(poly) {
      for (let k = 1; k < poly.length - 1; k++) {
        write(i, poly[0])
        write(i, poly[k])
        write(i, poly[k + 1])
      }
    }
    const poly = [v(i, 0, 0), v(i + 1, 1, 0), v(i + 2, 0, 1)]
    if (left && right) clip(poly, leftCuff, (part) => clip(part, rightCuff, emit))
    else clip(poly, left ? leftCuff : rightCuff, emit)
  }
  const next = new T.BufferGeometry()
  for (const [i, [key, attr]] of attrs.entries()) {
    next.setAttribute(
      key,
      new T.BufferAttribute(new attr.array.constructor(outputs[i]), attr.itemSize, attr.normalized),
    )
  }
  next.computeBoundingBox()
  return next
}

// Carry the wardrobe registration through to the removable paint. These
// objects are private to the actor, so the viewer's geometry stays intact.
export function dressActor(root, frame) {
  const { scale, offset } = frame.registration || { scale: 1, offset: 0 }
  const matrix = new T.Matrix4().makeScale(1, 1, scale)
  matrix.elements[14] = offset
  root.updateMatrixWorld(true)
  const back = root.matrixWorld.clone().invert()
  const items = []
  root.traverse((o) => {
    if (o.isMesh) items.push(o)
  })
  for (const o of items) {
    const toActor = back.clone().multiply(o.matrixWorld).premultiply(matrix)
    const raw = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry
    raw.applyMatrix4(toActor)
    const geo = actorSurface(raw, 3, frame.rig.id)
    if (raw !== o.geometry) raw.dispose()
    o.geometry.dispose()
    o.removeFromParent()
    if (!geo.attributes.position.count) {
      geo.dispose()
      continue
    }
    o.geometry = geo
    o.position.set(0, 0, 0)
    o.quaternion.identity()
    o.scale.set(1, 1, 1)
    root.add(o)
  }
}
