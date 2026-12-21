import { currentMap } from '../src/content/maps/index.js'
import { caseBounds, searchPoint } from '../src/content/maps/furnishing.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  bounds,
  blocks,
  entries,
  outlets,
  relays,
  patrolRoutes,
  depth,
  level,
  sector,
  canExit,
  exitStatus,
} from '../src/basin.js'
import { registerStop, atRegister } from '../src/register.js'
import { archiveShafts, atrium, entryOffset } from '../src/blueprints.js'
import { landscape } from '../src/terrain.js'
import { area, inside, perimeter, sites, channelAt, trails, elevation } from '../src/valley.js'
import { portals } from '../src/verge.js'
import { dispatch, escortLoops, freight } from '../src/dispatch.js'
import { inlet, landing, waterIntervals, ferryAt, berthTime, approachSeconds } from '../src/coast.js'
import { RAID_SECONDS } from '../src/simulation/timing.js'
import { distance, nearRect, move, clearLine, floorAt } from '../src/rules.js'
import { indexTerrain, transit } from '../src/transit.js'
import {
  journey,
  approachBox,
  crateAt,
  guidance,
  layerOf,
  onMap,
  destination,
  panMap,
  zoomMap,
  minMapZoom,
  projectMap,
  mapPoint,
} from '../src/atlas.js'

const boxes = []
function add(x, z, w, d, h, y = 0) {
  const entry = { x, z, w, d, h, y, left: x - w / 2, right: x + w / 2, top: z - d / 2, bottom: z + d / 2 }
  boxes.push(entry)
  return entry
}
const signs = []
const features = landscape({ B() {}, C() {}, L(x, y, z, w, h, text) { signs.push({ y, text }) }, asset() {} }, add)

test('高处文字只保留独立公路指路牌，地下仅保留交互提示，场景文案无斜杠', () => {
  const overhead = signs.filter(({ y }) => y >= 4)
  // Four destinations per gantry, each with two lines of directions.
  assert.equal(overhead.length, portals.length * 8)
  const directions = new Set(overhead.map(({ text }) => text))
  for (const [, , front, back] of portals) {
    for (const name of [...front, ...back]) assert.ok(directions.has(name), name)
  }
  for (const { y, text } of signs) {
    assert.doesNotMatch(text, /[\/／]/u)
    if (y < 0) assert.match(text, /^F\s*·\s*供电$/u)
  }
})

const fixtures = currentMap.containers.filter(c => !c.id.startsWith('yard.'))
for (const c of fixtures) add(...caseBounds(c)).socket = c.id
indexTerrain(boxes, features)
const nav = transit(boxes)

function advance(p, target) {
  let i = 0
  while (distance(p, target) > 0.06 && i++ < 60) {
    const a = Math.atan2(target.x - p.x, target.z - p.z)
    move(p, 0.07 * Math.sin(a), 0.07 * Math.cos(a), boxes, 0.32, 1.69)
    p.y = floorAt(p, boxes)
  }
  assert.ok(
    distance(p, target) < 0.14 && Math.abs(p.y - target.y) < 0.75,
    'blocked ' + JSON.stringify({ p, target }),
  )
}
function follow(start, goal, path = nav.route(start, goal)) {
  const p = { ...nav.coords(nav.nearest(start)), ground: true }
  assert.ok(path.length || distance(p, goal) < 1, JSON.stringify({ start, goal }))
  for (const t of path) advance(p, t)
  return p
}
test('Deployment markers only change the starting sector on the pre-raid ground plan', () => {
  const r = { nav, entry: 0, planning: true, zoom: 1, layer: 0 }
  for (let i = 1; i < entries.length; i++) {
    assert.equal(onMap(r, entries[i]), 'entry-' + i)
    assert.notEqual(onMap({ ...r, layer: 4 }, entries[i]), 'entry-' + i)
    assert.notEqual(onMap({ ...r, planning: false }, entries[i]), 'entry-' + i)
  }
})
test('Zoom and drag keep a terrain point under the pointer and clamp each floor', () => {
  const r = { zoom: 1, layer: 0, centerX: 0, centerZ: 0 }
  const e = {
    target: { getBoundingClientRect: () => ({ left: 80, top: 40, width: 600, height: 600 }) },
    clientX: 458,
    clientY: 281,
    deltaY: -1,
  }
  const start = mapPoint(r, e)
  zoomMap(r, e)
  assert.ok(distance(start, mapPoint(r, e)) < 0.001)
  e.clientX += 46
  e.clientY -= 31
  panMap(r, start, e)
  assert.ok(distance(start, mapPoint(r, e)) < 0.001)
  zoomMap(r, { ...e, deltaY: 1 })
  assert.equal(r.centerX, 0)
  assert.equal(r.centerZ, 0)
  r.layer = 4
  r.zoom = minMapZoom(r.layer)
  panMap(r, start, e)
  assert.equal(r.centerX, 0)
  assert.equal(r.centerZ, 0)
})
test('Stair flights ascend and descend without hitting an overhead flight or landing partition', () => {
  for (const { x, z, y, dir, length, rise } of features.steps) {
    const a = { x, y, z: z - dir * 0.95 },
      b = { x, y: y + rise, z: z + dir * (length + 0.95) }
    for (const [from, to] of [
      [a, b],
      [b, a],
    ]) {
      const p = { ...from, ground: true }
      for (let i = 0; i < Math.ceil((length + 1.9) / 0.07); i++) {
        move(p, 0, 0.07 * Math.sign(to.z - from.z), boxes, 0.32, 1.69)
        p.y = floorAt(p, boxes)
      }
      assert.ok(distance(p, to) < 0.08 && Math.abs(p.y - to.y) < 0.01, JSON.stringify({ from, p, to }))
    }
  }
})
test('Each spawn has a physically traversable path to every extraction and power cabinet', () => {
  for (const start of entries)
    for (const t of [...outlets, ...relays]) {
      const end = follow(start, { ...t, y: t.y ?? t.base ?? 0 })
      assert.ok(distance(end, t) < 2.7)
    }
})
test('All 128 ground entrances admit the player and the planner in both directions', () => {
  assert.equal(blocks.length, 32)
  for (const [x, z, width, length, id, , floors, , , roof] of blocks) {
    const flights = floors === 3 || roof ? [-1, 1] : [-1]
    for (const side of [-1, 1]) {
      for (const eastWest of [false, true]) {
        const offset = entryOffset(eastWest, side, 0, flights, length / 2)
        const [inside, outside] = [-1.5, 1.5].map((pad) => ({
          x: x + (eastWest ? side * (width / 2 + pad) : 0),
          z: z + (eastWest ? offset : side * (length / 2 + pad)),
          y: 0,
        }))
        for (const [a, b] of [
          [inside, outside],
          [outside, inside],
        ]) {
          // Nearest-cell snapping could hide an obstruction at the actual threshold.
          const player = { ...a, ground: true }
          advance(player, b)
          assert.equal(player.y, 0)
          const path = nav.route(a, b)
          assert.ok(path.length >= 2 && path.length <= 5, id + ' ' + JSON.stringify({ a, b, path }))
          assert.ok(path.every((p) => p.y === 0))
          follow(a, b, path)
        }
      }
    }
  }
})

test('The archive stairs join both buildings below ground and open onto separate galleries', () => {
  assert.deepEqual(
    archiveShafts.map((q) => q.id),
    ['01', '03'],
  )
  const landings = []
  for (const { x, top, foot, dir } of archiveShafts) {
    const entrance = { x, y: 0, z: top + dir }
    const hall = { x: Math.sign(x) * 8, y: depth, z: -85 }
    landings.push({ x, y: depth, z: foot - dir })
    for (const [a, b] of [
      [entrance, hall],
      [hall, entrance],
    ]) {
      const path = nav.route(a, b)
      assert.ok(path.some((p) => p.stair && p.x === x && p.z === foot && p.y === depth))
      assert.ok(path.some((p) => p.stair && p.x === x && p.z === top && p.y === 0))
      for (const z of [-105, -97, -89]) {
        assert.ok(path.some((p) => p.z === z && Math.abs(p.x - hall.x) < 2 && p.y === depth))
      }
      assert.ok(distance(follow(a, b, path), b) < 0.1)
    }
  }
  const [west, east] = landings
  for (const [a, b] of [
    [west, east],
    [east, west],
  ]) {
    const path = nav.route(a, b)
    assert.ok(path.every((p) => p.y === depth && p.z < -105))
    const mid = path.find((p) => p.x === 0)
    assert.ok(mid)
    assert.equal(sector(mid.x, mid.z, mid.y), 'B1 水文档案库')
    assert.equal(layerOf(mid.y, mid.x, mid.z), 4)
    assert.ok(!clearLine({ ...mid, y: depth + 1.69 }, { ...mid, y: 1.69 }, boxes))
    assert.ok(distance(follow(a, b, path), b) < 0.1)
  }
})

test('Atrium slabs have open sightlines, a solid ceiling and railings on each gallery', () => {
  let halls = 0
  for (const [x, z, , , id] of blocks) {
    const well = atrium(id, 0)
    if (!well) continue
    halls++
    const { a, b, levels } = well
    // Sample off-centre to miss the floor exhibits and turbine shafts.
    const eye = { x: x + 0.67 * a, z: z + 0.59 * b, y: 1.69 }
    const ceiling = levels * level
    assert.ok(clearLine(eye, { ...eye, y: ceiling - 0.4 }, boxes), id)
    assert.ok(!clearLine(eye, { ...eye, y: ceiling + 0.4 }, boxes), id)
    assert.equal(floorAt({ ...eye, y: ceiling - 0.4 }, boxes), 0, id)
    for (let floor = 1; floor < levels; floor++) {
      const y = floor * level
      for (const [u, v] of [
        [a, 0],
        [-a, 0],
        [0, b],
        [0, -b],
      ]) {
        const dx = Math.sign(u),
          dz = Math.sign(v)
        const p = { x: x + u + dx, z: z + v + dz, y, ground: true }
        assert.equal(floorAt(p, boxes), y, id)
        for (let i = 0; i < 20; i++) move(p, -0.08 * dx, -0.08 * dz, boxes)
        const clearance = dx * (p.x - x - u) + dz * (p.z - z - v)
        assert.ok(clearance >= 0.32 && clearance < 0.55, id + ' ' + JSON.stringify(p))
      }
    }
  }
  assert.equal(halls, 13)
})
test('The complete extended patrol circuit can be walked using player clearance', () => {
  for (const waypoints of patrolRoutes) {
    const way = waypoints.map(([x, z, y = 0]) => ({ x, z, y }))
    for (let i = 0; i < way.length; i++) follow(way[i], way[(i + 1) % way.length])
  }
})
test('Every additional cache has a reachable, same-level interaction with unobstructed sight', () => {
  const W = 2 * bounds.x + 1
  const reached = new Set([nav.nearest(entries[0])])
  for (const i of reached) {
    for (const j of [i - 1, i + 1, i - W, i + W, ...(nav.links.get(i)?.keys() || [])])
      if (nav.walk[j]) reached.add(j)
  }
  assert.equal(
    reached.size,
    nav.walk.reduce((a, b) => a + b, 0),
  )
  for (const entry of entries) assert.ok(reached.has(nav.nearest(entry)))
  for (const c of fixtures) {
    const {x,z,name,base:y} = c
    let accessible = false
    for (let a = -2; a <= 2 && !accessible; a++)
      for (let b = -2; b <= 2 && !accessible; b++) {
        const i = nav.nearest({ x: x + a, z: z + b, y })
        if (!reached.has(i)) continue
        const loc = nav.coords(i)
        accessible =
          distance(loc, { x, z }) < 2.85 &&
          Math.abs(loc.y - y) < 0.05 &&
          clearLine({ ...loc, y: y + 1.69 }, searchPoint(c), boxes)
      }
    assert.ok(accessible, JSON.stringify({ x, z, name, y }))
  }
})
test('Closed exits require their actual conditions and do not trigger through a slab', () => {
  const gate = outlets.find((t) => t.mode === 'pass'),
    lift = outlets.find((t) => t.mode === 'power')
  const p = { ...gate, bag: [], secured: [], y: 0 }
  assert.equal(canExit(gate, p, -1), false)
  p.secured.push('pass')
  assert.equal(canExit(gate, p, -1), true)
  Object.assign(p, lift)
  assert.equal(canExit(lift, p, 0), false)
  p.y = depth
  assert.equal(canExit(lift, p, 18), false)
  assert.equal(canExit(lift, p, -1), false)
  assert.equal(canExit(lift, p, 0), true)
  assert.equal(exitStatus(lift, p, 0), '')
  assert.ok(!clearLine({ ...p, y: 1.69 }, { ...p, y: depth + 0.7 }, boxes))
  const raid = { p, selectedExit: lift, power: -1 }
  assert.ok(relays.includes(destination(raid)))
  raid.power = 17
  assert.equal(destination(raid), lift)
})
test('Atlas resolves the roof above both two- and three-storey buildings', () => {
  for (const [x, z, , , , , n, , , roof] of blocks) {
    if (!roof) continue
    const raid = { nav, zoom: 1, layer: 3 }
    assert.equal(layerOf(4.2 * n, x, z), 3)
    assert.equal(onMap(raid, { x, z }), 'pin')
    assert.ok(Math.abs(raid.waypoint.y - 4.2 * n) < 0.01)
  }
})
test('All four skybridges keep the middle lane clear between doorways', () => {
  for (const [x, z, dx, dz] of [
    [-10, -112.35, 22, 0],
    [-15, 108.65, 28, 0],
    [-143, -17, 0, 21],
    [142, -17, 0, 21],
  ]) {
    const p = { x, z, y: 4.2, ground: true }
    const steps = Math.ceil(Math.hypot(dx, dz) / 0.065)
    for (let i = 0; i < steps; i++) {
      move(p, dx / steps, dz / steps, boxes, 0.32, 1.69)
      p.y = floorAt(p, boxes)
      assert.ok(Math.abs(p.y - 4.2) < 0.01)
    }
    assert.ok(distance(p, { x: x + dx, z: z + dz }) < 0.1)
  }
})

test('The irregular rim protects the western notch and leaves the southeast spur open', () => {
  assert.equal(area, 716514)
  assert.ok(inside(380, 352))
  for (const [x, z] of [
    [-380, 352],
    [0, 440],
    [506, -463],
    [-510, -540],
    [-441, 210],
  ]) {
    assert.equal(inside(x, z), false)
    assert.equal(nav.nearest({ x, z }), -1)
    assert.equal(onMap({ nav, zoom: 1, layer: 0 }, { x, z }), undefined)
  }
  for (let i = 0; i < perimeter.length; i++) {
    const [x, z] = perimeter[i],
      [a, b] = perimeter[(i + 1) % perimeter.length]
    const l = Math.hypot(a - x, b - z)
    const p = { x: (x + a) / 2 - ((b - z) / l) * 6, z: (z + b) / 2 + ((a - x) / l) * 6, y: 0, ground: true }
    p.y = floorAt(p, boxes)
    for (let k = 0; k < 140; k++) {
      move(p, (0.08 * (b - z)) / l, (-0.08 * (a - x)) / l, boxes)
      p.y = floorAt(p, boxes)
    }
    assert.ok(inside(p.x, p.z), JSON.stringify({ i, p }))
  }
})

test('The portal under the dam, the new timber crossing and both ends of the cave connect', () => {
  for (const [start, end, limit] of [
    [{ x: -66, z: -327 }, { x: -66, z: -153 }, 185],
    [{ x: -246, z: 16 }, { x: -213, z: 16 }, 37],
    [{ x: -255, z: -61 }, { x: -255, z: -17 }, 55],
  ]) {
    assert.ok(nav.route(start, end).length < limit)
    assert.ok(distance(follow(start, end), end) < 2)
    assert.ok(distance(follow(end, start), start) < 2)
  }
  const wet = (x, z) => boxes.local(x, z).some(b => b.water && x > b.left && x < b.right && z >= b.top && z < b.bottom)
  assert.equal(wet(-226, 16), false)
  assert.equal(wet(-226, 11), true)
  assert.equal(wet(-226, 21), true)
})

test('Every freight yard has an accessible centre and both additional patrols are traversable', () => {
  for (const [index] of freight) {
    const [x, z] = sites[index]
    const pin = { x, z, y: 0 }
    assert.ok(distance(follow(entries[7], pin), pin) < 3)
    for (const route of escortLoops(pin))
      for (let j = 0; j < route.length; j++) {
        const loc = ([x, z]) => ({ x, z, y: 0 })
        follow(loc(route[j]), loc(route[(j + 1) % route.length]))
      }
  }
})
test('Shift, ferry and light-travel extraction rules are enforced at the gate', () => {
  const p = { bag: [], secured: [], clock: RAID_SECONDS, dispatch: dispatch(991), y: 0 }
  assert.equal(RAID_SECONDS - berthTime, 4 * 60)
  const gate = (id) => outlets.find((e) => e.id === id)
  const permitted = (id) => canExit(gate(id), { ...p, x: gate(id).x, z: gate(id).z }, -1)
  assert.notEqual(permitted('F'), permitted('G'))
  assert.ok(permitted(p.dispatch.road))
  assert.ok(!permitted('J'))
  p.clock = berthTime
  assert.ok(permitted('J'))
  p.bag = ['power', 'power']
  assert.ok(permitted('H'))
  p.secured = ['cell']
  assert.ok(!permitted('H'))
  for (const id of ['A', 'B', 'D']) assert.ok(permitted(id))
})

test('Both pier approaches lead to the same gate and do not create a path across open water', () => {
  const direct = [{ x: 372, z: 484 }, { x: 372, z: 494 }, landing]
  const service = [{ x: 351, z: 485 }, { x: 352, z: 500 }, { x: 355, z: 506 }, { x: 364, z: 506 }, landing]
  for (const sequence of [direct, service])
    for (let i = 1; i < sequence.length; i++) {
      const a = sequence[i - 1],
        b = sequence[i]
      assert.ok(nav.route(a, b).length < distance(a, b) + 4)
      assert.ok(distance(follow(a, b), b) < 1.5)
    }
  assert.deepEqual(waterIntervals(inlet, 495, 342, 402), [
    [342, 348],
    [354, 367],
    [377, 402],
  ])
  assert.deepEqual(waterIntervals(inlet, 506, 330, 411), [
    [330, 348],
    [379, 411],
  ])
  assert.equal(nav.nearest({ x: 379, z: 536 }), -1)
  const p = { x: 375, z: 508, y: 0, ground: true }
  for (let i = 0; i < 100; i++) {
    move(p, 0.08, 0, boxes)
    p.y = floorAt(p, boxes)
  }
  assert.ok(p.x > 378.5 && p.x < 379)
  // A point at a concave seam must never be snapped across a blocked strip.
  Object.assign(p, { x: 379.15, z: 515 })
  move(p, 0.08, 0.08, boxes)
  assert.ok(Math.hypot(p.x - 379.15, p.z - 515) < 0.12)
})

test('The bow stays inside the bay, slows to a stop and shares the same second as J extraction', () => {
  const p = { ...landing, y: 0 }
  let previous = Infinity
  for (let t = approachSeconds; t >= -1; t -= 0.125) {
    p.clock = berthTime + t
    const boat = ferryAt(p.clock)
    assert.equal(canExit(landing, p, 0), boat.docked)
    assert.equal(boat.remaining, Math.ceil(Math.max(t, 0)))
    assert.ok(boat.z <= previous)
    previous = boat.z
    for (const offset of [-10.3, 0, 9.41]) {
      const z = boat.z + offset * Math.cos(boat.yaw)
      const x = boat.x + offset * Math.sin(boat.yaw)
      const [l, r] = channelAt(inlet.rows, z)
      assert.ok(waterIntervals(inlet, z, l, r).some(([a, b]) => x - 3 > a && x + 3 < b))
    }
  }
  assert.equal(ferryAt(berthTime).speed, 0)
  assert.equal(ferryAt(berthTime + 0.005).remaining, 1)
  assert.deepEqual(ferryAt(berthTime), ferryAt(200))
})

test('Every exterior road centre has two metres of clearance on each side and a graded surface', () => {
  for (const path of trails)
    for (let j = 1; j < path.length; j++) {
      const [a, b] = path[j - 1],
        [x, z] = path[j]
      const distance = Math.hypot(x - a, z - b)
      const n = Math.ceil(distance * 2)
      let last = elevation(a, b)
      for (let i = 0; i <= n; i++) {
        const u = a + ((x - a) * i) / n,
          v = b + ((z - b) * i) / n,
          h = elevation(u, v)
        assert.ok(inside(u, v))
        assert.ok((Math.abs(h - last) * n) / distance < 0.168)
        last = h
        const obstruction = boxes
          .local(u, v)
          .find((box) => box.y < h + 1.75 && box.y + box.h > h + 0.081 && nearRect(u, v, 2, box))
        assert.equal(obstruction, undefined, JSON.stringify({ u, v, obstruction }))
      }
    }
})

test('每种物资图标可在所在楼层定位，目标格可以直接搜索', () => {
  const crates = fixtures.map(c => ({ ...c, contents: ['wire'] }))
  const raid = { world: { solids: boxes }, p: entries[0], nav, filter: 0, zoom: 13, crates }
  for (const t of crates) {
    raid.layer = layerOf(t.base, t.x, t.z)
    assert.equal(crateAt(raid, t), t)
    const pin = approachBox(raid, t)
    assert.ok(pin, JSON.stringify(t))
    assert.ok(distance(pin, t) < 2.85)
    assert.equal(layerOf(pin.y, pin.x, pin.z), raid.layer)
    assert.ok(clearLine({ ...pin, y: pin.y + 1.69 }, searchPoint(t), boxes))
    assert.equal(crates[pin.boxId], t)
  }
  raid.filter = 5
  assert.equal(crateAt(raid, crates.at(-1)), undefined)
})

test('选择箱子经停或 Shift 标记时保留撤离点，罗盘指向当前路线', () => {
  const crates = fixtures.map(c => ({ ...c, contents: ['aid'] }))
  const selectedExit = outlets[3]
  const raid = { world: { solids: boxes }, p: entries[1], selectedExit, nav, zoom: 13, layer: 0, crates }
  // The west room of the rehabilitation wing is straight ahead of the west spawn.
  const t = crates.find((c) => c.id === 'block.22.store')
  assert.equal(onMap(raid, t), 'pin')
  assert.equal(raid.selectedExit, selectedExit)
  assert.equal(destination(raid), raid.via)
  assert.equal(crates[raid.via.boxId], t)
  raid.course = { to: raid.via, path: nav.route(raid.p, raid.via) }
  assert.equal(guidance(raid).loot, true)
  assert.ok(Math.abs(guidance(raid).turn) < 31)
  assert.equal(onMap(raid, { x: -162, z: 80 }, true), 'pin')
  assert.equal(raid.selectedExit, selectedExit)
  assert.equal(destination(raid), raid.via)
  assert.equal(raid.via.boxId, undefined)
  assert.equal(onMap(raid, { x: -162, z: 80 }), 'pin')
  assert.equal(raid.selectedExit, null)
})

test('山路标牌和护栏的碰撞贴合路肩，路牌立柱保持双向可通行', () => {
  const posts = boxes.filter((b) => b.verge)
  assert.equal(posts.filter((b) => b.verge === 'sign').length, portals.length * 2)
  for (const b of posts) {
    assert.ok(b.slope)
    const y = elevation(b.x, b.z)
    assert.ok(y > b.y && y < b.y + b.h)
    if (b.verge === 'rail') assert.ok(b.y + b.h - y > 0.39 && b.y + b.h - y < 1.23)
    assert.ok(inside(b.x, b.z))
  }
})

test('North terrace is accessible from either street, and the 3F clock link crosses above the road', () => {
  const door = { x: -26, z: -130, y: 4.2 }
  for (const [x, z] of [
    [-47.47, -133],
    [-12.39, -150],
  ]) {
    const start = { x, z, y: 0 }
    const path = nav.route(start, door)
    assert.ok(path.some((p) => p.stair && Math.abs(p.x - x) < 0.01))
    assert.ok(path.length < 53)
    follow(start, door)
    follow(door, start)
  }
  for (const [y, z] of [
    [8.4, -127.65],
    [4.2, -112.35],
  ]) {
    for (const s of [-1, 1]) {
      const from = { x: 13 * s, y, z },
        to = { x: -13 * s, y, z }
      const path = nav.route(from, to)
      assert.ok(path.length <= 29 && path.length >= 24)
      assert.ok(path.every((q) => q.y === y))
      follow(from, to)
    }
  }
})
test('The stepped west gate spans the canal without touching water or cutting through the landing', () => {
  const start = { x: -167, z: -41, y: 0 }
  for (const x of [-164, -145]) {
    const target = { x, z: -89, y: 0 }
    for (const [a, b] of [
      [start, target],
      [target, start],
    ]) {
      const path = nav.route(a, b)
      assert.ok(path.length < 94 && path.length > 50)
      assert.ok(path.some((p) => p.x === -167 && p.stair))
      assert.ok(path.some((p) => p.x === x && p.stair))
      assert.ok(path.some((p) => p.z === -63 && p.y === 4.2 && p.x < -155))
      assert.ok(path.every((p) => Math.abs(p.z + 63) >= 10 || p.y === 4.2))
      follow(a, b)
    }
  }
})

test('绕行和直达均沿实际可走路径到达，地下撤离先经过供电柜', () => {
  let saved = 0
  for (const [entry, id] of [
    [9, 'J'],
    [3, 'H'],
    [4, 'F'],
    [1, 'G'],
    [2, 'E'],
    [5, 'E'],
  ]) {
    const p = { ...entries[entry], y: 0, ground: true },
      end = outlets.find((e) => e.id === id)
    const raid = { p, nav, manifest: dispatch(17 + 997 * entry), selectedExit: end, queue: [], power: -1 }
    const direct = journey(raid, false, true, true)
    const detour = journey(raid, true, false, true)
    for (const plan of [direct, detour]) {
      assert.equal(plan.all.at(-1), end)
      assert.equal(plan.legs.length, id === 'E' ? 2 : 1)
      for (const [i, [start, steps]] of plan.legs.entries()) {
        const dest = plan.all[i]
        const actual = follow(start, dest, steps)
        assert(distance(actual, dest) < 2.85)
        if (dest !== end)
          assert(relays.some((panel) => distance(panel, actual) < 2.7 && Math.abs(panel.y - actual.y) < 1))
      }
    }
    assert(direct.metres <= detour.metres + 1)
    saved += direct.exposed - detour.exposed
    if (id === 'E') {
      raid.power = 12
      assert.deepEqual(journey(raid, false, true, true).all, [end])
    }
  }
  assert(saved > 250)
})

test('档案库南侧落点可以查台账，主楼一层与南北通道都能到达', () => {
  for (const start of [
    { x: -35, z: -130, y: 0 },
    { x: 35, z: -110, y: 0 },
    { x: 8, z: -83, y: -6 },
    { x: 0, z: 76, y: -6 },
  ]) {
    const p = follow(start, registerStop)
    assert(atRegister(p))
  }
})

test('地下图初始视野包含电梯标记，放大与拖动均能点选 E', () => {
  const r = { zoom: minMapZoom(4), layer: 4, centerX: 0, centerZ: 0, crates: [] }
  const exit = outlets.find((g) => g.id === 'E')
  const e = { target: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 1000 }) } }
  for (let i = 0; i < 6; i++) {
    const { x, z, s } = projectMap(r)
    e.clientX = (exit.x - x) * s + 500
    e.clientY = (exit.z - z) * s + 500
    assert.ok(e.clientY < 972 && e.clientY > 28)
    assert.equal(onMap(r, mapPoint(r, e)), 'route-' + outlets.indexOf(exit))
    zoomMap(r, { ...e, deltaY: -1 })
    panMap(r, exit, { ...e, clientY: 500 })
  }
})

test('行政中心三个楼层都能从室内穿过两翼，主楼梯连接接待厅、办公区和会议室', () => {
  for (let floor = 0; floor < 3; floor++) {
    const y = level * floor
    for (const z of [-128, -112]) {
      const a = { x: -13, z, y }, b = { x: 14, z, y }
      const path = nav.route(a, b)
      assert.ok(path.every((p) => p.y === y && Math.abs(p.z + 120) < 13))
      assert.ok(distance(follow(a, b, path), b) < 0.14)
    }
    const opening = (h) => clearLine({ x: 3, y: y + h, z: -109 }, { x: 3, y: y + h, z: -105 }, boxes)
    assert.ok(!opening(0.72))
    assert.ok(opening(1.5))
    assert.ok(!opening(3.1))
  }
  const start = { x: 0.5, y: 0, z: -106 }
  const end = { x: -3.5, y: 8.4, z: -119 }
  const path = nav.route(start, end)
  assert.ok(path.every((p) => p.x > -8 && p.x < 9))
  assert.ok(distance(follow(start, end, path), end) < 0.8)
})

test('行政中心南北门与各条闸机通道保持净空，二层玻璃隔间可进出，东翼机房能穿行', () => {
  for (const [x, z1, z2, y] of [
    [0.5, -136, -126.5, 0],
    [0.5, -104, -119, 0],
    [-1.26, -115.3, -118.4, 0],
    [2.26, -115.3, -118.4, 0],
    [0.5, -112, -116.08, level],
    [26, -114.27, -125.41, level],
  ]) {
    const p = { x, y, z: z1, ground: true }
    const steps = Math.ceil(Math.abs(z2 - z1) / 0.06)
    for (let i = 0; i < steps; i++) {
      move(p, 0, (z2 - z1) / steps, boxes, 0.32, 1.69)
      p.y = floorAt(p, boxes)
    }
    assert.ok(Math.abs(p.z - z2) < 0.01 && Math.abs(p.y - y) < 0.01, JSON.stringify({ p, z2 }))
  }
})

test('接待大厅上方有真实挑空，二层回廊三面拦挡，南窗通道可以绕到办公室入口', () => {
  const opening = { x: 0.5, z: -109.5, y: level }
  assert.equal(floorAt(opening, boxes), 0)
  assert.ok(clearLine({ ...opening, y: 1.64 }, { ...opening, y: level + 1.64 }, boxes))
  for (const [x, z, dx, dz] of [
    [0.5, -112.35, 0, 0.06],
    [-6.5, -109, 0.06, 0],
    [7.5, -109, -0.06, 0],
  ]) {
    const p = { x, y: level, z, ground: true }
    for (let i = 0; i < 28; i++) move(p, dx, dz, boxes)
    assert.equal(floorAt(p, boxes), level)
    assert.ok(distance(p, { x, z }) < 1)
  }
  const a = { x: -6.48, y: level, z: -109 }
  const b = { x: 0.5, y: level, z: -116 }
  const path = nav.route(a, b)
  assert.ok(path.every((p) => p.y === level))
  assert.ok(distance(follow(a, b, path), b) < 0.8)
})
