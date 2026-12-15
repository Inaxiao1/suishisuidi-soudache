import * as T from 'three'
import { canvasTex, randomSequence, V } from './render.js'

// A single draw call handles the last 64 contacts. Reuse the collision face
// to orient each decal so it stays flat against the scenery as the camera moves.
export function impacts(scene, solids) {
  const rng = randomSequence(491)
  const map = canvasTex(128, 128, (c) => {
    c.translate(64, 64)
    const shade = c.createRadialGradient(0, 0, 1, 0, 0, 62)
    shade.addColorStop(0, '#100c07f2')
    shade.addColorStop(0.48, '#22181298')
    shade.addColorStop(1, '#544f4600')
    c.fillStyle = shade
    c.fillRect(-64, -64, 128, 128)
    for (let i = 0; i < 65; i++) {
      c.rotate(rng() * 6)
      c.fillStyle = i % 4 ? '#271d146e' : '#bfb6a194'
      c.fillRect(12 + rng() * 38, 0, rng() * 8, rng() * 4)
    }
    for (const [r, color] of [
      [27, '#b8a890c0'],
      [20, '#171511'],
    ]) {
      c.beginPath()
      for (let i = 0; i < 29; i++) {
        const a = (i / 29) * Math.PI * 2,
          d = r * (0.72 + rng() * 0.48)
        c.lineTo(d * Math.cos(a), d * Math.sin(a))
      }
      c.closePath()
      c.fillStyle = color
      c.fill()
    }
  })
  const pool = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    64,
  )
  pool.frustumCulled = false
  pool.count = 0
  scene.add(pool)
  const stamp = new T.Object3D(),
    normal = new V(),
    front = new V(0, 0, 1)
  let cursor = 0
  function place(pos) {
    const { x, y, z } = pos
    let nearest = 0.006
    normal.set(0, 0, 0)
    if (Math.abs(y) < 0.001) normal.y = 1
    else
      for (const b of solids) {
        if (
          x < b.left - 0.001 ||
          x > b.right + 0.001 ||
          y < b.y - 0.001 ||
          y > b.y + b.h + 0.001 ||
          z < b.top - 0.001 ||
          z > b.bottom + 0.001
        )
          continue
        for (const [dist, nx, ny, nz] of [
          [x - b.left, -1, 0, 0],
          [x - b.right, 1, 0, 0],
          [z - b.top, 0, 0, -1],
          [z - b.bottom, 0, 0, 1],
          [y - b.y, 0, -1, 0],
          [y - b.y - b.h, 0, 1, 0],
        ]) {
          if (Math.abs(dist) >= nearest) continue
          nearest = Math.abs(dist)
          normal.set(nx, ny, nz)
        }
      }
    if (!normal.lengthSq()) return
    stamp.position.copy(pos).addScaledVector(normal, y === 0 ? 0.018 : 0.007)
    stamp.quaternion.setFromUnitVectors(front, normal)
    stamp.rotateZ(rng() * 6.28)
    stamp.scale.setScalar(0.118 + rng() * 0.07)
    stamp.updateMatrix()
    pool.setMatrixAt(cursor++ % 64, stamp.matrix)
    pool.count = Math.min(cursor, 64)
    pool.instanceMatrix.needsUpdate = true
  }
  return {
    place,
    reset() {
      pool.count = cursor = 0
    },
  }
}
