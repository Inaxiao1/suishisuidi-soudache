import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { spillwayWorld } from '../server/map.js'
import { planSpawns } from '../server/placements.js'
import { provision } from '../server/roster.js'
import { openGateway } from '../server/gateway.js'
import { connectRoom } from '../src/adapters/roomClient.js'
import { loadProfile } from '../src/application/profile.js'
import { newPlayer } from '../src/simulation/player.js'
import { createPrediction } from '../src/online/prediction.js'
import { advanceMovement } from '../src/simulation/locomotion.js'
import { STEP } from '../src/simulation/timing.js'
import { inReach, interactionPriority } from '../src/simulation/interaction.js'
import { distance } from '../src/simulation/geometry.js'
const world = spillwayWorld()
const move = { dx: 0, dz: 1, run: false, crouch: false, yaw: 0, aim: false, pitch: 0 }
async function until(condition) {
  const end = Date.now() + 5000
  while (!condition()) {
    if (Date.now() > end) throw Error('未收到房间确认')
    await delay(10)
  }
}

test('48 个入场点不重叠，双席均可搜索同一箱，面前的掉落优先于身后箱子', () => {
  const all = planSpawns(world, 48)
  assert.equal(new Set(all.map((s) => s.entry)).size, world.map.entries.length)
  for (const [i, s] of all.entries()) {
    assert.ok(world.inside(s.spawn.x, s.spawn.z))
    for (const other of all.slice(0, i)) assert.ok(distance(s.spawn, other.spawn) >= 1.2)
  }
  const pair = planSpawns(world, 2)
  const box = world.map.containers.find((c) => c.id === 'yard.south-supply')
  for (const { spawn } of pair) assert.ok(inReach({ ...spawn, height: 1.69 }, box, world.solids))
  const player = { x: -2.5, z: 27.04, y: 0, height: 1.69, pitch: -0.76, yaw: -Math.PI / 2 }
  const drop = { x: -1.11, z: 27.04, base: 0, dynamic: true }
  assert.ok(distance(player, box) < distance(player, drop))
  assert.ok(interactionPriority(player, drop) < interactionPriority(player, box))
})

test('预测回放只更新位置，保留本地视角和未确认动作，不重复执行经济或表现', () => {
  const p = newPlayer(loadProfile().profile)
  const prediction = createPrediction(p, world.solids, { x: 0, z: 0 })
  const before = { ...p, yaw: 0, slideDir: { x: 0, z: 0 } }
  prediction.accept({ self: before, tick: 40, ack: 0 }, true)
  const bag = p.bag
  for (let i = 0; i < 6; i++) {
    advanceMovement(p, world.solids, STEP, move)
    prediction.record(move)
  }
  const z = p.z,
    phase = p.phase
  p.yaw = 1
  const mid = { ...before }
  for (let n = 0; n < 4; n++) advanceMovement(mid, world.solids, STEP, move)
  prediction.accept({ self: mid, tick: 44, ack: 1 })
  assert.equal(p.phase, phase)
  assert.equal(p.yaw, 1)
  assert.equal(p.z, z)
  assert.equal(p.bag, bag)
  assert.equal(prediction.ahead, 2)
  prediction.impulse(2, 'jump')
  prediction.accept({ self: mid, tick: 46, ack: 1 })
  assert.ok(!p.ground && p.vy > 0)
  prediction.accept({ self: mid, tick: 47, ack: 2 })
  assert.ok(p.ground)
  prediction.accept({ self: { ...mid, x: 200 }, tick: 87, ack: 3 })
  assert.equal(p.x, 200)
  assert.equal(prediction.camera(0.1).x, 0)
})

test('所有席位在结算后确认才进入下一局，快照和序号重新开始', async (t) => {
  const first = provision(world)
  const tickets = new Map([
    ['a', 'player-1'],
    ['b', 'player-2'],
  ])
  let rounds = 1
  const host = await openGateway(first, tickets, {
    nextRoom: () => {
      rounds++
      return provision(world)
    },
  })
  t.after(() => host.close())
  const votes = []
  const [a, b] = await Promise.all(
    [...tickets.keys()].map((ticket) =>
      connectRoom(host.url, ticket, { Socket: WebSocket, onVotes: (v) => votes.push(v.ready) }),
    ),
  )
  assert.equal(a.again(), false)
  assert.equal(a.send('abandon'), 1)
  await until(() => a.read().finished)
  assert.ok(a.again())
  await until(() => votes.includes(1))
  assert.equal(rounds, 1)
  assert.equal(b.send('abandon'), 1)
  await until(() => b.read().finished)
  assert.equal(rounds, 1)
  assert.ok(b.again())
  await until(() => a.read().tick > 0 && !a.read().finished && !b.read().finished)
  assert.equal(rounds, 2)
  assert.notEqual(a.read().room, first.hello.room)
  assert.equal(b.read().room, a.read().room)
  assert.equal(a.read().ack, 0)
  assert.equal(a.send('move', move), 1)
  await until(() => a.read().ack === 1)
  a.close()
  b.close()
})

test('本机持久房间候场取消不扣款，同一档案新进程重开仍保留单次结算', async (t) => {
  const { openProfiles } = await import('../server/profiles.js')
  const dir = mkdtempSync(join(tmpdir(), 'spillway-online-'))
  const file = join(dir, 'profiles.sqlite')
  let store = openProfiles(file)
  t.after(() => {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const accounts = ['one', 'two']
  assert.throws(() => provision(world, { accounts: ['one', 'one'], store }), /档案名/)
  provision(world, { store, accounts, kits: ['DL2-01-01101100'] })
  store.close()
  store = openProfiles(file)
  assert.equal(store.acquire('one').credits, 10000)
  store.close()
  store = openProfiles(file)
  const room = provision(world, { store, accounts })
  const host = await openGateway(
    room,
    new Map([
      ['a', 'player-1'],
      ['b', 'player-2'],
    ]),
    { persistent: true },
  )
  t.after(() => host.close())
  const [a, b] = await Promise.all(['a', 'b'].map((k) => connectRoom(host.url, k, { Socket: WebSocket })))
  assert.equal(a.hello.persistent, true)
  assert.equal(a.hello.again, false)
  a.send('abandon')
  b.send('abandon')
  await until(() => a.read().finished && b.read().finished)
  a.close()
  b.close()
  store.close()
  store = openProfiles(file)
  for (const name of accounts) {
    const p = store.acquire(name)
    assert.equal(p.runs, 1)
    assert.equal(p.pending, undefined)
    assert.equal(p.gear.weapon, 0)
  }
})
