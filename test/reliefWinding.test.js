import test from 'node:test'
import assert from 'node:assert/strict'
import { buildReliefIndices } from '../src/relief.js'
import { terrainGrid } from '../src/valley.js'

function makeCoords(row, ext, pitch, half) {
  const coords = new Float32Array(row * row * 3)
  function axis(i) {
    const v = (i - ext) * pitch - half
    const extra = Math.max(0, Math.abs(v) - half)
    return v + Math.sign(v) * extra * extra * 0.024
  }
  for (let j = 0; j < row; j++) {
    const z = axis(j)
    for (let i = 0; i < row; i++) {
      const id = j * row + i
      coords[id * 3] = axis(i)
      coords[id * 3 + 1] = 0
      coords[id * 3 + 2] = z
    }
  }
  return coords
}

test('外圈地形三角面绕序朝上 (+Y)，无空洞且不覆盖主厂区内部', () => {
  const { pitch, n, half } = terrainGrid
  const ext = 46
  const row = n + 2 * ext
  const coords = makeCoords(row, ext, pitch, half)

  for (const compact of [false, true]) {
    const indices = buildReliefIndices(coords, row, ext, compact)
    assert.ok(indices.length > 0 && indices.length % 3 === 0)

    let inverted = 0
    let insideLeak = 0
    const coveredCells = new Set()

    for (let t = 0; t < indices.length; t += 3) {
      const a = indices[t] * 3
      const b = indices[t + 1] * 3
      const c = indices[t + 2] * 3
      const e1x = coords[b] - coords[a]
      const e1y = coords[b + 1] - coords[a + 1]
      const e1z = coords[b + 2] - coords[a + 2]
      const e2x = coords[c] - coords[a]
      const e2y = coords[c + 1] - coords[a + 1]
      const e2z = coords[c + 2] - coords[a + 2]
      const ny = e1z * e2x - e1x * e2z
      if (ny <= 0) inverted++

      const cx = (coords[a] + coords[b] + coords[c]) / 3
      const cz = (coords[a + 2] + coords[b + 2] + coords[c + 2]) / 3
      if (cx > -180 && cx < 180 && cz > -156 && cz < 156) insideLeak++

      const minX = Math.floor(Math.min(coords[a], coords[b], coords[c]) / 4) * 4
      const maxX = Math.ceil(Math.max(coords[a], coords[b], coords[c]) / 4) * 4
      const minZ = Math.floor(Math.min(coords[a + 2], coords[b + 2], coords[c + 2]) / 4) * 4
      const maxZ = Math.ceil(Math.max(coords[a + 2], coords[b + 2], coords[c + 2]) / 4) * 4
      for (let x = Math.max(-520, minX); x < Math.min(520, maxX); x += 4) {
        for (let z = Math.max(-520, minZ); z < Math.min(520, maxZ); z += 4) {
          coveredCells.add(`${x},${z}`)
        }
      }
    }

    assert.equal(inverted, 0, `compact=${compact} 存在朝下三角面`)
    assert.equal(insideLeak, 0, `compact=${compact} 误入主厂区内部`)

    let missing = 0
    for (let x = -520; x < 520; x += 4) {
      for (let z = -520; z < 520; z += 4) {
        const mx = x + 2
        const mz = z + 2
        if (mx > -180 && mx <= 180 && mz > -156 && mz <= 156) continue
        if (!coveredCells.has(`${x},${z}`)) missing++
      }
    }
    assert.equal(missing, 0, `compact=${compact} 外圈存在未覆盖 4m 单元`)
  }
})
