import { DynamicDrawUsage, Frustum, InstancedMesh, Matrix4 } from 'three'

// Static only in parent space. Moving an ancestor still propagates to
// descendants, and shaders, LOD geometry and instance buffers stay live.
export function fixTransform(node) {
  node.updateMatrix()
  node.matrixAutoUpdate = false
}

// A player moving at most 'margin' metres cannot cross any visibility
// boundary farther away than that. Recheck the boundary ring every frame,
// rebuilding it after a long step, teleport or spawn. No distance hysteresis.
export function visibilityRanges(margin = 12) {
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
  function update({ x, z }) {
    if (x === lastX && z === lastZ) return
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
export function batchCells(cells, target) {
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
  return (camera, shadow) => {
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
