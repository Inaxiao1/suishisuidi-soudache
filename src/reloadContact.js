import { Matrix4, Quaternion, Vector3 } from 'three'
import { digits } from './handRig.js'

// Measure the artwork once at model creation. Gallery meshes have an offset
// child and may have a new outline after an appearance change. All samples
// and the returned contact frame are local to the moving node.
export function reloadContact(prop, support) {
  const points = []
  const v = new Vector3(),
    transform = new Matrix4()
  let low = Infinity,
    high = -Infinity,
    front = Infinity,
    face = 0
  prop.traverse((mesh) => {
    if (!mesh.isMesh) return
    // Ignore parent camera transforms when changing appearances mid-motion.
    transform.identity()
    for (let node = mesh; node !== prop; node = node.parent) {
      if (node.matrixAutoUpdate) node.updateMatrix()
      transform.premultiply(node.matrix)
    }
    const {
      index,
      attributes: { position },
    } = mesh.geometry
    for (let j = 0; j < (index?.count ?? position.count); j++) {
      v.fromBufferAttribute(position, index ? index.getX(j) : j)
        .applyMatrix4(transform)
        .multiply(prop.scale)
      points.push(v.x, v.y, v.z)
      low = Math.min(low, v.y)
      high = Math.max(high, v.y)
      face = Math.min(face, v.x)
      front = Math.min(front, v.z)
    }
  })
  if (!points.length) return null

  // Approach detachable rifle magazines from the front, even on rear
  // receivers. Reversing the grip there puts the left elbow on the right.
  const width = -2 * face
  const height = high - low
  const wrapFront = !prop.userData.pistol && !prop.userData.exchangeOnly &&
    (prop.userData.rifle || (width < 0.056 && height > 0.12))
  if (wrapFront) {
    // Fit in the same palm coordinates as the rear grip. Undo this half
    // turn once on the result, never on the wrist during the animation.
    for (let i = 0; i < points.length; i += 3) {
      points[i] *= -1
      points[i + 2] *= -1
    }
  }
  // On short boxes the thumb needs room below the receiver. Taper the
  // drop as the little finger approaches the bottom plate.
  const drop = wrapFront ? Math.max(0, Math.min(0.017, 0.201 - height, height - 0.153)) : 0
  const mid = low + Math.min(wrapFront ? 0.096 : 0.069, height * 0.47) - drop
  // Include the whole outline: a long triangle can cross the palm even
  // if both ends lie outside it.
  let best = Infinity,
    slope = 0,
    rear = 0
  for (let j = wrapFront ? -36 : -9; j <= 17; j++) {
    const k = j * 0.05
    let z = -Infinity
    for (let i = 0; i < points.length; i += 3) {
      z = Math.max(z, points[i + 2] - k * (points[i + 1] - mid))
    }
    const score = z + (wrapFront ? 0.002 : 0.01) * k * k
    if (score < best) {
      best = score
      slope = k
      rear = z
    }
  }
  const edge = new Vector3(face, mid, rear)
  const along = new Vector3(0, slope, -1).normalize()
  const down = new Vector3(0, -1, -slope).normalize()
  const across = new Vector3(1, 0, 0)
  const rotation = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(along, across, down))
  rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), wrapFront ? -1.47 : -1.05))
  if (wrapFront) {
    rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.54))
    edge.x = face + 0.001
    edge.z += 0.012 + Math.max(0, -0.5 - slope) * 0.01
  }
  const fit = {
    wrapFront,
    front,
    opposition: 14 + Math.min(22, Math.max(0, -slope) * 16),
    edge,
    rotation,
    along,
    width,
    broad: width > 0.07,
    offsets: new Float32Array(digits.length),
  }
  if (wrapFront && prop.userData.m4Box != null) {
    // Align the palm with the broad wall. A small inward rake accounts
    // for the thicker padding at the heel. The web stays at the rear lip.
    fit.m4Box = prop.userData.m4Box
    const lift = -0.073 - mid
    edge.set(width / 2 + 0.0036, mid + lift, rear + slope * lift - 0.0001)
    const theta = Math.atan(-slope) + 0.043
    const axis = new Vector3(-0.124, Math.sin(theta), Math.cos(theta)).normalize()
    const palm = new Vector3(-1, 0, 0)
    const outer = new Vector3().crossVectors(axis, palm).normalize()
    palm.crossVectors(outer, axis)
    rotation.setFromRotationMatrix(new Matrix4().makeBasis(axis, palm, outer))
  } else if (support?.surface?.isSkinnedMesh) fitFingers(points, fit, support)
  if (wrapFront) {
    const flip = new Quaternion(0, 1, 0, 0)
    edge.applyQuaternion(flip)
    along.applyQuaternion(flip)
    rotation.premultiply(flip)
  }
  return fit
}

// Project the side walls into a small, temporary depth buffer. Only the
// silhouette within reach of the fingers is needed, in 1 mm increments.
export function walls(points, edge, asymmetric = false) {
  const n = 288
  const depth = new Float32Array(n * n)
  // On a canted fore-end the two faces are no longer mirror images in
  // palm space. Keep the extra buffer local to that one fitting pass.
  const opposite = asymmetric ? new Float32Array(n * n) : depth
  const row = (y) => (y - edge.y) * 1000 + n / 2
  const col = (z) => (edge.z - z) * 1000 + 30
  for (let i = 0; i < points.length; i += 9) {
    const x = col(points[i + 2]),
      y = row(points[i + 1])
    const bx = col(points[i + 5]),
      by = row(points[i + 4])
    const cx = col(points[i + 8]),
      cy = row(points[i + 7])
    const det = (bx - x) * (cy - y) - (by - y) * (cx - x)
    if (Math.abs(det) < 1e-6) continue
    const x0 = Math.max(0, Math.ceil(Math.min(x, bx, cx))),
      x1 = Math.min(n - 1, Math.max(x, bx, cx))
    const y0 = Math.max(0, Math.ceil(Math.min(y, by, cy))),
      y1 = Math.min(n - 1, Math.max(y, by, cy))
    for (let v = y0; v <= y1; v++)
      for (let u = x0; u <= x1; u++) {
        const b = ((u - x) * (cy - y) - (v - y) * (cx - x)) / det
        const c = ((v - y) * (bx - x) - (u - x) * (by - y)) / det
        if (b < 0 || c < 0 || b + c > 1) continue
        const d = points[i] * (1 - b - c) + points[i + 3] * b + points[i + 6] * c
        const face = d < 0 ? opposite : depth
        face[v * n + u] = Math.max(face[v * n + u], Math.abs(d))
      }
  }
  return (p, rear, palm = false) => {
    const face = p.x < 0 ? opposite : depth
    if (palm) {
      const x = Math.round(col(p.z))
      if (x >= 0 && x < n) {
        for (let y = 0; y < n; y++)
          if (face[y*n+x] > Math.abs(p.x)) return 0.001 * (y - row(p.y))
      }
      return Infinity
    }
    // The thumb rests on the back of very broad shapes.
    if (rear) {
      const v = Math.round(row(p.y))
      if (v < 0 || v >= n) return Infinity
      for (let u = 0; u < n; u++) if (face[v * n + u] > Math.abs(p.x)) return 0.001 * (u - col(p.z))
      return Infinity
    }
    const x = Math.round(col(p.z)),
      y = Math.round(row(p.y))
    const d = x >= 0 && x < n && y >= 0 && y < n ? face[y * n + x] : 0
    return d ? Math.abs(p.x) - d : Infinity
  }
}

// Use the deformed glove, including its pads, to settle each digit once.
// The animation only interpolates five angles and a single rigid frame.
function fitFingers(points, fit, support) {
  const { surface } = support
  const { broad } = fit
  const clearance = walls(points, fit.edge)
  const skin = surface.geometry.attributes.skinIndex
  const fingers = surface.skeleton.bones.map((b) => digits.findIndex(({ name }) => b.name.startsWith(name)))
  const v = new Vector3()
  // Approximate pad travel per degree of flexion, in metres. The thumb
  // closes in the opposite direction. Re-skin after each bounded correction.
  const reach = [0.00124, 0.00139, 0.00124, 0.00096, fit.wrapFront ? -0.00137 : broad ? -0.0009 : -0.00108]
  const margins = [0.00095, 0.00095, 0.00095, 0.00095, broad ? 0.00115 : 0.00109]
  const gap = new Float32Array(digits.length)
  const passes = broad ? 9 : fit.wrapFront ? 7 : 4
  for (let pass = 0; pass < passes; pass++) {
    support.flex(0, 1, 0, 1, fit)
    surface.updateMatrixWorld(true)
    gap.fill(Infinity)
    // Sample the full opposing thumb and every third vertex of each finger.
    for (let j = 0; j < skin.count; j++) {
      const i = fingers[skin.getX(j)]
      if (i < 0 || (i !== 4 && j % 3)) continue
      surface.getVertexPosition(j, v).applyMatrix4(surface.matrix).applyQuaternion(fit.rotation).add(fit.edge)
      gap[i] = Math.min(gap[i], clearance(v, broad && i === 4))
    }
    for (let i = 0; i < gap.length; i++) {
      // If the raised thumb misses a curved side, rotate it into contact
      // from the saddle instead of hyperextending the distal joints.
      // Allow a second fine adjustment before abandoning a valid surface.
      const missed = !Number.isFinite(gap[i]) || (pass > 1 && gap[i] > 0.002 && fit.offsets[i] < -9)
      if (fit.wrapFront && i === 4 && missed) {
        fit.opposition = Math.min(53, fit.opposition + 7)
        fit.offsets[i] = 0
        continue
      }
      if (!Number.isFinite(gap[i])) continue
      const delta = (gap[i] - margins[i]) / reach[i]
      fit.offsets[i] = Math.max(fit.wrapFront ? -19 : -14, Math.min(18, fit.offsets[i] + delta))
    }
  }
  support.flex(0, 0, 0)
}
