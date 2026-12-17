import { test } from 'node:test'
import assert from 'node:assert/strict'
import { collisionMap } from '../tools/collision-map.mjs'
import { transit } from '../src/transit.js'
import { entries } from '../src/basin.js'
import { containers } from '../src/content/maps/index.js'
import { searchPoint } from '../src/content/maps/furnishing.js'
import { sites } from '../src/valley.js'
import { approachBox } from '../src/atlas.js'
import { base, distance, move, floorAt, clearLine } from '../src/rules.js'
import { desks, initOutpost, visit } from '../src/outpost.js'

const solids = collisionMap()
const nav = transit(solids)
const crates = containers.map(c => ({ ...c, contents: [] }))

test('外围十二个地点使用独立登记箱，每个登记箱均在其所属区域内', () => {
  assert.equal(desks.length, sites.length)
  assert.equal(new Set(desks).size, sites.length)
  for (const [i, id] of desks.entries()) {
    const [x, z, name] = sites[i]
    assert.ok(crates[id] && distance({ x, z }, crates[id]) < 58, name)
  }
})

// Walk actual player-sized steps along the plotted route. The desk must be
// reachable and visible even when this round did not roll any cargo in it.
for (const [site, id] of desks.entries()) {
  const box = crates[id]
  test(sites[site][2] + '从各入口可步行至登记处，空箱可登记且每局只登记一次', () => {
    for (const entry of entries) {
      const q = initOutpost(base())
      const p = { ...entry, ground: true, y: 0 }
      p.y = floorAt(p, solids)
      const pin = approachBox({ p, crates, nav, world: { solids } }, box)
      assert.equal(pin?.boxId, id, entry.name)
      const path = nav.route(p, pin)
      assert.ok(path.length || distance(p, pin) < 1, entry.name)
      for (const node of path) {
        let steps = 0
        while (distance(p, node) > 0.06 && steps++ < 75) {
          const a = Math.atan2(node.x - p.x, node.z - p.z)
          move(p, 0.07 * Math.sin(a), 0.07 * Math.cos(a), solids, 0.32, 1.69)
          p.y = floorAt(p, solids)
        }
        assert.ok(distance(p, node) < 0.13 && Math.abs(node.y - p.y) < 0.8, entry.name + JSON.stringify(node))
      }
      assert.ok(distance(p, box) < 2.85 && Math.abs(p.y - box.base) < 1.15, entry.name)
      assert.ok(clearLine({ ...p, y: p.y + 1.69 }, searchPoint(box), solids), entry.name)
      assert.equal(visit(q, { ...p, y: p.y + 4.2 }, site, box), false)
      assert.equal(visit(q, { ...p, x: box.x + 4 }, site, box), false)
      assert.ok(visit(q, p, site, box), entry.name)
      assert.equal(visit(q, p, site, box), false)
      assert.deepEqual(p.inspections, [site])
    }
  })
}
