import test from 'node:test'
import assert from 'node:assert/strict'
import { spillwayWorld } from '../server/map.js'
import { createRoom } from '../server/room.js'
import { provision } from '../server/roster.js'
import { loadProfile } from '../src/application/profile.js'
import { distance, nearRect } from '../src/simulation/geometry.js'
import { command } from '../src/simulation/protocol.js'
import { encodeFrame, decodeFrame } from '../src/simulation/replication.js'
import { EXIT_SECONDS, TICK_HZ } from '../src/simulation/timing.js'

const world = spillwayWorld()
const squad = (id, ...names) => ({ id, members: names.map((name) => ({ name })) })
const pair = squad('s1', '江岸', '北峡')
const fresh = () => loadProfile().profile
const countdown = EXIT_SECONDS * TICK_HZ
const move = { dx: 0, dz: 1, yaw: 0, run: false, crouch: false }
function step(room, ticks = 1) {
  for (let i = 0; i < ticks; i++) room.step()
}
function send(peer, type, fields) {
  const msg = command(peer.hello.room, peer.read().received + 1, type, fields)
  assert.equal(peer.send(msg), 'queued')
}
function roundTrip(previous, current) {
  const frame = JSON.parse(JSON.stringify(encodeFrame(previous, current)))
  assert.deepEqual(decodeFrame(previous, frame), current)
  return frame
}

test('编队名单在获取档案前校验，省略编队沿用自由对战', () => {
  let acquired = 0
  const store = { acquire: () => acquired++ }
  for (const squads of [
    null,
    [],
    [squad('s1')],
    [squad('s1', '江岸', '北峡', '山岚', '青峰')],
    [squad('s1', '')],
    [squad('', '山岚')],
    [pair, pair],
    Array.from({ length: 7 }, (_, i) => squad('s' + i, '山岚')),
  ]) {
    assert.throws(() => provision(world, { store, squads }), /小队/)
  }
  assert.throws(() => provision(world, { store, count: 3, squads: [pair] }), /小队人数/)
  for (const accounts of [['a'], ['a', 'a']])
    assert.throws(() => provision(world, { store, accounts, squads: [pair] }), /档案名/)
  assert.equal(acquired, 0)
  const custom = provision(world)
  const a = custom.connect('player-1')
  assert.ok(!Object.hasOwn(a.read(), 'squad'))
  const split = provision(world, { squads: [squad('s1', '江岸'), squad('s2', '北峡')] })
  const one = split.connect('player-1').read()
  assert.equal(one.squad.length, 1)
  assert.ok(distance(one.self, split.connect('player-2').read().self) > 120)
})

test('入口按服务端种子洗牌，可重现且涵盖全部地图入口', () => {
  const squads = Array.from({ length: 6 }, (_, i) => squad('s' + i, '江岸' + i))
  function deploy(seed) {
    const room = provision(world, { squads, seed })
    return squads.map((_, i) => {
      const state = room.connect('player-' + (i + 1)).read()
      assert.ok(!Object.hasOwn(state, 'seed'))
      const entry = world.map.entries.findIndex((p) => distance(state.self, p) < 0.01)
      assert.notEqual(entry, -1)
      return entry
    })
  }
  assert.deepEqual(deploy(42), deploy(42))
  const visited = new Set()
  for (let i = 0; i < 16; i++) {
    const entries = deploy(i * 8383)
    assert.equal(new Set(entries).size, 6)
    entries.forEach((entry) => visited.add(entry))
  }
  assert.equal(visited.size, world.map.entries.length)
})

test('六队满员共十八人分入口出生，队内邻近且无重叠或穿模', () => {
  const squads = Array.from({ length: 6 }, (_, i) => squad('s' + i, '甲' + i, '乙' + i, '丙' + i))
  const room = provision(world, { squads, spread: true, seed: 10 })
  assert.equal(room.active, 18)
  const positions = []
  for (const [i, group] of squads.entries()) {
    const ids = group.members.map((_, j) => 'player-' + (i * 3 + j + 1))
    for (const id of ids) {
      const { self, squad, players } = room.connect(id).read()
      assert.deepEqual(squad.map((m) => m.id), ids)
      assert.deepEqual(squad.map((m) => m.name), group.members.map((m) => m.name))
      assert.deepEqual(players.map((p) => p.id), ids.filter((v) => v !== id))
      assert.ok(world.map.entries.some((entry) => distance(entry, self) < 3))
      assert.ok(squad.every((m) => distance(m, self) < 3))
      assert.ok(positions.every((p) => distance(self, p) >= 1.2))
      positions.push(self)
      for (const b of world.solids.local(self.x, self.z)) {
        if (b.y + b.h > self.y + 0.04 && b.y < self.y + self.height)
          assert.ok(!nearRect(self.x, self.z, 0.32, b))
      }
    }
  }
})

test('编队顺序对应个人档案，队友不共享物资且只接收公开昵称和行动状态', () => {
  const accounts = ['private-user-2', 'private-user-1', 'private-user-3']
  const profiles = accounts.map(() => fresh())
  profiles[1].collection = { ...profiles[1].collection, melee: 35 }
  profiles[0].prepared = ['wire']
  profiles[1].prepared = ['aid']
  profiles[1].secured = ['gold']
  const store = {
    acquire: (id) => profiles[accounts.indexOf(id)],
    commitAll: (rows) => rows.every(([id, p], i) => id === accounts[i] && p === profiles[i]),
    commit: (id, p) => p === profiles[accounts.indexOf(id)],
  }
  const squads = [structuredClone(pair), squad('s2', '敌方昵称')]
  Object.assign(squads[0].members[1], { id: accounts[1], ticket: 'private-ticket' })
  const room = provision(world, { squads, store, accounts })
  const a = room.connect('player-1')
  const b = room.connect('player-2')
  const c = room.connect('player-3')
  const before = a.read()
  assert.equal(before.players.find((p) => p.id === 'player-2').appearance.melee, 35)
  assert.equal(b.read().self.cosmetics.melee, 35)
  assert.deepEqual(before.self.bag, ['wire'])
  assert.deepEqual(b.read().self.bag, ['aid'])
  assert.deepEqual(b.read().self.secured, ['gold'])
  assert.deepEqual(Object.keys(before.squad[1]).sort(), [
    'connected', 'extract', 'hp', 'id', 'maxHp', 'name', 'status', 'x', 'y', 'z',
  ])
  assert.doesNotMatch(JSON.stringify(before), /private-|敌方昵称|gold/)
  assert.doesNotMatch(JSON.stringify(c.read()), /private-|江岸|北峡/)
  before.squad[1].hp = 0
  squads[0].members[1].name = '冒名'
  assert.equal(a.read().squad[1].hp, 100)
  assert.equal(a.read().squad[1].name, '北峡')
  send(a, 'secure', { index: 0, inventory: 0 })
  step(room)
  assert.deepEqual(a.read().self.secured, ['wire'])
  assert.deepEqual(b.read().self.secured, ['gold'])
  assert.equal(b.read().self.inventory, 0)
  send(a, 'abandon')
  step(room)
  assert.equal(b.read().squad[0].status, 'abandoned')
  assert.equal(profiles[0].runs, 1)
  assert.equal(profiles[1].runs, 0)
})

// A flat test map keeps all changes server-driven, including late arrivals.
function arena(options = {}, exits = [{ id: 'A', x: 0, z: 0 }]) {
  const flat = {
    map: { ...world.map, exits },
    solids: [],
    inside: () => true,
    populate: () => ({ boxes: [] }),
  }
  const room = createRoom({ world: flat, id: 'arena', seed: 1, ...options })
  let n = 0
  function admit(name, x, z, squadId = 's1') {
    return room.admit('player-' + ++n, fresh(), 0, { x, z }, { name, squadId })
  }
  return { room, admit }
}

test('队友接触不伤血或记录命中，敌队可淘汰，退出视野的队友仍同步状态', () => {
  const { room, admit } = arena({ radius: 6 })
  const a = admit('江岸', 0, 2)
  const b = admit('北峡', 0, 0)
  const c = admit('山岚', 20, 0)
  const enemy = admit('对手', 0, -3, 's2')
  const before = c.read()
  assert.deepEqual(before.players, [])
  assert.equal(before.squad.length, 3)
  assert.doesNotMatch(JSON.stringify(enemy.read()), /江岸|北峡|山岚/)
  assert.equal(a.send(command('arena', 1, 'fire', { yaw: 0, pitch: 0, squadId: 's2' })), 'invalid')
  send(a, 'fire', { yaw: 0, pitch: 0 })
  step(room)
  assert.equal(a.read().self.hits, 0)
  assert.equal(b.read().self.hp, 100)
  assert.equal(b.read().self.hurtTick, 0)
  for (let i = 0; i < 2; i++) {
    send(enemy, 'fire', { yaw: Math.PI, pitch: 0 })
    step(room, 8)
  }
  const after = c.read()
  const delta = roundTrip(before, after)
  assert.equal(delta.type, 'delta')
  assert.equal(delta.squad.patch.find((p) => p.id === 'player-2').status, 'eliminated')
  assert.equal(after.squad[1].hp, 0)
  assert.equal(b.read().result.reason, 'eliminated')
  assert.equal(enemy.read().self.kills, 1)
  step(room, countdown - room.tick)
  assert.equal(a.read().result.win, true)
  assert.ok(!a.read().result.together)
  assert.equal(c.read().finished, false)
  assert.equal(c.read().squad[0].status, 'extracted')
})

test('断线宽限、重连和过期逐行增量同步，断线不会失去编队', () => {
  const room = provision(world, { squads: [pair], graceTicks: 3 })
  const a = room.connect('player-1')
  assert.deepEqual(a.read().squad.map((m) => m.connected), [true, false])
  const b = room.connect('player-2')
  const before = a.read()
  b.close()
  step(room)
  const offline = a.read()
  assert.equal(offline.squad[1].status, 'active')
  assert.deepEqual(roundTrip(before, offline).squad.patch, [{ id: 'player-2', connected: false }])
  const back = room.connect('player-2')
  send(back, 'move', move)
  step(room)
  const moving = a.read()
  assert.equal(moving.squad[1].connected, true)
  assert.notEqual(moving.squad[1].z, offline.squad[1].z)
  roundTrip(offline, moving)
  back.close()
  step(room, 3)
  const gone = a.read()
  assert.equal(gone.squad[1].status, 'disconnected')
  assert.deepEqual(gone.players, [])
  roundTrip(moving, gone)
  step(room)
  assert.ok(!roundTrip(gone, a.read()).squad)
})

test('同出口同帧撤离双方都标记同撤，其他出口和异队独立结算', () => {
  const { room, admit } = arena({}, [{ id: 'A', x: 0, z: 0 }, { id: 'B', x: 20, z: 0 }])
  const a = admit('江岸', 0, 0)
  const b = admit('北峡', 2, 0)
  const c = admit('山岚', 20, 0)
  const d = admit('对手', -2, 0, 's2')
  const before = a.read()
  step(room, countdown - 1)
  const waiting = a.read()
  assert.ok(waiting.squad.every((m) => m.extract === waiting.self.escape && m.status === 'active'))
  roundTrip(before, waiting)
  step(room)
  assert.equal(roundTrip(waiting, a.read()).type, 'full')
  for (const peer of [a, b]) assert.deepEqual(peer.read().result.together, ['江岸', '北峡'])
  for (const peer of [c, d]) assert.ok(!peer.read().result.together)
})

test('队友后到必须等满个人倒计时，仅三秒之内完成同一出口才记共同撤离', () => {
  for (const late of [TICK_HZ, 3 * TICK_HZ, 3 * TICK_HZ + 1, countdown - 1]) {
    const { room, admit } = arena()
    const a = admit('江岸', 0, 0)
    const b = admit('北峡', 0, 2.96)
    step(room, late)
    send(b, 'move', move)
    step(room, countdown - late)
    assert.equal(a.read().result.win, true)
    assert.ok(!a.read().result.together)
    assert.equal(b.read().finished, false)
    assert.ok(b.read().self.escape > 0)
    const remaining = Math.round((EXIT_SECONDS - b.read().self.escape) * TICK_HZ)
    step(room, remaining - 1)
    assert.equal(b.read().finished, false)
    step(room)
    assert.equal(b.read().result.win, true)
    assert.deepEqual(b.read().result.together, late <= 3 * TICK_HZ ? ['江岸', '北峡'] : undefined)
    assert.ok(!a.read().result.together)
  }
})

test('同帧倒计时归零优先判超时，队内无人获得撤离奖励', () => {
  const { room, admit } = arena({ durationTicks: countdown })
  const a = admit('江岸', 0, 0)
  const b = admit('北峡', 2, 0)
  step(room, countdown)
  assert.ok(a.read().squad.every((m) => m.status === 'timeout'))
  assert.equal(b.read().result.win, false)
  assert.ok(!b.read().result.together)
})

test('手选入口会落到真实出生坐标，同点或相邻选点冲突由种子打散，无冲突的队伍保留选择', () => {
  for (const [entry, point] of world.map.entries.entries()) {
    const solo = provision(world, { squads: [{ ...squad('solo', '独行'), entry }] })
    assert.ok(distance(solo.connect('player-1').read().self, point) < 0.01)
    const custom = provision(world, { entry, count: 2, spread: false })
    const a = custom.connect('player-1').read().self
    const b = custom.connect('player-2').read().self
    assert.ok(distance(a, point) < 0.01 && distance(b, point) < 3 && distance(a, b) >= 1.2)
  }
  const winners = new Set()
  for (let seed = 0; seed < 12; seed++) {
    const requests = [0, 0, 1, 7, 9, null]
    const squads = requests.map((entry, i) => ({ ...squad('s' + i, '队员' + i), entry }))
    const room = provision(world, { squads, seed })
    const points = squads.map((_, i) => room.connect('player-' + (i + 1)).read().self)
    const actual = points.map((p) => world.map.entries.findIndex((e) => distance(e, p) < .01))
    assert.equal(actual[4], 9)
    assert.notEqual(actual[2] === 1, actual[3] === 7)
    assert.ok([0, 1].includes(actual.indexOf(0)))
    winners.add(actual.indexOf(0))
    for (const [i, p] of points.entries()) assert.ok(points.slice(0, i).every((q) => distance(p, q) > 120))
  }
  assert.equal(winners.size, 2)
})
