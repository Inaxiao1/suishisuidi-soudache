import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { attachGateway } from '../server/gateway.js'
import { createRoom } from '../server/room.js'
import { spillwayWorld } from '../server/map.js'
import { connectRoom } from '../src/adapters/roomClient.js'
import { loadProfile } from '../src/application/profile.js'

const world = spillwayWorld()
async function until(condition) {
  const end = Date.now() + 5000
  while (!condition()) {
    if (Date.now() > end) throw Error('等待网关状态超时')
    await delay(8)
  }
}

async function setup(t, { auto = true, count = 2, durationTicks = 600, closeOnComplete = false, arena = null } = {}) {
  const room = createRoom({ id: 'attached', seed: 40, world, durationTicks, graceTicks: 8, arena })
  const tickets = new Map()
  const profiles = Array.from({ length: count }, (_, i) => {
    const { profile } = loadProfile()
    const actor = 'player-' + (i + 1)
    room.admit(actor, profile)
    tickets.set('ticket-' + (i + 1), actor)
    return profile
  })
  const events = []
  const host = attachGateway(room, tickets, {
    auto,
    onStarted: () => events.push(['started', room.tick]),
    onComplete: () => {
      events.push(['complete', room.tick])
      if (closeOnComplete) host.close()
    },
  })
  const server = createServer()
  // This stand-in router assigns a fixed test identity to each endpoint.
  server.on('upgrade', (req, socket, head) => {
    const actor = { '/one': 'player-1', '/two': 'player-2' }[req.url]
    host.upgrade(req, socket, head, actor)
  })
  await once(server.listen(0, '127.0.0.1'), 'listening')
  t.after(async () => {
    await host.close()
    await new Promise((resolve) => server.close(resolve))
  })
  const url = 'ws://127.0.0.1:' + server.address().port
  const join = (path, ticket, opts) => connectRoom(url + path, ticket, { Socket: WebSocket, ...opts })
  return { host, url, room, profiles, events, join }
}

test('同源升级后仍须匹配身份与票据，错误请求不能顶替已在线席位或触发开局', async (t) => {
  const { host, room, events, join } = await setup(t)
  const a = await join('/one', 'ticket-1')
  assert.equal(a.hello.persistent, true)
  assert.equal(a.hello.again, false)
  await assert.rejects(join('/unknown', 'ticket-2'), /connection failed/)
  await assert.rejects(join('/two', 'ticket-1'), /handshake failed 1008/)
  await assert.rejects(join('/one', 'ticket-2'), /handshake failed 1008/)
  assert.equal(host.connected(), 1)
  assert.equal(host.isConnected('player-1'), true)
  assert.equal(host.isConnected('player-2'), false)
  host.start()
  host.step()
  assert.equal(room.tick, 0)
  assert.deepEqual(events, [])
  a.close()
  await until(() => host.connected() === 0)
  assert.equal(host.isConnected('player-1'), false)
  assert.equal(room.settled('unknown'), false)
})

test('所有席位到齐只开始一次，重连保留归属，全部离线时仍逐席完成结算', async (t) => {
  const { host, room, profiles, events, join } = await setup(t)
  const replaced = Promise.withResolvers()
  const first = await join('/one', 'ticket-1', { onClose: replaced.resolve })
  const b = await join('/two', 'ticket-2')
  await until(() => first.read().tick > 0)
  await until(() => Number.isFinite(first.latency().rtt))
  assert.ok(first.latency().rtt >= 0)
  assert.ok(first.latency().age >= 0)
  const a = await join('/one', 'ticket-1')
  assert.equal(await replaced.promise, 4001)
  assert.equal(a.read().actor, first.read().actor)
  assert.equal(host.connected(), 2)
  assert.equal(a.send('abandon'), 1)
  await until(() => a.read().finished)
  assert.equal(room.settled('player-1'), true)
  assert.equal(room.settled('player-2'), false)
  assert.deepEqual(events, [['started', 1]])
  a.close()
  b.close()
  await until(() => host.connected() === 0 && room.active === 0)
  assert.equal(room.settled('player-2'), true)
  assert.deepEqual(
    profiles.map((p) => p.runs),
    [1, 1],
  )
  const last = room.tick
  assert.deepEqual(events, [
    ['started', 1],
    ['complete', last],
  ])
  host.start()
  host.step()
  const result = await join('/two', 'ticket-2')
  assert.equal(result.read().result.reason, 'disconnected')
  assert.equal(room.tick, last)
  assert.equal(events.length, 2)
})

test('最后一帧先于完成回调入队，回调内立刻关闭网关仍能收到结算', async (t) => {
  const { host, room, join, events } = await setup(t, {
    auto: false,
    count: 1,
    durationTicks: 1,
    closeOnComplete: true,
  })
  const closed = Promise.withResolvers()
  const a = await join('/one', 'ticket-1', { onClose: closed.resolve })
  host.step()
  assert.deepEqual(events, [
    ['started', 1],
    ['complete', 1],
  ])
  assert.equal(await closed.promise, 1001)
  assert.equal(a.read().finished, true)
  assert.equal(a.read().result.reason, 'timeout')
  assert.equal(room.settled('player-1'), true)
  await host.close()
  assert.equal(host.connected(), 0)
})

test('非法消息只中止当前连接，候场期间连续请求重同步合并为一份完整帧', async (t) => {
  const { url, room, host, join } = await setup(t)
  for (const [data, code] of [
    [Buffer.from([1]), 1003],
    ['{', 1007],
    ['null', 1008],
  ]) {
    const socket = new WebSocket(url + '/one')
    await once(socket, 'open')
    const done = once(socket, 'close')
    socket.send(data)
    assert.equal((await done)[0], code)
  }
  const socket = new WebSocket(url + '/one')
  await once(socket, 'open')
  const packets = []
  socket.on('message', (data) => packets.push(JSON.parse(data).type))
  socket.send(JSON.stringify({ type: 'join', ...room.hello, ticket: 'ticket-1' }))
  await until(() => packets.length === 2)
  for (let i = 0; i < 20; i++) socket.send(JSON.stringify({ type: 'resync' }))
  await until(() => packets.length >= 3)
  assert.deepEqual(packets, ['hello', 'full', 'full'])
  const done = once(socket, 'close')
  socket.send('[')
  assert.equal((await done)[0], 1007)
  await until(() => host.connected() === 0)
  const next = await join('/one', 'ticket-1')
  assert.equal(next.read().tick, 0)
})

test('候场期间剔除未就绪或已连接席位：满员立即开局，未满员推送最新帧，开局后拒绝剔除', async (t) => {
  const { host, room, events, join } = await setup(t, { count: 2 })
  const a = await join('/one', 'ticket-1')
  t.after(() => a.close())
  assert.equal(a.read().tick, 0)
  assert.equal(host.drop('player-2'), true)
  assert.equal(room.tick, 1)
  assert.deepEqual(events, [['started', 1]])
  await until(() => a.read().tick >= 1)
  await assert.rejects(join('/two', 'ticket-2'), /connection failed/)
  assert.equal(host.drop('player-1'), false)

  const three = await setup(t, { count: 3 })
  const closedTwo = Promise.withResolvers()
  const p1 = await three.join('/one', 'ticket-1')
  const p2 = await three.join('/two', 'ticket-2', { onClose: closedTwo.resolve })
  t.after(() => p1.close())
  assert.equal(p1.read().tick, 0)
  assert.equal(three.host.drop('player-2'), true)
  assert.equal(await closedTwo.promise, 1001)
  assert.equal(three.room.tick, 0)
  assert.equal(three.host.connected(), 1)
})

test('旧版竞技场客户端只读完整帧也能看到准备、战斗和换边，新版同时接收增量', async t => {
  const { url, room, host, join } = await setup(t, {
    auto: false, arena: { zoneId: 'b1', prepSeconds: 1, roundSeconds: 2, intermissionSeconds: 1 },
  })
  const old = new WebSocket(url + '/one')
  const phases = [], modern = []
  old.on('message', raw => {
    const msg = JSON.parse(raw)
    if (msg.type === 'full') phases.push([msg.state.arena.round, msg.state.arena.phase])
  })
  await once(old, 'open')
  old.send(JSON.stringify({ ...room.hello, type: 'join', ticket: 'ticket-1' }))
  const other = await join('/two', 'ticket-2', { onState: (s, type) => modern.push(type) })
  await until(() => host.connected() === 2)
  for (let i = 0; i < 244; i++) host.step()
  await until(() => other.read().arena.round === 2 && phases.at(-1)?.[0] === 2)
  assert.deepEqual([...new Set(phases.map(p => p.join('-')))], ['0-prep', '1-prep', '1-fight', '1-roundEnd', '2-prep'])
  assert.ok(modern.includes('delta'))
  old.close()
  other.close()
})
