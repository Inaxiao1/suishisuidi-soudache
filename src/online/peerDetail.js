import * as T from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

// Lower levels retain the original skin weights, textures and bind-space
// attributes. All instances share these index buffers with the loaded model.
const levels = new WeakMap()
export async function readPeerDetail(g, buffer) {
  const size = new DataView(buffer).getUint32(0, true)
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)))
  if (meta.vertices !== g.attributes.position.count || meta.count !== g.index.count)
    throw Error('Incompatible peer geometry')
  await MeshoptDecoder.ready
  let start = size + 4
  return meta.levels.map(({ count, bytes }) => {
    const array = new Uint32Array(count)
    MeshoptDecoder.decodeGltfBuffer(
      new Uint8Array(array.buffer),
      count,
      4,
      new Uint8Array(buffer, start, bytes),
      'TRIANGLES',
    )
    start += bytes
    const geometry = new T.BufferGeometry()
    for (const [key, a] of Object.entries(g.attributes)) geometry.setAttribute(key, a)
    geometry.setIndex(new T.BufferAttribute(array, 1))
    return geometry
  })
}
export function peerDetail(g, model) {
  if (levels.has(g)) return levels.get(g)
  const result = [g, g, g]
  levels.set(g, result)
  if (model === 'falcon-rig' || model === 'escort-rig') {
    const name = model.replace('-rig', '-peer.bin')
    const url = globalThis.spillwayAssets?.[name] ?? 'assets/' + name
    fetch(url)
      .then((response) => response.arrayBuffer())
      .then((bytes) => readPeerDetail(g, bytes))
      .then(([mid, far]) => {
        result[1] = mid
        result[2] = far
      })
      .catch(() => {
        /* Stale or absent optional detail data keeps the original skin. */
      })
  }
  return result
}

// Condense rigid clothing panels by bone and vertex colour. A distant replica
// needs only the silhouette of the actual outfit, not its stitching or decals.
export function outline(parts, parent, material, posedPositions) {
  const points = [],
    colors = [],
    index = []
  const cells = new Map(),
    faces = new Set()
  const inverse = parent.matrixWorld.clone().invert()
  const size = parent.getWorldScale(new T.Vector3()).x / 0.017
  const local = new T.Matrix4(),
    v = new T.Vector3()
  for (const mesh of parts) {
    if (mesh.material.transparent) continue
    local.multiplyMatrices(inverse, mesh.matrixWorld)
    const position = posedPositions ?? mesh.geometry.attributes.position
    const source = mesh.geometry.index
    const color = mesh.material.color.clone()
    if (parent.userData.handPose) color.multiplyScalar(0.19)
    const id = (i) => {
      v.fromBufferAttribute(position, source ? source.getX(i) : i).applyMatrix4(local)
      const key = Math.round(v.x * size) * 1048576 + Math.round(v.y * size) * 1024 + Math.round(v.z * size)
      let n = cells.get(key)
      if (n === undefined) {
        n = points.length / 3
        cells.set(key, n)
        points.push(v.x, v.y, v.z)
        colors.push(color.r, color.g, color.b)
      }
      return n
    }
    for (let i = 0, n = source?.count ?? position.count; i < n; i += 3) {
      const a = id(i),
        b = id(i + 1)
      if (a === b) continue
      const c = id(i + 2)
      if (a === c || b === c) continue
      const key = a * 4294967296 + b * 65536 + c
      if (faces.has(key)) continue
      index.push(a, b, c)
      faces.add(key)
    }
  }
  if (!index.length) return null
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const result = new T.Mesh(g, material)
  result.castShadow = result.receiveShadow = true
  return result
}
