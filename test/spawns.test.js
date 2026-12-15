import test from 'node:test'
import assert from 'node:assert/strict'
import { collisionMap } from '../tools/collision-map.mjs'
import { Raid } from '../src/raid.js'
import { entries } from '../src/basin.js'
import { sites } from '../src/valley.js'
import { transit } from '../src/transit.js'
import { base, distance, floorAt, move } from '../src/rules.js'

const solids = collisionMap()
const nav = transit(solids)

test('每个入场点沿八个移动方向均可直接走出三米', () => {
  for (const entry of entries) {
    for (let i = 0; i < 8; i++) {
      const angle = entry.yaw + (i * Math.PI) / 4
      const p = { ...entry, y: 0, ground: true }
      p.y = floorAt(p, solids)
      for (let j = 0; j < 40; j++) {
        move(p, -Math.sin(angle) * 0.08, -Math.cos(angle) * 0.08, solids, 0.32, 1.69)
        p.y = floorAt(p, solids)
      }
      assert.ok(distance(entry, p) > 3, entry.name + ' ' + angle)
    }
  }
})

test('各货运班次下，原地入场前五秒不会引起巡逻员警觉', () => {
  const effects = { reset() {} }
  const actor = { rig: {}, pack: {}, shadow: {}, animate() {} }
  const raid = Object.assign(Object.create(Raid.prototype), {
    nav,
    profile: base(),
    runNumber: 0,
    world: { solids, terrain: {}, cases: [] },
    render: { cam: {} },
    view: { effects },
    decals: effects,
    sparks: [],
    guards: Array.from({ length: 128 }, () => actor),
    sound: { effect() {} },
    camera() {},
    footstep() {},
    impact() {},
  })
  for (const [entry, location] of entries.entries()) {
    for (const [x, z, site] of sites) {
      raid.entry = entry
      raid.manifest = { x, z, seed: 1 }
      raid.reset()
      const { p, enemies } = raid
      assert.ok(enemies.length && p.x === location.x && p.z === location.z)
      p.y = floorAt(p, solids)
      raid.render.cam.position = { x: p.x, y: p.y + p.height, z: p.z }
      // Include the two extra guards. Begin with everyone looking straight at
      // the player to avoid random starting directions weakening the test.
      for (const g of enemies) g.facing = Math.atan2(p.x - g.x, p.z - g.z)
      for (let i = 0; i < 300; i++) {
        raid.updateGuards(1 / 60)
        const guard = enemies.find((g) => g.alert > 0)
        if (guard) assert.fail(JSON.stringify({ entry: location.name, site, time: i / 60, route: guard.way }))
      }
    }
  }
})
