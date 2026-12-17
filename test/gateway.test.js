import test from 'node:test'
import assert from 'node:assert/strict'
import { WebSocket } from 'ws'
import { setTimeout as delay } from 'node:timers/promises'
import { connectRoom } from '../src/adapters/roomClient.js'
import { openGateway } from '../server/gateway.js'
import { createRoom } from '../server/room.js'
import { spillwayWorld } from '../server/map.js'
import { loadProfile } from '../src/application/profile.js'
import { once } from 'node:events'

async function integration(t, auto) {
  const room = createRoom({ id: 'wire', seed: 40, world: spillwayWorld() })
  const alice = loadProfile().profile,
    bob = loadProfile().profile
  room.admit('a', alice)
  room.admit('b', bob)
  const host = await openGateway(
    room,
    new Map([
      ['ticket-a', 'a'],
      ['ticket-b', 'b'],
    ]),
    { auto },
  )
  t.after(() => host.close())
  const events = []
  const opts = { Socket: WebSocket, onState: (s, type) => events.push([type, s.actor, s.tick]) }
  return { room, host, alice, bob, events, join: (ticket) => connectRoom(host.url, ticket, opts) }
}
async function until(check) {
  const end = Date.now() + 5000
  while (!check()) {
    if (Date.now() > end) throw Error('等待网络回执超时')
    await delay(8)
  }
}
test(
  '独立连接走真实 WebSocket，服务端推进时钟，旧连接被重连替代，退出只结算一次',
  { timeout: 12000 },
  async (t) => {
    const { host, room, alice, bob, events, join } = await integration(t, true)
    await assert.rejects(join('bad-ticket'), /handshake/)
    const bad = new WebSocket(host.url)
    await once(bad, 'open')
    bad.send(
      JSON.stringify({
        type: 'join',
        ticket: 'ticket-a',
        version: room.hello.version,
        contentVersion: 'wrong',
      }),
    )
    assert.equal((await once(bad, 'close'))[0], 1008)
    const [a, b] = await Promise.all([join('ticket-a'), join('ticket-b')])
    assert.equal(a.read().actor, 'a')
    assert.equal(b.read().actor, 'b')
    assert.equal(a.send('move', { x: 1000 }), false)
    const x = a.read().self.x
    assert.equal(a.send('move', { dx: 1, dz: 0, run: false, crouch: false, yaw: 0 }), 1)
    await until(() => a.read().ack === 1 && b.read().players[0].x > x)
    assert.ok(a.read().self.x > x)
    assert.equal(b.read().self.x, x)
    assert.ok(events.some(([type]) => type === 'delta'))
    const next = await join('ticket-a')
    assert.equal(next.read().ack, 1)
    assert.equal(next.send('abandon'), 2)
    assert.equal(b.send('abandon'), 1)
    await until(() => next.read().finished && b.read().finished)
    assert.equal(next.send('abandon'), false)
    assert.equal(next.read().received, next.read().ack)
    assert.equal(b.read().received, b.read().ack)
    assert.equal(alice.runs, 1)
    assert.equal(bob.runs, 1)
    assert.notEqual(next.read().result.runId, b.read().result.runId)
    assert.equal(next.read().result.win, false)
    next.close()
    b.close()
  },
)

test('八人混合连接错峰且每人 15 Hz，兼容旧报文，离开当帧送达并允许重连', async (t) => {
  const room = createRoom({ id: 'busy', seed: 40, world: spillwayWorld(), capacity: 8 })
  const seats = Array.from({ length: 8 }, (_, i) => ['key-' + i, 'player-' + i])
  for (const [, actor] of seats) room.admit(actor, loadProfile().profile, 0)
  const host = await openGateway(room, new Map(seats), { auto: false })
  t.after(() => host.close())
  const messages = seats.map(() => [])
  const sockets = []
  async function flush(i) {
    sockets[i].send(JSON.stringify({ type: 'probe', id: 101 }))
    await until(() => messages[i].some((m) => m.type === 'echo' && m.id === 101))
  }
  const clients = await Promise.all(
    seats.map(async ([ticket], i) => {
      class Capture extends WebSocket {
        constructor(url) {
          super(url)
          sockets[i] = this
          this.on('message', (data) => messages[i].push(JSON.parse(data)))
        }
        send(data, ...options) {
          const msg = JSON.parse(data)
          // Reserve the rate-limited probe for the command barrier, even on rejoin.
          if (msg.type === 'probe' && msg.id !== 101) return
          if (i === 0 && msg.type === 'join') delete msg.actorMask
          return super.send(JSON.stringify(msg), ...options)
        }
      }
      return connectRoom(host.url, ticket, {
        Socket: Capture,
        onState(s) {
          // An observer may mutate its presentation copy without affecting the baseline.
          if (s.players?.length) s.players[0].characterId = 'mutated'
        },
      })
    }),
  )
  assert.equal(clients[1].send('move', { dx: 1, dz: 0, run: false, crouch: false, yaw: 0.5 }), 1)
  // Wait for a transport event after the queued move, without advancing the clock.
  await flush(1)
  for (let i = 0; i < 12; i++) host.step()
  await until(() => clients.every((c) => c.read().tick >= 9))
  for (const [i, c] of clients.entries()) {
    const deltas = messages[i].filter((x) => x.type === 'delta')
    const first = i % 4 || 4
    assert.deepEqual(
      deltas.map((x) => x.tick),
      [first, first + 4, first + 8],
    )
    assert.ok(
      c.read().players.every((p) => p.characterId !== 'mutated' && p.id !== 'player-' + i && !('bag' in p)),
    )
  }
  const edits = (i) => messages[i].filter((x) => x.type === 'delta').flatMap((x) => x.players?.patch ?? [])
  assert.ok(edits(0).some((x) => x.id === 'player-1'))
  assert.ok(edits(4).some((x) => Array.isArray(x) && x[0] === 'player-1'))
  const reopened = await connectRoom(host.url, seats[2][0], { Socket: sockets[2].constructor })
  assert.equal(reopened.read().tick, 12)
  assert.equal(reopened.send('abandon'), 1)
  await flush(2)
  host.step()
  await until(() => reopened.read().finished)
  assert.equal(reopened.read().tick, 13)
  assert.equal(room.active, 7)
  assert.equal(clients[0].read().tick, 12)
})
