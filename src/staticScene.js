import { DynamicDrawUsage, Frustum, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three'

function noop() {}

// Static only in parent space. Moving an ancestor still propagates to
// descendants, and shaders, LOD geometry and instance buffers stay live.
export function fixTransform(node) {
  node.updateMatrix()
  node.matrixAutoUpdate = false
}

// Bake world matrices once and stop Three.js from walking static subtrees
// every frame. Only use on world-anchored static roots or containers whose
// moving children explicitly call updateWorldMatrix(false, true).
export function freezeSubtree(node) {
  node.updateMatrixWorld(true)
  node.traverse((o) => {
    o.matrixAutoUpdate = false
  })
  node.updateMatrixWorld = noop
}

// Group static world-space nodes into spatial sector groups so Three.js
// projectObject and shadow passes skip distant branches in one check.
export function spatialSectors(root, cellSize = 180) {
  const buckets = new Map()
  const sectors = []
  function add(node, centerX, centerZ, reach) {
    const key = Math.floor(centerX / cellSize) + ':' + Math.floor(centerZ / cellSize)
    let bucket = buckets.get(key)
    if (!bucket) {
      const group = new Group()
      root.add(group)
      bucket = { group, items: [], minX: centerX, maxX: centerX, minZ: centerZ, maxZ: centerZ, maxReach: 0 }
      buckets.set(key, bucket)
    }
    bucket.group.add(node)
    bucket.items.push({ x: centerX, z: centerZ, reach })
    if (centerX < bucket.minX) bucket.minX = centerX
    if (centerX > bucket.maxX) bucket.maxX = centerX
    if (centerZ < bucket.minZ) bucket.minZ = centerZ
    if (centerZ > bucket.maxZ) bucket.maxZ = centerZ
    if (reach > bucket.maxReach) bucket.maxReach = reach
  }
  function finish() {
    for (const bucket of buckets.values()) {
      const cx = (bucket.minX + bucket.maxX) * 0.5
      const cz = (bucket.minZ + bucket.maxZ) * 0.5
      let maxLimit = 0
      for (const item of bucket.items) {
        const d = Math.hypot(item.x - cx, item.z - cz) + item.reach
        if (d > maxLimit) maxLimit = d
      }
      freezeSubtree(bucket.group)
      sectors.push({ group: bucket.group, cx, cz, limit2: (maxLimit + 3) ** 2 })
    }
    buckets.clear()
  }
  let lastX = NaN
  let lastZ = NaN
  function update(p) {
    if (Number.isFinite(lastX) && (p.x - lastX) ** 2 + (p.z - lastZ) ** 2 < 9) return
    lastX = p.x
    lastZ = p.z
    for (let i = 0; i < sectors.length; i++) {
      const s = sectors[i]
      s.group.visible = (s.cx - p.x) ** 2 + (s.cz - p.z) ** 2 < s.limit2
    }
  }
  return { add, finish, update }
}

// A player moving at most 'margin' metres cannot cross any visibility
// boundary farther away than that. Rendering callers may use a small cadence
// for the range checks. A long step, teleport or spawn always rebuilds.
export function visibilityRanges(margin = 12, cadence = 1) {
  const all = [],
    boundary = []
  let originX, originZ, lastX, lastZ
  function add(node, distance) {
    const { x, z } = node.boundingSphere.center
    all.push({
      node,
      x,
      z,
      limit: distance ** 2,
      inner: Math.max(0, distance - margin) ** 2,
      outer: (distance + margin) ** 2,
    })
    originX = lastX = undefined
  }
  let updates = 0
  function update({ x, z }) {
    if (x === lastX && z === lastZ) return
    updates++
    const moved = originX === undefined || (x - (originX ?? x)) ** 2 + (z - (originZ ?? z)) ** 2 >= (margin * 0.5) ** 2
    if (cadence > 1 && updates % cadence !== 0 && !moved) return
    lastX = x
    lastZ = z
    const rebuild = originX === undefined || (x - originX) ** 2 + (z - originZ) ** 2 >= margin ** 2
    if (rebuild) {
      originX = x
      originZ = z
      boundary.length = 0
    }
    for (const entry of rebuild ? all : boundary) {
      const d = (entry.x - x) ** 2 + (entry.z - z) ** 2
      entry.node.visible = d < entry.limit
      if (rebuild && d >= entry.inner && d <= entry.outer) boundary.push(entry)
    }
  }
  return { add, update }
}

// The static city cells live in world coordinates and have matrix-only instances.
// Keep their individual distance and frustum tests. Submit the
// visible opaque cells of each material and geometry as one instanced draw.
export function batchCells(cells, target, cadence = 1) {
  const buckets = new Map()
  for (const cell of cells) {
    const key = [cell.material.id, cell.geometry.id, cell.layers.mask, cell.castShadow, cell.receiveShadow].join(':')
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key).push(cell)
  }
  const groups = []
  for (const parts of buckets.values()) {
    const first = parts[0]
    const capacity = parts.reduce((sum, part) => sum + part.count, 0)
    const mesh = new InstancedMesh(first.geometry, first.material, capacity)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.receiveShadow = first.receiveShadow
    mesh.castShadow = first.castShadow
    mesh.layers.mask = first.layers.mask
    mesh.frustumCulled = false
    mesh.count = 0
    mesh.visible = false
    fixTransform(mesh)
    target.add(mesh)
    groups.push({ parts, active: new Uint8Array(parts.length), mesh })
  }
  const view = new Frustum()
  const matrix = new Matrix4()
  const lastRotation = new Quaternion()
  const lastPosition = new Vector3()
  let lastZoom, skipped = 0
  return (camera, shadow) => {
    // The first frame, a fast turn, zooming out and a teleport cannot reuse
    // the previous view. In particular, never skip the first non-shadow pass.
    const zoom = camera.projectionMatrix.elements[5]
    if (cadence > 1 && !shadow && skipped < cadence - 1 && zoom === lastZoom &&
        Math.abs(lastRotation.dot(camera.quaternion)) > 0.9998 && lastPosition.distanceToSquared(camera.position) < 1) {
      skipped++
      return
    }
    skipped = 0
    lastRotation.copy(camera.quaternion)
    lastPosition.copy(camera.position)
    lastZoom = zoom
    view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const { parts, active, mesh } of groups) {
      // Low and high share transforms, but use different profiles for rounded
      // parts. Buckets are built from the full geometry before any swaps.
      mesh.geometry = parts[0].geometry
      let firstChanged = -1
      let count = 0
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i]
        const bounds = part.boundingSphere
        const show = part.visible && (view.intersectsSphere(bounds) ||
          (part.castShadow && shadow?.intersectsSphere(bounds))) ? 1 : 0
        if (active[i] !== show) {
          active[i] = show
          if (firstChanged < 0) firstChanged = count
        }
        if (!show) continue
        if (firstChanged >= 0) mesh.instanceMatrix.array.set(part.instanceMatrix.array, count * 16)
        count += part.count
      }
      if (firstChanged < 0) continue
      mesh.visible = count > 0
      mesh.count = count
      if (count > firstChanged) {
        mesh.instanceMatrix.clearUpdateRanges()
        mesh.instanceMatrix.addUpdateRange(firstChanged * 16, (count - firstChanged) * 16)
        mesh.instanceMatrix.needsUpdate = true
      }
    }
  }
}
