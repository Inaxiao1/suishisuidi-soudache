import test from 'node:test'
import assert from 'node:assert/strict'
import { spillwayWorld } from '../server/map.js'
import { approachBox, layerOf } from '../src/atlas.js'
import { roomAt, programmes, roomUse } from '../src/roomPlans.js'
import { caseBounds, caseLift, searchPoint } from '../src/content/maps/furnishing.js'
import { inReach } from '../src/simulation/interaction.js'
import { transit } from '../src/transit.js'
import { distance } from '../src/simulation/geometry.js'
import { blocks, level } from '../src/content/maps/spillway.js'

const world = spillwayWorld()
const { containers } = world.map

test('房间配置覆盖全部主楼，各层的固定搜刮物落在对应房间，远离楼梯口和连廊', () => {
  for (const [x, z, w, d, id, , n] of blocks) {
    const floors = programmes[id]
    assert.equal(floors.length, n, id)
    const counts = Array(n).fill(0)
    for (const plan of floors) {
      assert.equal(plan.length, 4)
      for (const room of plan) assert.ok(roomUse[room], room)
    }
    for (const c of containers) {
      const u = c.x - x,
        v = c.z - z
      if (Math.abs(u) >= w / 2 || Math.abs(v) >= d / 2 || c.base < 0) continue
      const f = Math.round(c.base / level)
      assert.ok(f < n && Math.abs(u) > 3 && Math.abs(v) > 5.6, c.id)
      assert.equal(c.room, roomAt(id, f, Math.sign(u), Math.sign(v)), c.id)
      assert.ok(caseLift(c) >= 0 && c.reverse === v > 0, c.id)
      counts[f]++
    }
    assert.ok(
      counts.every((v) => v > 0),
      id,
    )
  }
})

test('正式碰撞快照中每个固定容器都有同层可达、可交互的位置，柜体与环境无重叠', () => {
  const { solids, map } = world
  const nav = transit(solids)
  const p = map.entries[0]
  for (const [i, c] of containers.entries()) {
    const [x, z, w, d, h, y] = caseBounds(c)
    const overlaps = solids
      .local(x, z)
      .filter(
        (b) =>
          b.left < x + w / 2 - 0.01 &&
          b.right > x - w / 2 + 0.01 &&
          b.top < z + d / 2 - 0.005 &&
          b.bottom > z - d / 2 + 0.005 &&
          b.y < y + h - 0.001 &&
          b.y + b.h > y + 0.042,
      )
    assert.equal(overlaps.length, 1, c.id)
    const [own] = overlaps
    assert.deepEqual([own.x, own.z, own.w, own.d, own.h, own.y], [x, z, w, d, h, y], c.id)
    const pin = approachBox({ nav, world, crates: containers, p }, c)
    assert.equal(pin?.boxId, i, c.id)
    assert.equal(layerOf(pin.y, pin.x, pin.z), layerOf(y, x, z), c.id)
    assert.ok(distance(p, pin) < 2 || nav.route(p, pin).length > 0, c.id)
    assert.ok(inReach({ ...pin, height: 1.69 }, c, solids), c.id)
    assert.ok(!inReach({ ...pin, height: 1.69, y: y + level }, c, solids), c.id)
    const focus = searchPoint(c)
    assert.equal(own.socket, c.id)
    assert.ok(focus.y > y && focus.y < y + h, c.id)
    assert.ok(Math.abs(focus.x - x) <= w / 2 && Math.abs(focus.z - z) <= d / 2, c.id)
  }
})
