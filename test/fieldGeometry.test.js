import test from 'node:test'
import assert from 'node:assert/strict'
import { spillwayWorld } from '../server/map.js'
import { branchDecks, channels, channelAt, inside, limits } from '../src/valley.js'
import { waterIntervals } from '../src/coast.js'
import { advanceContact, initActions } from '../server/contest.js'
import { loadProfile } from '../src/application/profile.js'
import { newPlayer } from '../src/simulation/player.js'
import { advanceMovement } from '../src/simulation/locomotion.js'
import { advanceTrace, createTrace, sightOrigin } from '../src/simulation/fieldEffects.js'
import { command, isCommand } from '../src/simulation/protocol.js'
import { clearLine, floorAt, move, rayBlock } from '../src/simulation/geometry.js'
import { findTraversal } from '../src/simulation/traversal.js'

const { solids } = spillwayWorld()
const forward = { x: 0, y: 0, z: -1 }
const actor = (x, y, z) => newPlayer(loadProfile().profile, { x, y, z })

test('双向实弹穿过西北楼的空窗及上方玻璃，窗台和过梁仍挡弹', () => {
  const x = -144.9
  for (const sign of [-1, 1]) {
    for (const eye of [0.5, 1.68, 2.85, 3.35]) {
      const p = actor(x, eye - 1.68, -126 + 2 * sign)
      initActions(p)
      const target = { x, y: p.y, z: -126 - 2 * sign, hp: 100 }
      const state = { tick: 1, traces: [], radius: 120 }
      Object.assign(p, {
        gear: { weapon: 1 }, slot: 0, aim: 1, aimClock: 0, height: 1.68, ammo: 30,
        request: { yaw: sign === 1 ? 0 : Math.PI, pitch: 0 },
      })
      advanceContact(p, state, solids)
      const hit = advanceTrace(state.traces[0], [target], 1)
      if (eye === 1.68 || eye === 2.85) assert.equal(hit?.to, target)
      else assert.equal(hit?.wall, true)
    }
  }
})

test('室内玻璃不吸收斜射子弹，仍隔开移动和搜刮交互', () => {
  const pane = solids.find(b => b.pane && b.h > 2 && b.w > 2 && b.d < 0.1)
  const from = { x: pane.x - 0.45, y: pane.y + 1, z: pane.z + 0.6 }
  const to = { x: pane.x + 0.45, y: from.y, z: pane.z - 0.6 }
  const direction = { x: 0.6, y: 0, z: -0.8 }
  // The centreline intersects the narrow metal mullion.
  assert.ok(rayBlock(from, direction, solids, 1.5) < 0.75)
  from.x += 0.25
  to.x += 0.25
  assert.equal(rayBlock(from, direction, solids, 1.5), 1.5)
  assert.equal(clearLine(from, to, solids), false)
  assert.equal(clearLine(from, to, solids, true), true)
  const melee = createTrace({ slot: 1 }, from, { yaw: -Math.atan2(0.6, 0.8), pitch: 0 }, solids, 1)
  assert.ok(melee.wall < 0.75)
  move(from, 0, -0.6, solids)
  assert.ok(from.z > pane.bottom)
})

test('房间只接受侧身意图，探头视线从窗边露出，紧贴实体时不会把镜头推出去', () => {
  const valid = lean => isCommand(command('field', 1, 'move', { dx: 0, dz: 0, yaw: 0, run: false, crouch: false, lean }))
  for (const lean of [-1, 0, 1]) assert.ok(valid(lean))
  for (const lean of [0.5, -2, true]) assert.ok(!valid(lean))
  const p = actor(0, 0, 0)
  const wall = { left: -0.1, right: 2, top: -1.3, bottom: -1.1, y: 0, h: 3 }
  assert.ok(rayBlock(sightOrigin(p, [wall]), forward, [wall], 5) < 2)
  for (let i = 0; i < 30; i++) advanceMovement(p, [wall], 1 / 60, { lean: 1 })
  const eye = sightOrigin(p, [wall])
  assert.ok(eye.x < -0.2 && eye.x > -0.32)
  assert.equal(rayBlock(eye, forward, [wall], 5), 5)
  const side = { ...wall, left: -1, right: -0.17, bottom: 1 }
  assert.ok(sightOrigin(p, [wall, side]).x >= -0.12)
})

test('西溪不能步行、跳过岸线或从高处踩水，木桥保持贯通，水面不会挡弹', () => {
  const water = solids.find(b => b.water && b.left < -230 && b.top <= 11.5 && b.bottom > 11.5)
  for (const y of [0, 1.6, 6]) {
    const p = actor(-245, y, 11.5)
    for (let i = 0; i < 350; i++) move(p, 0.1, 0, solids)
    assert.ok(p.x < water.left && p.x > water.left - 0.5)
    p.yaw = -Math.PI / 2
    assert.equal(findTraversal(p, solids), null)
  }
  assert.ok(floorAt({ x: -226, z: 11.5, y: 2 }, solids) < 0)
  assert.equal(rayBlock({ x: -226, y: 0.5, z: 12.5 }, forward, solids, 2), 2)
  const crossing = actor(-245, 0, 16)
  for (let i = 0; i < 350; i++) {
    move(crossing, 0.1, 0, solids)
    assert.ok(floorAt(crossing, solids) >= 0)
  }
  assert.ok(crossing.x > -211)
})

test('景观池的碰撞顶面不能作为攀爬或站立点', () => {
  const basin = solids.find(b => b.basin && b.h > 0.5)
  const p = actor(basin.x, 1.8, basin.bottom + 0.4)
  move(p, 0, -0.35, [basin])
  assert.ok(p.z >= basin.bottom + 0.31)
  p.z = basin.z
  assert.equal(floorAt(p, [basin]), 0)
})

test('行政中心两层楼梯的玻璃护栏可透射，立柱和扶手仍然遮挡', () => {
  const rails = solids.filter(b => b.pane && b.h === 1.06 && b.w === 3.08)
  assert.equal(rails.length, 2)
  for (const rail of rails) {
    const fire = (dx, h) => rayBlock({ x: rail.x + dx, y: rail.y + h, z: rail.z + 0.5 }, forward, solids, 1)
    assert.equal(fire(0.51, 0.81), 1)
    assert.ok(fire(0, 0.81) < 0.5)
    assert.ok(fire(0.51, 1.06) < 0.5)
  }
})

test('三片外部水域从左岸到右岸都有阻挡，西溪每座桥的中心线可以走通', () => {
  for (const channel of channels) {
    const { rows, cuts = [] } = channel
    let samples = 0
    for (let row = rows[0][0]; row < Math.min(limits.z, rows.at(-1)[0]); row++) {
      if (cuts.some(([start, end]) => row >= start && row < end)) continue
      // Probe the two extremes of the slope as well as the centre of each strip.
      for (const dz of [0.03, 0.5, 0.97]) {
        const z = row + dz
        for (const [left, right] of waterIntervals(channel, z, ...channelAt(rows, z))) {
          for (const fraction of [0.005, 0.25, 0.5, 0.75, 0.995]) {
            const x = left + (right - left) * fraction
            if (!inside(x, z)) continue
            const covered = solids.local(x, z).some(
              b => b.water && x >= b.left && x <= b.right && z >= b.top && z <= b.bottom,
            )
            assert.ok(covered, '水面缺口 ' + x + ', ' + z)
            samples++
          }
        }
      }
    }
    assert.ok(samples > 0)
  }
  for (const { x, z, length } of branchDecks) {
    const p = actor(x - length / 2, 0, z)
    const steps = Math.ceil(length / 0.1)
    for (let i = 0; i < steps; i++) {
      move(p, length / steps, 0, solids)
      p.y = floorAt(p, solids)
      assert.ok(p.y >= 0, '桥面缺口 ' + p.x + ', ' + z)
    }
    assert.ok(Math.abs(p.x - x - length / 2) < 1e-6)
  }
})
