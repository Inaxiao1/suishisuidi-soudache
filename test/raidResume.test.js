import test from 'node:test'
import assert from 'node:assert/strict'
import { createRoom } from '../server/room.js'
import { spillwayWorld } from '../server/map.js'
import { loadProfile } from '../src/application/profile.js'
import { beginRun, saveRun, finishRun } from '../src/application/expedition.js'
import { newPlayer } from '../src/simulation/player.js'
import { issueRelief, reclaimRelief, reliefDelay } from '../src/simulation/room/relief.js'
import { moveGear } from '../src/simulation/room/raidGear.js'
import { fallenPack } from '../src/simulation/room/inventory.js'
import { TICK_HZ, reconnectSeconds } from '../src/simulation/timing.js'

function broke() {
  const q = loadProfile().profile
  q.credits = q.gear.weapon = 0
  q.gearUids = {}
  return q
}

test('掉线四分钟重进同一撤离局，保留借用枪和弹药，超时才结算一次', () => {
  const q = broke()
  const graceTicks = TICK_HZ * reconnectSeconds('squad')
  assert.equal(reconnectSeconds('duel'), 45)
  const room = createRoom({ id: 'resume', seed: 10, world: spillwayWorld(), graceTicks })
  const a = room.admit('A', q)
  const first = a.read().self
  assert.equal(first.relief, true)
  assert.equal(first.slot, 2)
  assert.ok(first.ammo > 0)
  assert.equal(first.reserve, 2 * first.ammo)
  a.close()
  for (let i = 0; i < 240 * TICK_HZ; i++) room.step()
  const b = room.connect('A')
  assert.equal(q.runs, 0)
  assert.equal(b.read().self.ammo, first.ammo)
  b.close()
  for (let i = 0; i <= graceTicks; i++) room.step()
  assert.equal(q.runs, 1)
  assert.equal(q.gear.sidearm, 0)
  assert.equal(q.credits, 0)
})

test('借用枪不能丢弃、进存档、掉落或带出，拿到长枪恢复正常反应时间', () => {
  const q = broke(),
    p = newPlayer(q)
  beginRun(q, p)
  issueRelief(q, p)
  assert.ok(reliefDelay(p) > 0)
  assert.equal(
    moveGear(
      { p, inventory: 0 },
      { inventory: 0, type: 'swap', src: { key: 'equipped', slot: 'sidearm' }, dst: { key: 'ground' } },
      [],
      () => {},
    ),
    'denied',
  )
  saveRun(q, p)
  assert.equal(q.pending.gear.sidearm, 0)
  p.gear.weapon = 1
  assert.equal(reliefDelay(p), 0)
  reclaimRelief(p)
  assert.ok(!fallenPack(p, []).contents.includes('modsidearm1'))
  finishRun(q, p, true)
  assert.equal(q.gear.sidearm, 0)
  assert.equal(q.gear.weapon, 1)
})

test('有枪可用或买得起基础手枪时不发放', () => {
  for (const patch of [{ credits: 950 }, { stash: ['modsidearm1'] }, { prepared: ['modsidearm1'] }]) {
    const q = Object.assign(broke(), patch),
      p = newPlayer(q)
    issueRelief(q, p)
    assert.ok(!p.relief)
  }
})
