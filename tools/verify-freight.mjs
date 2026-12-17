// Exercise both route-planning modes for one reproducible manifest per yard.
// This is a geometry check. Gate requirements and rewards have separate tests.
import assert from 'node:assert/strict'
import { searchPoint } from '../src/content/maps/furnishing.js'
import { collisionMap } from './collision-map.mjs'
import { entries, outlets, relays } from '../src/basin.js'
import { currentMap } from '../src/content/maps/index.js'
import { transit } from '../src/transit.js'
import { journey, shipmentPlan } from '../src/atlas.js'
import { dispatch, loadCases, freight, stream } from '../src/dispatch.js'
import { distance, move, floorAt, clearLine } from '../src/rules.js'
import { setVia } from '../src/paths.js'

const solids = collisionMap(),
  nav = transit(solids)
const sockets = currentMap.containers
const manifests = new Map(),
  random = stream(61214)
for (let n = 0; n < 4096 && manifests.size < freight.length; n++) {
  const m = dispatch(Math.floor(random() * 4294967296))
  if (!manifests.has(m.site)) manifests.set(m.site, m)
}
assert.equal(manifests.size, freight.length)
const metres = [],
  issues = []
let visits = 0
function follow(player, path, goal, raid) {
  for (const node of path) {
    let ticks = 0
    while (distance(player, node) > 0.06 && ticks++ < 75) {
      const a = Math.atan2(node.x - player.x, node.z - player.z)
      move(player, 0.07 * Math.sin(a), 0.07 * Math.cos(a), solids, 0.32, 1.69)
      player.y = floorAt(player, solids)
    }
    assert(
      distance(player, node) < 0.13 && Math.abs(node.y - player.y) < 0.8,
      '通道阻塞 ' + JSON.stringify({ x: player.x, z: player.z, node }),
    )
  }
  assert(
    distance(player, goal) < 2.95 && Math.abs((goal.y ?? goal.base ?? 0) - player.y) < 1.15,
    '未到达目标 ' + goal.name,
  )
  if (goal.boxId != null) {
    let best = 2.85,
      nearest
    for (const box of raid.crates) {
      const d = distance(box, player)
      if (!box.contents.length || d >= best || Math.abs(player.y - box.base) >= 1.6) continue
      if (!clearLine({ ...player, y: player.y + 1.69 }, searchPoint(box), solids))
        continue
      best = d
      nearest = box
    }
    assert(nearest === raid.crates[goal.boxId], '经停点无法选中指定箱 ' + goal.boxId)
    visits++
  } else if (!goal.id)
    assert(
      relays.some((q) => Math.abs(player.y - q.y) < 1.35 && distance(q, player) < 2.7),
      '无法接入电源',
    )
}
for (const manifest of manifests.values()) {
  const selectedExit = outlets.find((e) => e.id === manifest.destination)
  const crates = loadCases(sockets, manifest)
  const lengths = []
  for (const entry of entries)
    for (const quiet of [false, true]) {
      try {
        const p = { ...entry, y: 0 }
        p.y = floorAt(p, solids)
        const raid = { manifest, crates, world: { solids }, nav, p, selectedExit, power: -1, quiet }
        const order = shipmentPlan(raid)
        assert.equal(new Set(order.map((v) => v.boxId)).size, 3)
        setVia(raid, order)
        const plan = journey(raid, quiet)
        assert.equal(plan.all.length, selectedExit.mode === 'power' ? 5 : 4)
        const person = { ...p, ground: true }
        for (const [i, [, path]] of plan.legs.entries()) follow(person, path, plan.all[i], raid)
        lengths.push(plan.metres)
        metres.push(plan.metres)
      } catch (e) {
        issues.push([manifest.name, entry.name, quiet ? '绕行' : '直达', e.message])
      }
    }
  console.log(
    manifest.site,
    '→',
    selectedExit.id,
    lengths.length,
    '条',
    Math.min(...lengths),
    '-',
    Math.max(...lengths),
    'm',
  )
}
console.log('通行', metres.length, '条　货物交互', visits, '次　异常', issues.length)
if (issues.length) {
  console.error(issues)
  process.exitCode = 1
}
