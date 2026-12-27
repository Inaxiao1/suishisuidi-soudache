import test from 'node:test'
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { rollTicket, settleCareer } from '../server/career.js'
import { createRoom } from '../server/room.js'
import { readCollision, spillwayWorld } from '../server/map.js'
import { loadProfile } from '../src/application/profile.js'
import { contentVersion } from '../src/content/manifest.js'
import { command, MAX_QUEUE, PROTOCOL_VERSION } from '../src/simulation/protocol.js'
import { TICK_HZ, EXIT_SECONDS } from '../src/simulation/timing.js'
import { worth } from '../src/cargo.js'

const world = spillwayWorld()
const box = 'yard.south-supply'
const forward = { dx: 0, dz: 1, yaw: 0.25, run: false, crouch: false }
const fresh = () => loadProfile().profile
const create = (options = {}) => createRoom({ world, id: 'test', seed: 40, ...options })
const send = (client, seq, type, fields) => client.send(command(client.hello.room, seq, type, fields))
const receipt = (client) => client.read().receipts.at(-1)
function advance(room, ticks = 1) {
  for (let n = 0; n < ticks; n++) room.step()
}

// Exercise the server's movement, collision and reach checks, with no direct
// access to member positions or the room's mutable inventory.
function openYard(room, ...clients) {
  for (let n = 0; n < 120; n += 12) {
    for (const client of clients) assert.equal(send(client, 1 + n / 12, 'move', forward), 'queued')
    advance(room, 12)
  }
  for (const client of clients) assert.equal(send(client, 11, 'open', { box }), 'queued')
  advance(room)
  for (const client of clients) {
    assert.deepEqual(receipt(client), { seq: 11, code: 'ok' })
    assert.deepEqual(client.read().search, { id: box, revision: 0, total: 5, items: [], layout: [] })
  }
}

test('地图缓存复用碰撞几何，同一种子的每次布货均返回各自的箱内物资', () => {
  assert.equal(spillwayWorld(), world)
  assert.equal(world.solids.length, world.map.geometry.boxes)
  assert.equal(world.solids.terrain.steps.length, world.map.geometry.steps)
  assert.ok(Object.isFrozen(world.solids) && Object.isFrozen(world.solids[0]))
  assert.ok(Object.isFrozen(world.solids.terrain.steps) && Object.isFrozen(world.solids.terrain.steps[0]))
  const first = world.populate(40),
    next = world.populate(40)
  assert.deepEqual(first, next)
  assert.deepEqual(
    first.boxes.map((c) => c.id),
    world.map.containers.map((c) => c.id),
  )
  const loot = first.boxes.find((c) => c.id === box).contents
  loot.pop()
  assert.equal(next.boxes.find((c) => c.id === box).contents.length, 5)
})

test('不能使用错误的地图版本、空碰撞集或损坏的碰撞坐标启动房间', () => {
  const map = { ...world.map, geometry: { boxes: 1, steps: 1 }, containers: [] }
  const stair = world.solids.terrain.steps[0]
  const data = { mapId: map.id, version: map.version, boxes: [world.solids[0]], steps: [stair] }
  map.geometry.sha256 = createHash('sha256').update(JSON.stringify(data)).digest('hex')
  const read = (patch) => readCollision(map, gzipSync(JSON.stringify({ ...data, ...patch })))
  assert.deepEqual(read({})[0], world.solids[0])
  assert.throws(() => read({ mapId: 'another' }), /地图版本/)
  assert.throws(() => read({ version: world.map.version + 1 }), /地图版本/)
  assert.throws(() => read({ boxes: [] }), /碰撞盒/)
  assert.throws(() => read({ boxes: [{ ...world.solids[0], left: null }] }), /碰撞盒/)
  assert.throws(() => read({ steps: null }), /楼梯/)
  assert.throws(() => read({ steps: [{ ...stair, width: -1 }] }), /楼梯/)
  assert.throws(() => read({ steps: [{ ...stair, width: stair.width + 0.1 }] }), /碰撞摘要/)
})

test('房间握手与出生点由服务端决定，同一档案只能参加一局，开局后不再接纳新成员', () => {
  const room = create({ capacity: 2 })
  const profile = fresh(),
    a = room.admit('A', profile)
  assert.equal(a.hello.version, PROTOCOL_VERSION)
  assert.equal(a.hello.contentVersion, contentVersion)
  assert.equal(a.hello.hz, TICK_HZ)
  assert.equal(a.hello.mapId, world.map.id)
  assert.equal(a.hello.mapVersion, world.map.version)
  assert.equal(a.hello.room, 'test')
  assert.equal(profile.pending.mapId, a.hello.mapId)
  assert.equal(profile.pending.mapVersion, a.hello.mapVersion)
  assert.throws(() => room.admit('B', profile))
  assert.throws(() => create({ id: 'elsewhere' }).admit('A', profile))
  assert.throws(() => room.admit('A', fresh()))
  assert.throws(() => room.admit('B', fresh(), world.map.entries.length))
  assert.throws(() => room.connect('B'))
  const second = fresh()
  room.admit('B', second)
  assert.notEqual(profile.pending.runId, second.pending.runId)
  assert.throws(() => room.admit('C', fresh()))
  assert.equal(room.active, 2)
  const started = create()
  advance(started)
  assert.throws(() => started.admit('late', fresh()))
})

test('只同步范围内的公开字段，修改收到的快照不改变服务器状态', () => {
  const room = create({ radius: 10 })
  const a = room.admit('A', fresh()),
    b = room.admit('B', fresh()),
    remote = room.admit('C', fresh(), 1)
  const view = a.read()
  assert.deepEqual(
    view.players.map((p) => p.id),
    ['B'],
  )
  assert.deepEqual(remote.read().players, [])
  assert.deepEqual(Object.keys(view.players[0]).sort(), [
    'action',
    'actionTick',
    'appearance',
    'characterId',
    'crouch',
    'ground',
    'id',
    'moving',
    'pitch',
    'slot',
    'sprint',
    'x',
    'y',
    'yaw',
    'z',
  ])
  assert.ok(view.containers.some((c) => c.id === box))
  assert.ok(view.containers.length < world.map.containers.length)
  for (const c of view.containers)
    assert.deepEqual(Object.keys(c).sort(), ['empty', 'id', 'opened', 'revision', 'shipment'])
  assert.deepEqual(Object.keys(view.players[0].appearance).sort(), [
    'helmet',
    'melee',
    'pack',
    'rig',
    'sidearm',
    'vest',
    'weapon',
  ])
  assert.deepEqual(Object.keys(view.self.dispatch).sort(), [
    'destination',
    'name',
    'premium',
    'road',
    'site',
    'x',
    'z',
  ])
  for (const field of ['seed', 'manifest', 'profile', 'stash']) assert.ok(!(field in view))
  view.self.bag.push('wire')
  view.self.layout.bag.push({ x: 1, y: 0 })
  view.self.gear.weapon = 0
  view.players.length = 0
  view.containers.length = 0
  assert.deepEqual(a.read().self.bag, [])
  assert.deepEqual(a.read().self.layout.bag, [])
  assert.equal(a.read().self.gear.weapon, 1)
  assert.equal(a.read().players.length, 1)
  assert.ok(a.read().containers.length > 0)
  assert.equal(send(b, 1, 'open', { box }), 'queued')
  advance(room)
  assert.equal(receipt(b).code, 'out-of-range')
  assert.equal(b.read().search, null)
})

test('相同地图和种子的房间各自计时、开箱和记账，双人同时搜索不加速', () => {
  const one = create({ id: 'one' }),
    two = create({ id: 'two' })
  const a = one.admit('A', fresh()),
    b = one.admit('B', fresh()),
    observer = one.admit('C', fresh())
  const solo = two.admit('A', fresh())
  openYard(one, a, b)
  assert.equal(two.tick, 0)
  assert.equal(solo.read().containers.find((c) => c.id === box).opened, false)
  assert.equal(solo.send(command('one', 1, 'open', { box })), 'invalid')
  openYard(two, solo)
  assert.equal(send(a, 12, 'take', { box, index: 0, revision: 0 }), 'queued')
  for (let i = 1; i <= 300; i++) {
    advance(one)
    advance(two)
    if (i === 1) assert.equal(receipt(a).code, 'hidden')
    if (i % 10 === 0) assert.deepEqual(a.read().search, solo.read().search)
  }
  assert.deepEqual(b.read().search.items, solo.read().search.items)
  assert.equal(a.read().search.items.length, 5)
  assert.equal(observer.read().search, null)
  assert.equal(send(b, 12, 'take', { box, index: 0, revision: 0 }), 'queued')
  advance(one)
  assert.equal(a.read().search.revision, 1)
  assert.equal(solo.read().search.revision, 0)
  assert.equal(solo.read().search.items.length, 5)
  assert.deepEqual(solo.read().self.bag, [])
})

test('同帧争抢同一格仅一人取得，过期请求和重连不会把保险箱物品重复入账', () => {
  const room = create({ durationTicks: 445 })
  const party = ['A', 'B'].map((id) => {
    const profile = fresh()
    return { id, profile, stash: [...profile.stash], client: room.admit(id, profile) }
  })
  openYard(room, ...party.map((p) => p.client))
  advance(room, 300)
  const initial = party[0].client.read().search
  assert.equal(initial.items.length, 5)
  const item = initial.items[0]
  const claim = { box, index: 0, revision: initial.revision }
  for (const { client } of party) assert.equal(send(client, 12, 'take', claim), 'queued')
  advance(room)
  assert.deepEqual(party.map((p) => receipt(p.client).code).sort(), ['ok', 'stale'])
  const winner = party.find((p) => receipt(p.client).code === 'ok')
  const loser = party.find((p) => p !== winner)
  assert.deepEqual(winner.client.read().self.bag, [item])
  assert.deepEqual(loser.client.read().self.bag, [])
  for (const { client } of party) {
    assert.equal(client.read().search.revision, 1)
    assert.deepEqual(client.read().search.items, initial.items.slice(1))
    assert.equal(send(client, 12, 'take', claim), 'duplicate')
  }
  assert.equal(send(winner.client, 13, 'secure', { index: 0, inventory: 0 }), 'queued')
  advance(room)
  assert.equal(receipt(winner.client).code, 'stale')
  assert.deepEqual(winner.profile.pending.secured, [])
  assert.equal(send(winner.client, 14, 'secure', { index: 0, inventory: 1 }), 'queued')
  advance(room)
  assert.equal(receipt(winner.client).code, 'ok')
  assert.deepEqual(winner.profile.pending.secured, [item])
  assert.equal(winner.client.read().self.inventory, 2)
  const runId = winner.profile.pending.runId
  advance(room, 445 - room.tick)
  assert.equal(room.active, 0)
  assert.deepEqual(winner.client.read().result, {
    runId,
    win: false,
    value: worth([item]),
    found: [item],
    reason: 'timeout',
    departed: null,
    seconds: 7,
    hits: 0,
    shotsFired: 0,
    searches: 1,
    shipments: 0,
    kills: 0,
    botKills: 0,
  })
  assert.deepEqual(loser.client.read().result.found, [])
  assert.deepEqual(winner.profile.stash, [...winner.stash, item])
  assert.deepEqual(loser.profile.stash, loser.stash)
  winner.client.read().result.found.push(item)
  const again = room.connect(winner.id)
  assert.deepEqual(again.read().result.found, [item])
  assert.equal(send(again, 15, 'abandon'), 'finished')
  advance(room, 50)
  assert.equal(room.tick, 445)
  for (const { profile } of party) {
    assert.equal(profile.runs, 1)
    assert.equal(profile.pending, undefined)
  }
  assert.deepEqual(winner.profile.stash, [...winner.stash, item])
})

test('按序确认并限制输入队列，重连丢弃旧连接未处理的请求', () => {
  const room = create()
  const old = room.admit('A', fresh())
  assert.equal(send(old, 2, 'close'), 'gap')
  assert.equal(send(old, 1, 'move', { ...forward, x: 1 }), 'invalid')
  for (let i = 1; i <= MAX_QUEUE; i++) assert.equal(send(old, i, 'close'), 'queued')
  assert.equal(send(old, MAX_QUEUE + 1, 'close'), 'busy')
  assert.equal(old.read().ack, 0)
  assert.equal(old.read().received, MAX_QUEUE)
  advance(room)
  assert.equal(old.read().ack, 1)
  assert.equal(send(old, MAX_QUEUE + 1, 'abandon'), 'queued')
  const replacement = room.connect('A')
  assert.equal(old.read(), null)
  assert.equal(send(old, 2, 'abandon'), 'disconnected')
  old.close()
  assert.equal(replacement.read().received, 1)
  assert.equal(send(replacement, 1, 'close'), 'duplicate')
  assert.equal(send(replacement, 2, 'close'), 'queued')
  advance(room, MAX_QUEUE + 2)
  assert.equal(room.active, 1)
  assert.equal(replacement.read().ack, 2)
})

test('宽限期内可续接，过期成员结算一次并从其他玩家视野移除', () => {
  const room = create({ graceTicks: 4 })
  const profile = fresh(),
    a = room.admit('A', profile),
    b = room.admit('B', fresh())
  a.close()
  advance(room, 3)
  const resumed = room.connect('A')
  advance(room, 2)
  assert.equal(profile.runs, 0)
  resumed.close()
  advance(room, 3)
  assert.equal(room.active, 2)
  advance(room)
  assert.equal(room.active, 1)
  assert.deepEqual(b.read().players, [])
  const done = room.connect('A')
  assert.equal(done.read().result.win, false)
  assert.equal(send(done, 1, 'close'), 'finished')
  advance(room, 8)
  assert.equal(profile.runs, 1)
  assert.equal(profile.pending, undefined)
  assert.equal(b.read().finished, false)
})

test('真实撤离点只在完成整段倒计时后结算，同帧超时优先判失败', () => {
  const gate = world.map.exits.find((e) => !e.mode)
  const atGate = { ...world, map: { ...world.map, entries: [{ x: gate.x, z: gate.z, yaw: 0 }] } }
  const countdown = EXIT_SECONDS * TICK_HZ
  for (const delay of [0, 1]) {
    const room = create({ world: atGate, durationTicks: countdown + delay })
    const profile = fresh(),
      client = room.admit('A', profile)
    advance(room, countdown - 1)
    assert.equal(client.read().finished, false)
    assert.ok(client.read().self.escape > EXIT_SECONDS - 0.1)
    advance(room)
    assert.equal(client.read().result.win, delay === 1)
    assert.equal(profile.wins, delay)
    assert.equal(profile.runs, 1)
    assert.equal(room.active, 0)
  }
})

test('失去移动输入后停步，成员出入同步半径时正确增删，放弃行动后旧连接不能再影响新局', () => {
  const room = create({ radius: 3 })
  const profile = fresh()
  const a = room.admit('A', profile)
  const b = room.admit('B', fresh())
  assert.equal(send(a, 1, 'move', forward), 'queued')
  advance(room, 90)
  const stop = a.read().self
  assert.ok(stop.z < world.map.entries[0].z)
  assert.equal(stop.moving, false)
  advance(room, 30)
  assert.equal(a.read().self.z, stop.z)
  for (let i = 0; i < 5; i++) {
    assert.equal(send(a, 2 + i, 'move', forward), 'queued')
    advance(room, 12)
  }
  assert.deepEqual(b.read().players, [])
  assert.deepEqual(a.read().players, [])
  for (let i = 0; i < 5; i++) {
    assert.equal(send(b, 1 + i, 'move', forward), 'queued')
    advance(room, 12)
  }
  assert.deepEqual(
    b.read().players.map((p) => p.id),
    ['A'],
  )
  assert.equal(send(a, 7, 'abandon'), 'queued')
  advance(room)
  assert.equal(a.read().result.win, false)
  assert.deepEqual(b.read().players, [])
  const next = create({ id: 'next' })
  next.admit('A', profile)
  const nextId = profile.pending.runId
  assert.notEqual(a.read().result.runId, nextId)
  assert.equal(send(a, 8, 'abandon'), 'finished')
  advance(room, 5)
  assert.equal(profile.runs, 1)
  assert.equal(profile.pending.runId, nextId)
})

test('验收点搜索只登记一次，重连后可查，成功撤离才签发验收单', () => {
  const gate = world.map.exits.find((e) => !e.mode)
  const site = 4
  const reader = world.map.containers[world.map.desks[site]]
  const atGate = {
    ...world,
    map: { ...world.map, entries: [{ x: gate.x, z: gate.z, yaw: 0 }] },
    populate(seed) {
      const { manifest, boxes } = world.populate(seed)
      const box = boxes.find((c) => c.id === reader.id)
      Object.assign(box, { x: gate.x, z: gate.z - 0.8, base: 0, name: '补给箱' })
      return { manifest, boxes }
    },
  }
  for (const win of [true, false]) {
    const room = create({ world: atGate })
    const q = fresh()
    const player = room.admit('A', q)
    send(player, 1, 'open', { box: reader.id })
    advance(room, 3)
    assert.deepEqual(player.read().self.inspections, [site])
    assert.equal(q.stamps[site], undefined)
    const same = room.connect('A')
    assert.deepEqual(same.read().self.inspections, [site])
    if (!win) send(same, 2, 'abandon')
    advance(room, EXIT_SECONDS * TICK_HZ)
    assert.equal(same.read().result.win, win)
    assert.equal(q.stamps[site] || 0, Number(win))
    assert.equal(same.read().result.verified || 0, Number(win))
  }
})

test('局内搜到券后仅自己可见，撤离读秒完成后与经验同时入账', () => {
  const exits = []
  const profile = fresh()
  const room = create({
    world: { ...world, map: { ...world.map, exits } },
    onSearch: (seat, cache) => rollTicket(seat, cache, 100),
    onResult: settleCareer,
  })
  const a = room.admit('A', profile)
  const b = room.admit('B', fresh())
  openYard(room, a)
  assert.equal(a.read().self.foundTicket, undefined)
  advance(room, 100)
  const { x, z, foundTicket } = a.read().self
  assert.equal(foundTicket, true)
  assert.equal(JSON.stringify(b.read()).includes('foundTicket'), false)
  assert.equal(profile.career, undefined)
  exits.push({ ...world.map.exits.find(e => !e.mode), x, z })
  advance(room, EXIT_SECONDS * TICK_HZ + 1)
  assert.deepEqual(a.read().result.earned, { xp: 140, ticket: 1, level: 1 })
  assert.equal(profile.career.tickets, 1)
  advance(room, 10)
  assert.equal(profile.career.xp, 140)
})

test('剩余四分钟网页退出，四十秒后重返原位，背包和保险箱保留且不提前结算', () => {
  const room = create({ graceTicks: 300 * TICK_HZ })
  const q = fresh()
  const a = room.admit('A', q)
  openYard(room, a)
  advance(room, 300)
  const { items } = a.read().search
  assert.equal(send(a, 12, 'take', { box, index: 0, revision: 0 }), 'queued')
  advance(room)
  assert.equal(send(a, 13, 'secure', { index: 0, inventory: 1 }), 'queued')
  advance(room)
  assert.equal(send(a, 14, 'take', { box, index: 0, revision: 1 }), 'queued')
  advance(room, 26 * 60 * TICK_HZ - room.tick)
  const before = a.read().self
  assert.equal(before.remaining, 240)
  assert.deepEqual(before.bag, [items[1]])
  assert.deepEqual(before.secured, [items[0]])
  const run = q.pending.runId
  const original = [...q.stash]
  a.close()
  advance(room, 40 * TICK_HZ)
  const b = room.connect('A')
  const resumed = b.read().self
  assert.equal(resumed.remaining, 200)
  for (const key of ['x', 'y', 'z', 'bag', 'secured', 'gear', 'inventory', 'ammo', 'hp'])
    assert.deepEqual(resumed[key], before[key], key)
  assert.equal(q.pending.runId, run)
  assert.deepEqual(q.stash, original)
  assert.equal(q.runs, 0)
  advance(room, 200 * TICK_HZ)
  assert.equal(b.read().result.reason, 'timeout')
  assert.equal(q.runs, 1)
  assert.deepEqual(q.stash, [...original, items[0]])
})
