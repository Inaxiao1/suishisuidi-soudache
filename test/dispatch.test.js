import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dispatch, loadCases, freight, stream } from '../src/dispatch.js'
import { points } from '../src/world.js'
const sockets = points.map(([x, z, name, base = 0, bonus]) => ({ x, z, name, base, bonus }))
test('Preview and deployment share cargo, keycards, quest items and a three-stop shipment', () => {
  const visited = new Set(),
    totals = new Set(),
    rng = stream(718301)
  for (let j = 0; j < 256; j++) {
    const seed = Math.floor(rng() * 4294967296)
    const plan = dispatch(seed),
      cargo = loadCases(sockets, plan)
    if (j < 4) assert.deepEqual(cargo, loadCases(sockets, dispatch(seed)))
    visited.add(plan.name)
    totals.add(cargo.filter((c) => c.contents.length).length)
    assert.equal(cargo[2].contents[0], 'pass')
    assert.equal(cargo[10].contents[0], 'core')
    for (const c of cargo) {
      if (c.bonus) assert.equal(c.contents[0], c.bonus)
      assert.equal(c.opened, !c.contents.length)
    }
    const group = cargo.filter((c) => c.shipment)
    assert.equal(group.length, 3)
    assert.equal(group.filter((c) => c.base > 0).length, 1)
    assert.ok(group.some((c) => !c.base && c.z < plan.z))
    assert.ok(group.some((c) => !c.base && c.z >= plan.z))
    assert.deepEqual(group.map((c) => c.contents[0]).sort(), plan.goods.slice().sort())
  }
  assert.equal(visited.size, freight.length)
  assert.ok(totals.size > 10)
})
