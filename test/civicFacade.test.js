import test from 'node:test'
import assert from 'node:assert/strict'
import { spillwayWorld } from '../server/map.js'
import { landscape } from '../src/terrain.js'
import { indexTerrain } from '../src/transit.js'
import { clearLine, floorAt, move } from '../src/rules.js'

// Exercise the same swept paths in the source plan and the shipped server bake.
// A snapped navigation cell alone would miss a bollard or a misplaced post.
const live = []
const terrain = landscape({ B() {}, C() {}, L() {}, asset() {} }, (x, z, w, d, h, y = 0, kind = 1) => {
  const rect = { x, z, w, d, h, y, kind, left: x - w / 2, right: x + w / 2, top: z - d / 2, bottom: z + d / 2 }
  live.push(rect)
  return rect
})
indexTerrain(live, terrain)

function walk(solids, x, z, endX, endZ) {
  const player = { x, z, y: 0, ground: true }
  const n = Math.ceil(Math.hypot(endX - x, endZ - z) / 0.06)
  for (let i = 0; i < n; i++) {
    move(player, (endX - x) / n, (endZ - z) / n, solids, 0.32, 1.69)
    player.y = floorAt(player, solids)
  }
  return player
}

function bothWays(solids, x, z, endX, endZ) {
  for (const [a, b, c, d] of [
    [x, z, endX, endZ],
    [endX, endZ, x, z],
  ]) {
    const p = walk(solids, a, b, c, d)
    assert.ok(Math.hypot(c - p.x, d - p.z, p.y) < 0.01, JSON.stringify({ a, b, c, d, p }))
  }
}

for (const [version, solids] of [
  ['地形生成', live],
  ['联机快照', spillwayWorld().solids],
]) {
  test(version + ' · 东侧门从路缘穿过护柱，西侧门和南北雨棚均可双向步行', () => {
    for (const dz of [-0.83, 0, 0.83]) {
      bothWays(solids, 51.8, -112.32 + dz, 41.95, -112.32 + dz)
      bothWays(solids, -49, -127.68 + dz, -42.93, -127.68 + dz)
    }
    for (const x of [-26, 0.5, 26]) {
      bothWays(solids, x, -102.25, x, -108.25)
      bothWays(solids, x, -137.87, x, -131.94)
    }
  })

  test(version + ' · 北侧装卸间开门可进出，关门有阻挡，卷帘上沿与画面一致', () => {
    const open = 39.045,
      closed = 33.255
    bothWays(solids, open, -145, open, -137.22)
    const p = walk(solids, closed, -144, closed, -139.75)
    assert.ok(p.z < -141.5 && p.z > -142)
    const clear = (x, y) => clearLine({ x, y, z: -142.2 }, { x, y, z: -140.5 }, solids)
    assert.ok(clear(open, 2.59))
    assert.ok(!clear(open, 2.65))
    assert.ok(!clear(closed, 1.64))
  })
}
